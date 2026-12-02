import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { createElement, type ReactNode } from "react";

import { createTestQueryClient } from "@/testing/renderScreen";

import type { MealPlanEntryWithRecipe } from "./types";

import { mealKeys } from "./queries";
import { useRemoveMeal } from "./useMealMutations";

jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useCurrentParent: () => ({ data: { id: "p1", family_id: "f1" } }),
}));

// Je `removeMeal`-Aufruf ein eigenes Tor: die Löschung endet erst, wenn der Test sie freigibt.
const mockGates: (() => void)[] = [];

jest.mock("./mutations", () => ({
  ...jest.requireActual<typeof import("./mutations")>("./mutations"),
  removeMeal: jest.fn(() => new Promise<void>((resolve) => mockGates.push(resolve))),
}));

// Dienstag 2026-12-01, Wochenstart (Montag) 2026-11-30.
const KEY = mealKeys.plan("2026-11-30");

const entry = (id: string, slot: "lunch" | "dinner", date = "2026-12-01") =>
  ({
    id,
    date,
    meal_slot: slot,
    recipe_id: "r1",
  }) as unknown as MealPlanEntryWithRecipe;

/** Hält eine aktive Query unter der Wurzel (nur aktive lädt `invalidateQueries` nach) und liefert den Serverstand. */
async function setup() {
  let server = [entry("e1", "lunch"), entry("e2", "dinner")];
  const queryFn = jest.fn(() => Promise.resolve(server.map((e) => ({ ...e }))));
  const queryClient = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);

  await renderHook(() => useQuery({ queryKey: KEY, queryFn }), { wrapper });
  await waitFor(() => expect(queryClient.getQueryData(KEY)).toBeDefined());

  const first = await renderHook(() => useRemoveMeal(), { wrapper });
  const second = await renderHook(() => useRemoveMeal(), { wrapper });

  const removed = (id: string) => {
    server = server.filter((e) => e.id !== id);
  };
  const cachedIds = () =>
    (queryClient.getQueryData<MealPlanEntryWithRecipe[]>(KEY) ?? []).map((e) => e.id);
  const vars = (id: string, slot: "lunch" | "dinner") => ({
    entryId: id,
    seenRecipeId: "r1",
    date: "2026-12-01",
    slot,
  });
  return { queryFn, first, second, removed, cachedIds, vars };
}

beforeEach(() => {
  mockGates.length = 0;
});

test("zwei Löschungen nacheinander: erst die zuletzt fertige lädt nach", async () => {
  const { queryFn, first, second, removed, cachedIds, vars } = await setup();

  await act(() => {
    first.result.current.mutate(vars("e1", "lunch"));
    second.result.current.mutate(vars("e2", "dinner"));
  });
  await waitFor(() => expect(mockGates).toHaveLength(2));

  removed("e1");
  await act(() => {
    mockGates[0]!();
  });
  await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
  expect(queryFn).toHaveBeenCalledTimes(1);
  expect(cachedIds()).toEqual([]);

  removed("e2");
  await act(() => {
    mockGates[1]!();
  });
  await waitFor(() => expect(second.result.current.isSuccess).toBe(true));
  expect(queryFn).toHaveBeenCalledTimes(2);
  expect(cachedIds()).toEqual([]);
});

test("eine einzelne Löschung lädt genau einmal nach", async () => {
  const { queryFn, first, removed, vars } = await setup();

  await act(() => {
    first.result.current.mutate(vars("e1", "lunch"));
  });
  await waitFor(() => expect(mockGates).toHaveLength(1));

  removed("e1");
  await act(() => {
    mockGates[0]!();
  });
  await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
  expect(queryFn).toHaveBeenCalledTimes(2);
});

test("eine Löschung in einer anderen Woche, während ein Nachladen hängt, lädt ihre Woche nach", async () => {
  // Zwei aktive Wochen unter derselben Wurzel; das Nachladen dieser Woche lässt sich anhalten.
  const NEXT = mealKeys.plan("2026-12-07");
  let thisServer = [entry("e1", "lunch")];
  let nextServer = [entry("e3", "lunch", "2026-12-08"), entry("e4", "dinner", "2026-12-08")];
  let holdThisWeek = false;
  let releaseThisWeek: (() => void) | undefined;
  const thisWeek = jest.fn(() => {
    const rows = thisServer.map((e) => ({ ...e }));
    if (!holdThisWeek) return Promise.resolve(rows);
    holdThisWeek = false;
    return new Promise<MealPlanEntryWithRecipe[]>((resolve) => {
      releaseThisWeek = () => resolve(rows);
    });
  });
  const nextWeek = jest.fn(() => Promise.resolve(nextServer.map((e) => ({ ...e }))));
  const queryClient = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  await renderHook(() => useQuery({ queryKey: KEY, queryFn: thisWeek }), { wrapper });
  await renderHook(() => useQuery({ queryKey: NEXT, queryFn: nextWeek }), { wrapper });
  await waitFor(() => expect(queryClient.getQueryData(NEXT)).toBeDefined());
  const first = await renderHook(() => useRemoveMeal(), { wrapper });
  const second = await renderHook(() => useRemoveMeal(), { wrapper });

  // Die erste Löschung ist fertig, ihr Nachladen dieser Woche hängt.
  await act(() => {
    first.result.current.mutate({
      entryId: "e1",
      seenRecipeId: "r1",
      date: "2026-12-01",
      slot: "lunch",
    });
  });
  await waitFor(() => expect(mockGates).toHaveLength(1));
  thisServer = [];
  holdThisWeek = true;
  await act(() => {
    mockGates[0]!();
  });
  await waitFor(() => expect(releaseThisWeek).toBeDefined());

  // Die zweite Löschung in der nächsten Woche startet und endet, solange das Nachladen hängt.
  await act(() => {
    second.result.current.mutate({
      entryId: "e3",
      seenRecipeId: "r1",
      date: "2026-12-08",
      slot: "lunch",
    });
  });
  await waitFor(() => expect(mockGates).toHaveLength(2));
  nextServer = nextServer.filter((e) => e.id !== "e3");
  const loadsBefore = nextWeek.mock.calls.length;
  await act(() => {
    mockGates[1]!();
  });
  await act(() => {
    releaseThisWeek!();
  });
  await waitFor(() => expect(second.result.current.isSuccess).toBe(true));
  await waitFor(() => expect(first.result.current.isSuccess).toBe(true));

  expect(nextWeek.mock.calls.length).toBeGreaterThan(loadsBefore);
});
