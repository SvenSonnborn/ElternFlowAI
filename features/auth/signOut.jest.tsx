/** Was `useSignOut` mit dem Query-Cache tut: nichts, das räumt der Kontowechsel. */
import type { ReactNode } from "react";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";

import { useSignOut } from "./mutations";

const mockSignOut = jest.fn<Promise<{ error: Error | null }>, []>();
jest.mock("@/features/supabase", () => ({ supabase: { auth: { signOut: () => mockSignOut() } } }));

/** Eigener Client ohne `onError`-Konsolenmeldung: Der Fehlschlag ist hier erwartet. */
async function setup() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  queryClient.setQueryData(["tasks"], ["Aufgabe"]);
  const view = await renderHook(() => useSignOut(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
  return { queryClient, view };
}

describe("useSignOut", () => {
  it("behält die Daten, wenn das Abmelden scheitert", async () => {
    const offline = new Error("offline");
    mockSignOut.mockResolvedValue({ error: offline });
    const { queryClient, view } = await setup();
    await act(async () => {
      await expect(view.result.current.mutateAsync()).rejects.toBe(offline);
    });
    expect(queryClient.getQueryData(["tasks"])).toEqual(["Aufgabe"]);
    queryClient.clear();
  });

  it("löst auf, auch wenn der Cache mitten im Abmelden geleert wird", async () => {
    const { queryClient, view } = await setup();
    mockSignOut.mockImplementation(() => {
      queryClient.clear();
      return Promise.resolve({ error: null });
    });
    await act(async () => {
      await expect(view.result.current.mutateAsync("local")).resolves.toBeUndefined();
    });
  });
});
