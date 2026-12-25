import type { Session } from "@supabase/supabase-js";

import { waitFor } from "@testing-library/react-native";
import * as Linking from "expo-linking";
import { router } from "expo-router";

import { initDeepLinkHandler } from "./deepLinkHandler";
import { useSessionStore } from "./session";

const mockExchange = jest.fn<Promise<{ error: Error | null }>, [string]>();
let mockSession: object | null = null;

jest.mock("@/features/supabase", () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: mockSession } }),
      exchangeCodeForSession: (code: string) => mockExchange(code),
    },
  },
}));

jest.mock("expo-router", () => ({ router: { replace: jest.fn() } }));

describe("initDeepLinkHandler: Codes aus der Mail", () => {
  let deliver: (event: { url: string }) => void = () => {};

  beforeEach(() => {
    mockSession = null;
    useSessionStore.setState({ session: null, emailConfirmed: false });
    mockExchange.mockReset().mockResolvedValue({ error: null });
    jest.mocked(router.replace).mockReset();
    jest.spyOn(console, "warn").mockImplementation(() => {});
    jest.spyOn(Linking, "getInitialURL").mockResolvedValue(null);
    jest.spyOn(Linking, "addEventListener").mockImplementation((_type, handler) => {
      deliver = handler;
      return { remove: () => {} };
    });
    initDeepLinkHandler();
  });

  it("löst den Code ein; den Weg danach nimmt AuthGate", async () => {
    deliver({ url: "elternflow://auth/confirm?code=c1" });
    await waitFor(() => expect(mockExchange).toHaveBeenCalledWith("c1"));
    expect(router.replace).not.toHaveBeenCalled();
    expect(useSessionStore.getState().emailConfirmed).toBe(false);
  });

  it("Code nicht einlösbar (nach 5 Minuten, anderes Gerät): zum Login", async () => {
    mockExchange.mockResolvedValue({ error: new Error("flow state has expired") });
    let merkerBeimUmleiten: boolean | undefined;
    jest.mocked(router.replace).mockImplementation(() => {
      merkerBeimUmleiten = useSessionStore.getState().emailConfirmed;
    });
    deliver({ url: "elternflow://auth/confirm?code=spaet" });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/(auth)/login"));
    expect(merkerBeimUmleiten).toBe(true);
  });

  it("Anmeldung mit Passwort kommt dem gescheiterten Einlösen zuvor: kein Merker, kein Umleiten", async () => {
    mockExchange.mockImplementation(() => {
      useSessionStore.setState({ session: {} as Session });
      return Promise.resolve({ error: new Error("flow state has expired") });
    });
    deliver({ url: "elternflow://auth/confirm?code=spaet" });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockExchange).toHaveBeenCalledWith("spaet");
    expect(useSessionStore.getState().emailConfirmed).toBe(false);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("Bestätigung, während jemand angemeldet ist: das Konto bleibt", async () => {
    mockSession = {};
    deliver({ url: "elternflow://auth/confirm?code=c2" });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockExchange).not.toHaveBeenCalled();
    expect(useSessionStore.getState().emailConfirmed).toBe(false);
  });
});
