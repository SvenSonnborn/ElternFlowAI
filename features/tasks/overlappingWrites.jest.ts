import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { createElement, type ReactNode } from "react";

import { createTestQueryClient } from "@/testing/renderScreen";

import type { TaskWithType } from "./types";

import { taskKeys } from "./keys";
import { useCreateTask, useToggleTaskDone } from "./mutations";

jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useCurrentParent: () => ({ data: { id: "p1", family_id: "f1" } }),
}));

type ToggleResult = { data: { id: string } | null; error: { message: string } | null };

// Je `from()`-Aufruf ein eigenes Tor: `toggleRow` endet erst, wenn der Test es freigibt.
const mockGates: ((result: ToggleResult) => void)[] = [];

jest.mock("@/features/supabase", () => ({
  supabase: {
    from: () => {
      const pending = new Promise<ToggleResult>((resolve) => mockGates.push(resolve));
      const chain = {
        update: () => chain,
        insert: () => chain,
        eq: () => chain,
        select: () => chain,
        maybeSingle: () => pending,
        single: () => pending,
      };
      return chain;
    },
  },
}));

const KEY = taskKeys.family("2026-11-01");

const row = (id: string, isDone: boolean) => ({ id, is_done: isDone }) as unknown as TaskWithType;

/** Hält eine aktive Query unter der Wurzel (nur aktive lädt `invalidateQueries` nach) und liefert den Serverstand. */
async function setup() {
  let server = [row("t1", false), row("t2", false)];
  // `holdNext` hält das nächste Nachladen in der Luft und liefert dafür den Stand ohne `server`-Änderungen danach.
  let held: ((rows: TaskWithType[]) => void) | undefined;
  let holdNextLoad = false;
  const queryFn = jest.fn(() => {
    const rows = server.map((r) => ({ ...r }));
    if (!holdNextLoad) return Promise.resolve(rows);
    holdNextLoad = false;
    return new Promise<TaskWithType[]>((resolve) => {
      held = () => resolve(rows);
    });
  });
  const queryClient = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);

  await renderHook(() => useQuery({ queryKey: KEY, queryFn }), { wrapper });
  await waitFor(() => expect(queryClient.getQueryData(KEY)).toBeDefined());

  const first = await renderHook(() => useToggleTaskDone(), { wrapper });
  const second = await renderHook(() => useToggleTaskDone(), { wrapper });

  const third = await renderHook(() => useCreateTask(), { wrapper });

  const holdNext = () => {
    holdNextLoad = true;
  };
  const releaseHeld = () => held?.([]);
  const insert = (r: TaskWithType) => {
    server = [...server, r];
  };
  const done = (ids: string[]) => {
    server = server.map((r) => (ids.includes(r.id) ? row(r.id, true) : r));
  };
  const cached = () =>
    Object.fromEntries(
      (queryClient.getQueryData<TaskWithType[]>(KEY) ?? []).map((r) => [r.id, r.is_done]),
    );
  return { queryFn, first, second, third, done, cached, holdNext, releaseHeld, insert };
}

beforeEach(() => {
  mockGates.length = 0;
});

test("zwei Haken nacheinander: erst der zuletzt fertige lädt nach", async () => {
  const { queryFn, first, second, done, cached } = await setup();

  await act(() => {
    first.result.current.mutate({ taskId: "t1", done: true });
    second.result.current.mutate({ taskId: "t2", done: true });
  });
  await waitFor(() => expect(mockGates).toHaveLength(2));

  done(["t1"]);
  await act(() => {
    mockGates[0]!({ data: { id: "t1" }, error: null });
  });
  await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
  expect(queryFn).toHaveBeenCalledTimes(1);
  expect(cached()).toEqual({ t1: true, t2: true });

  done(["t2"]);
  await act(() => {
    mockGates[1]!({ data: { id: "t2" }, error: null });
  });
  await waitFor(() => expect(second.result.current.isSuccess).toBe(true));
  expect(queryFn).toHaveBeenCalledTimes(2);
  expect(cached()).toEqual({ t1: true, t2: true });
});

test("ein einzelner Haken lädt genau einmal nach", async () => {
  const { queryFn, first, done } = await setup();

  await act(() => {
    first.result.current.mutate({ taskId: "t1", done: true });
  });
  await waitFor(() => expect(mockGates).toHaveLength(1));

  done(["t1"]);
  await act(() => {
    mockGates[0]!({ data: { id: "t1" }, error: null });
  });
  await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
  expect(queryFn).toHaveBeenCalledTimes(2);
});

test("scheitert der zweite, nachdem der erste übersprungen hat: ein Nachladen, danach Serverstand", async () => {
  // Das Scheitern der zweiten Mutation wird erwartet und gemeldet.
  jest.spyOn(console, "error").mockImplementation(() => {});
  const { queryFn, first, second, done, cached } = await setup();

  await act(() => {
    first.result.current.mutate({ taskId: "t1", done: true });
    second.result.current.mutate({ taskId: "t2", done: true });
  });
  await waitFor(() => expect(mockGates).toHaveLength(2));

  done(["t1"]);
  await act(() => {
    mockGates[0]!({ data: { id: "t1" }, error: null });
  });
  await waitFor(() => expect(first.result.current.isSuccess).toBe(true));

  await act(() => {
    mockGates[1]!({ data: null, error: { message: "boom" } });
  });
  await waitFor(() => expect(second.result.current.isError).toBe(true));
  expect(queryFn).toHaveBeenCalledTimes(2);
  expect(cached()).toEqual({ t1: true, t2: false });
});

test("ein Anlegen, das während eines laufenden Nachladens fertig wird, behält seine Zeile", async () => {
  const { first, third, done, cached, holdNext, releaseHeld, insert } = await setup();

  // Der Haken ist fertig, sein Nachladen hängt (Stand ohne die neue Aufgabe).
  holdNext();
  done(["t1"]);
  await act(() => {
    first.result.current.mutate({ taskId: "t1", done: true });
  });
  await waitFor(() => expect(mockGates).toHaveLength(1));
  await act(() => {
    mockGates[0]!({ data: { id: "t1" }, error: null });
  });
  await waitFor(() => expect(first.result.current.isPending).toBe(true));

  // Das Anlegen startet und endet, solange das Nachladen noch läuft.
  await act(() => {
    third.result.current.mutate({ typeId: "ty1", title: "neu", dueDate: "2026-11-01" });
  });
  await waitFor(() => expect(mockGates).toHaveLength(2));
  insert(row("t3", false));
  await act(() => {
    mockGates[1]!({ data: { id: "t3" }, error: null });
  });
  await act(() => {
    releaseHeld();
  });
  await waitFor(() => expect(third.result.current.isSuccess).toBe(true));
  await waitFor(() => expect(first.result.current.isSuccess).toBe(true));

  expect(Object.keys(cached())).toEqual(["t1", "t2", "t3"]);
});
