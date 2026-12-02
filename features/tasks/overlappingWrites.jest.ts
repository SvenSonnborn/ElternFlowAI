import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { createElement, type ReactNode } from "react";

import { createTestQueryClient } from "@/testing/renderScreen";

import type { TaskWithType } from "./types";

import { taskKeys } from "./keys";
import { useToggleTaskDone } from "./mutations";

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
        eq: () => chain,
        select: () => chain,
        maybeSingle: () => pending,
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
  const queryFn = jest.fn(() => Promise.resolve(server.map((r) => ({ ...r }))));
  const queryClient = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);

  await renderHook(() => useQuery({ queryKey: KEY, queryFn }), { wrapper });
  await waitFor(() => expect(queryClient.getQueryData(KEY)).toBeDefined());

  const first = await renderHook(() => useToggleTaskDone(), { wrapper });
  const second = await renderHook(() => useToggleTaskDone(), { wrapper });

  const done = (ids: string[]) => {
    server = server.map((r) => (ids.includes(r.id) ? row(r.id, true) : r));
  };
  const cached = () =>
    Object.fromEntries(
      (queryClient.getQueryData<TaskWithType[]>(KEY) ?? []).map((r) => [r.id, r.is_done]),
    );
  return { queryFn, first, second, done, cached };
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
