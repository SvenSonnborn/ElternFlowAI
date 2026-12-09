import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { Share } from "react-native";

import { refocus } from "@/testing/focusEffect";
import { renderScreen } from "@/testing/renderScreen";
import { tapTwice } from "@/testing/tapTwice";

import { Step3InvitePartner } from "./Step3InvitePartner";

interface Response {
  data: unknown;
  error: unknown;
}

const PARENT = { id: "p1", family_id: "f1", auth_user_id: "test-user-id", name: "Anna" };

const mockInsert = jest.fn<Promise<Response>, [values: Record<string, unknown>]>();

// Echte Einladungs-Mutation aus dem Barrel; gemockt ist nur der Lese-Hook, damit
// die Familie gesetzt ist.
jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useCurrentParent: () => ({ data: PARENT }),
}));

jest.mock("@/features/supabase", () => ({
  supabase: {
    from: () => ({
      insert: (values: Record<string, unknown>) => ({
        select: () => ({ single: () => mockInsert(values) }),
      }),
    }),
  },
}));

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useFocusEffect:
    jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
      .useFocusEffectMock,
}));

const OK = { data: { token: "T1", family_id: "f1" }, error: null };

async function tippe(name: string) {
  await fireEvent.press(screen.getByRole("button", { name }));
}

describe("Step3InvitePartner", () => {
  let share: jest.SpyInstance;

  beforeEach(() => {
    mockInsert.mockReset().mockResolvedValue(OK);
    share = jest.spyOn(Share, "share").mockResolvedValue({
      action: "sharedAction",
      activityType: undefined,
    });
    jest.mocked(router.push).mockReset();
  });

  afterEach(() => {
    share.mockRestore();
  });

  it("Doppeltipp auf Einladung senden: eine Einladung, ein Push", async () => {
    await renderScreen(<Step3InvitePartner />);
    await tapTwice(screen.getByRole("button", { name: "Einladung senden" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/(onboarding)/4"));
    expect(mockInsert).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it("nach Später einladen: Überspringen und Senden tun nichts bis zur Rückkehr", async () => {
    await renderScreen(<Step3InvitePartner />);
    await tippe("Später einladen");
    expect(router.push).toHaveBeenCalledTimes(1);
    await tippe("Überspringen");
    expect(router.push).toHaveBeenCalledTimes(1);
    await tippe("Einladung senden");
    expect(mockInsert).not.toHaveBeenCalled();
    await refocus();
    await tippe("Überspringen");
    expect(router.push).toHaveBeenCalledTimes(2);
  });

  it("Teilen abgebrochen: bleibt, Senden geht wieder", async () => {
    share.mockRejectedValueOnce(new Error("dismissed"));
    // Der QueryClient der Tests meldet jede gescheiterte Mutation per console.error.
    jest.spyOn(console, "error").mockImplementation(() => {});
    await renderScreen(<Step3InvitePartner />);
    await tippe("Einladung senden");
    await waitFor(() => expect(mockInsert).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(router.push).not.toHaveBeenCalled();
    await tippe("Einladung senden");
    await waitFor(() => expect(router.push).toHaveBeenCalledTimes(1));
    expect(mockInsert).toHaveBeenCalledTimes(2);
  });

  it("Anlegen scheitert: Meldung, Senden geht wieder", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockInsert.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "denied" } });
    await renderScreen(<Step3InvitePartner />);
    await tippe("Einladung senden");
    await screen.findByText("Bitte erneut anmelden.");
    expect(router.push).not.toHaveBeenCalled();
    await tippe("Einladung senden");
    await waitFor(() => expect(router.push).toHaveBeenCalledTimes(1));
  });
});
