import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { createElement, type ReactNode } from "react";

import { createTestQueryClient } from "@/testing/renderScreen";

import { useAcceptInvitation, useCreateFamily, useUpdateFamily } from "./familyMutations";
import { currentParentKey, useCurrentParent } from "./useCurrentParent";

const mockSingle = jest.fn<
  Promise<unknown>,
  [table: string, values: unknown, filters: Record<string, unknown>]
>();
const mockRpc = jest.fn<Promise<unknown>, [fn: string, args: unknown]>();
const mockParentRead = jest.fn<Promise<unknown>, []>();

jest.mock("@/features/supabase", () => ({
  supabase: {
    rpc: (fn: string, args: unknown) => mockRpc(fn, args),
    from: (table: string) => ({
      // Das Lesen der eigenen Eltern-Zeile in `useCurrentParent`.
      select: () => ({ eq: () => ({ maybeSingle: () => mockParentRead() }) }),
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

const ROW = {
  id: "p1",
  family_id: "f1",
  auth_user_id: "test-user-id",
  name: "Anna",
  short: "AN",
  color: "#7DB6A8",
};

async function setupWithParent<T>(useMutationHook: () => T) {
  const queryClient = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  const { result } = await renderHook(
    () => ({ parent: useCurrentParent(), mutation: useMutationHook() }),
    { wrapper },
  );
  await waitFor(() => {
    expect(result.current.parent.isSuccess).toBe(true);
  });
  return { queryClient, result };
}

describe("Gründen und Beitreten", () => {
  beforeEach(() => {
    mockRpc.mockReset().mockResolvedValue({ data: ROW, error: null });
    mockParentRead.mockReset().mockResolvedValue({ data: null, error: null });
  });

  it("useCreateFamily legt die Eltern-Zeile aus der Antwort in den Cache, ohne nachzuladen", async () => {
    const { result } = await setupWithParent(() => useCreateFamily());
    await act(async () => {
      await result.current.mutation.mutateAsync({
        familyName: "Familie Becker",
        parentName: "Anna",
        short: "AN",
        color: "#7DB6A8",
      });
    });
    expect(result.current.parent.data).toEqual(ROW);
    expect(mockParentRead).toHaveBeenCalledTimes(1);
  });

  it("useAcceptInvitation legt die Eltern-Zeile aus der Antwort in den Cache, ohne nachzuladen", async () => {
    const { result } = await setupWithParent(() => useAcceptInvitation());
    await act(async () => {
      await result.current.mutation.mutateAsync({
        token: "t1",
        parentName: "Anna",
        short: "AN",
        color: "#7DB6A8",
      });
    });
    expect(result.current.parent.data).toEqual(ROW);
    expect(mockParentRead).toHaveBeenCalledTimes(1);
  });

  it("useCreateFamily: ein laufendes Lesen überschreibt die Zeile nicht", async () => {
    const { queryClient, result } = await setupWithParent(() => useCreateFamily());
    const finishRead = await startHangingRead(queryClient);
    await act(async () => {
      await result.current.mutation.mutateAsync({
        familyName: "Familie Becker",
        parentName: "Anna",
        short: "AN",
        color: "#7DB6A8",
      });
    });
    await act(() => {
      finishRead();
    });
    // Der Cache, nicht `result.current`: Der Hook rendert erst später neu.
    const key = currentParentKey("test-user-id");
    await waitFor(() => {
      expect(queryClient.getQueryState(key)?.fetchStatus).toBe("idle");
    });
    expect(queryClient.getQueryData(key)).toEqual(ROW);
  });

  it("useAcceptInvitation: ein laufendes Lesen überschreibt die Zeile nicht", async () => {
    const { queryClient, result } = await setupWithParent(() => useAcceptInvitation());
    const finishRead = await startHangingRead(queryClient);
    await act(async () => {
      await result.current.mutation.mutateAsync({
        token: "t1",
        parentName: "Anna",
        short: "AN",
        color: "#7DB6A8",
      });
    });
    await act(() => {
      finishRead();
    });
    // Der Cache, nicht `result.current`: Der Hook rendert erst später neu.
    const key = currentParentKey("test-user-id");
    await waitFor(() => {
      expect(queryClient.getQueryState(key)?.fetchStatus).toBe("idle");
    });
    expect(queryClient.getQueryData(key)).toEqual(ROW);
  });
});

// Ein Lesen, das vor dem Anlegen startet (auf Web etwa beim Zurückkehren in
// den Tab), hängt hier, bis der Test es mit `null` beendet.
async function startHangingRead(queryClient: QueryClient) {
  let resolveRead: (v: unknown) => void = () => {};
  mockParentRead.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveRead = resolve;
      }),
  );
  await act(() => {
    void queryClient.refetchQueries({ queryKey: ["currentParent"] });
  });
  await waitFor(() => {
    expect(mockParentRead).toHaveBeenCalledTimes(2);
  });
  return () => {
    resolveRead({ data: null, error: null });
  };
}
