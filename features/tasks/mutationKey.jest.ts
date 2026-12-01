import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import { createElement, type ReactNode } from "react";

import { createTestQueryClient } from "@/testing/renderScreen";

import { useCreateTask, useDeleteTask, useToggleTaskDone, useUpdateTask } from "./mutations";
import { taskKeys } from "./queries";

jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useCurrentParent: () => ({ data: { id: "p1", family_id: "f1" } }),
}));

test("jeder Schreib-Hook trägt die Wurzel, die er patcht, als mutationKey", async () => {
  // Die Mutationen scheitern erwartet am Supabase-Stub; das Scheitern wird gemeldet.
  jest.spyOn(console, "error").mockImplementation(() => {});
  const queryClient = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);

  const create = await renderHook(() => useCreateTask(), { wrapper });
  const update = await renderHook(() => useUpdateTask(), { wrapper });
  const remove = await renderHook(() => useDeleteTask(), { wrapper });
  const toggle = await renderHook(() => useToggleTaskDone(), { wrapper });

  await act(async () => {
    await Promise.allSettled([
      create.result.current.mutateAsync({
        typeId: "type-1",
        title: "Mathe",
        dueDate: "2026-12-01",
      }),
      update.result.current.mutateAsync({
        taskId: "t1",
        changes: { title: "Mathe 2" },
        baseVersion: "2026-12-01T00:00:00Z",
      }),
      remove.result.current.mutateAsync({ taskId: "t1", baseVersion: "2026-12-01T00:00:00Z" }),
      toggle.result.current.mutateAsync({ taskId: "t1", done: true }),
    ]);
  });

  expect(
    queryClient
      .getMutationCache()
      .getAll()
      .map((m) => m.options.mutationKey),
  ).toEqual([taskKeys.familyRoot, taskKeys.familyRoot, taskKeys.familyRoot, taskKeys.familyRoot]);
});
