import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Share } from "react-native";

import { renderScreen } from "@/testing/renderScreen";
import { tapTwice } from "@/testing/tapTwice";

import { FamilieScreen } from "./FamilieScreen";

interface Response {
  data: unknown;
  error: unknown;
}

const PARENT = {
  id: "p1",
  family_id: "f1",
  auth_user_id: "test-user-id",
  name: "Anna",
  short: "A",
  color: "#7C9CBF",
};

// Läuft erst in ferner Zukunft ab, sonst sperrt die Karte das Teilen („Abgelaufen").
const INVITE = {
  token: "T1",
  family_id: "f1",
  created_at: "2026-12-01T10:00:00Z",
  created_by: "p1",
  expires_at: "2099-01-01T00:00:00Z",
  used_at: null,
};

const mockInsert = jest.fn<Promise<Response>, [values: Record<string, unknown>]>();
const mockDelete = jest.fn<Promise<{ error: unknown }>, []>();
const mockRpc = jest.fn<Promise<Response>, [fn: string, args: unknown]>();
const mockConfirm = jest.fn<Promise<boolean>, [unknown]>();

// Echte Einladungs-Mutationen aus dem Barrel; gemockt sind nur die Lese-Hooks.
jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useCurrentParent: () => ({ data: PARENT, isLoading: false, isLoadingError: false }),
  useFamilyChildren: () => ({ data: [], isLoading: false, isLoadingError: false }),
  useFamilyParents: () => ({ data: [PARENT], isLoading: false, isLoadingError: false }),
  useFamilyPendingInvitations: () => ({ data: [INVITE], isLoading: false, isLoadingError: false }),
}));

jest.mock("@/features/supabase", () => ({
  supabase: {
    from: () => ({
      insert: (values: Record<string, unknown>) => ({
        select: () => ({ single: () => mockInsert(values) }),
      }),
      delete: () => ({ eq: () => ({ eq: () => mockDelete() }) }),
    }),
    rpc: (fn: string, args: unknown) => mockRpc(fn, args),
  },
}));

jest.mock("@/app-sections/shared", () => ({
  ...jest.requireActual<typeof import("@/app-sections/shared")>("@/app-sections/shared"),
  confirmDestructive: (labels: unknown) => mockConfirm(labels),
}));

jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
}));

const SHARED = { action: "sharedAction", activityType: undefined };

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

function knopf(name: string) {
  return screen.getByRole("button", { name });
}

async function tippe(name: string) {
  await fireEvent.press(knopf(name));
}

describe("FamilieScreen — Einladungs-Aktionen", () => {
  let share: jest.SpyInstance;

  beforeEach(() => {
    mockInsert.mockReset().mockResolvedValue({ data: { ...INVITE, token: "T3" }, error: null });
    mockDelete.mockReset().mockResolvedValue({ error: null });
    mockRpc.mockReset().mockResolvedValue({ data: "T2", error: null });
    mockConfirm.mockReset();
    share = jest.spyOn(Share, "share").mockResolvedValue(SHARED);
  });

  afterEach(() => {
    share.mockRestore();
  });

  it("Doppeltipp auf Weitere Person einladen: eine Einladung", async () => {
    await renderScreen(<FamilieScreen />);
    await tapTwice(knopf("Weitere Person einladen"));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(mockInsert).toHaveBeenCalledTimes(1);
  });

  it("Doppeltipp auf Neu generieren: ein neuer Link", async () => {
    await renderScreen(<FamilieScreen />);
    await tapTwice(knopf("Neu generieren"));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith("regenerate_invitation", { p_token: "T1" });
  });

  it("Doppeltipp auf Widerrufen: ein Dialog", async () => {
    const dialog = deferred<boolean>();
    mockConfirm.mockReturnValue(dialog.promise);
    await renderScreen(<FamilieScreen />);
    await tapTwice(knopf("Widerrufen"));
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    await act(async () => {
      dialog.resolve(true);
      await dialog.promise;
    });
    await waitFor(() => expect(mockDelete).toHaveBeenCalledTimes(1));
  });

  it("Widerrufen abgebrochen: Einladen geht wieder", async () => {
    mockConfirm.mockResolvedValue(false);
    await renderScreen(<FamilieScreen />);
    await tippe("Widerrufen");
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    await tippe("Weitere Person einladen");
    await waitFor(() => expect(mockInsert).toHaveBeenCalledTimes(1));
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it("solange das Teilen offen ist, startet keine zweite Aktion", async () => {
    const sheet = deferred<typeof SHARED>();
    share.mockReturnValueOnce(sheet.promise);
    await renderScreen(<FamilieScreen />);
    await tippe("Erneut teilen");
    expect(share).toHaveBeenCalledTimes(1);
    await tippe("Weitere Person einladen");
    expect(mockInsert).not.toHaveBeenCalled();
    await act(async () => {
      sheet.resolve(SHARED);
      await sheet.promise;
    });
    await tippe("Weitere Person einladen");
    await waitFor(() => expect(mockInsert).toHaveBeenCalledTimes(1));
  });
});
