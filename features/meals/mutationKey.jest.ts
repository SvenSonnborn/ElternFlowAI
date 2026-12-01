import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import { createElement, type ReactNode } from "react";

import { createTestQueryClient } from "@/testing/renderScreen";

import type { RecipeRow } from "./types";

import { mealKeys } from "./queries";
import { usePlanMeal, useRemoveMeal, useReplaceMeal } from "./useMealMutations";

jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useCurrentParent: () => ({ data: { id: "p1", family_id: "f1" } }),
}));

const recipe = { id: "r1" } as RecipeRow;

test("jeder Schreib-Hook trägt die Wurzel, die er patcht, als mutationKey", async () => {
  // Die Mutationen scheitern erwartet am Supabase-Stub; das Scheitern wird gemeldet.
  jest.spyOn(console, "error").mockImplementation(() => {});
  const queryClient = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);

  const plan = await renderHook(() => usePlanMeal(), { wrapper });
  const replace = await renderHook(() => useReplaceMeal(), { wrapper });
  const remove = await renderHook(() => useRemoveMeal(), { wrapper });

  await act(async () => {
    await Promise.allSettled([
      plan.result.current.mutateAsync({ date: "2026-12-01", slot: "dinner", recipe }),
      replace.result.current.mutateAsync({
        entryId: "e1",
        seenRecipeId: "r0",
        date: "2026-12-01",
        slot: "dinner",
        recipe,
      }),
      remove.result.current.mutateAsync({
        entryId: "e1",
        seenRecipeId: "r0",
        date: "2026-12-01",
        slot: "dinner",
      }),
    ]);
  });

  expect(
    queryClient
      .getMutationCache()
      .getAll()
      .map((m) => m.options.mutationKey),
  ).toEqual([mealKeys.plansRoot, mealKeys.plansRoot, mealKeys.plansRoot]);
});
