import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import { createElement, type ReactNode } from "react";

import { createTestQueryClient } from "@/testing/renderScreen";

import { useUpdateFamily } from "./familyMutations";

const mockSingle = jest.fn<
  Promise<unknown>,
  [table: string, values: unknown, filters: Record<string, unknown>]
>();

jest.mock("@/features/supabase", () => ({
  supabase: {
    from: (table: string) => ({
      update: (values: unknown) => {
        const filters: Record<string, unknown> = {};
        const chain = {
          eq: (col: string, val: unknown) => {
            filters[col] = val;
            return chain;
          },
          select: () => chain,
          single: () => mockSingle(table, values, filters),
        };
        return chain;
      },
    }),
  },
}));

async function setup() {
  const queryClient = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  const { result } = await renderHook(() => useUpdateFamily(), { wrapper });
  return { queryClient, result };
}

describe("useUpdateFamily", () => {
  beforeEach(() => {
    mockSingle.mockReset();
  });

  it("schreibt nur den Namen, gefiltert auf die Familie", async () => {
    mockSingle.mockResolvedValue({ data: { id: "f1", name: "Familie Neu" }, error: null });
    const { result } = await setup();
    await act(async () => {
      await result.current.mutateAsync({ id: "f1", name: "Familie Neu" });
    });
    expect(mockSingle).toHaveBeenCalledWith("families", { name: "Familie Neu" }, { id: "f1" });
  });

  it("lädt die Familie nach", async () => {
    mockSingle.mockResolvedValue({ data: { id: "f1", name: "Familie Neu" }, error: null });
    const { queryClient, result } = await setup();
    const spy = jest.spyOn(queryClient, "invalidateQueries");
    await act(async () => {
      await result.current.mutateAsync({ id: "f1", name: "Familie Neu" });
    });
    expect(spy).toHaveBeenCalledWith({ queryKey: ["family", "f1", "self"] });
  });

  it("legt die bestätigte Zeile in den Cache, auch wenn das Nachladen scheitert", async () => {
    const row = { id: "f1", name: "Familie Neu" };
    mockSingle.mockResolvedValue({ data: row, error: null });
    const { queryClient, result } = await setup();
    queryClient.setQueryData(["family", "f1", "self"], { id: "f1", name: "Familie Alt" });
    await act(async () => {
      await result.current.mutateAsync({ id: "f1", name: "Familie Neu" });
    });
    expect(queryClient.getQueryData(["family", "f1", "self"])).toEqual(row);
  });

  it("reicht den Fehler des Servers weiter", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockSingle.mockResolvedValue({ data: null, error: { code: "42501", message: "denied" } });
    const { result } = await setup();
    await act(async () => {
      await expect(result.current.mutateAsync({ id: "f1", name: "X" })).rejects.toMatchObject({
        code: "42501",
      });
    });
  });
});
