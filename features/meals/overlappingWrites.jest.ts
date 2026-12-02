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

const entry = (id: string, slot: "lunch" | "dinner") =>
  ({
    id,
    date: "2026-12-01",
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
