import { act, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import { type AuthLink, usePendingAuthLinkStore } from "@/features/auth/pendingAuthLink";
import { renderScreen } from "@/testing/renderScreen";

import { AuthLinkHost } from "./AuthLinkHost";

const mockConfirm = jest.fn<Promise<boolean>, [unknown]>();
const mockSignOut = jest.fn<Promise<void>, [unknown]>();
const mockVerifyOtp = jest.fn<Promise<{ error: Error | null }>, [unknown]>();
let mockStatus: "loading" | "authenticated" | "unauthenticated" = "authenticated";

// Echter Store und echtes Einlösen; gemockt sind Sitzung, Abmelden, Dialog und Netz.
jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useSession: () => ({ status: mockStatus, session: null, userId: null }),
  useSignOut: () => ({ mutateAsync: mockSignOut }),
}));

jest.mock("@/app-sections/shared", () => ({
  ...jest.requireActual<typeof import("@/app-sections/shared")>("@/app-sections/shared"),
  confirmDestructive: (labels: unknown) => mockConfirm(labels),
}));

jest.mock("@/features/supabase", () => ({
  supabase: { auth: { verifyOtp: (args: unknown) => mockVerifyOtp(args) } },
}));

jest.mock("expo-router", () => ({ router: { replace: jest.fn() } }));

const CONFIRM: AuthLink = { kind: "auth-confirm", tokenHash: "h1", otpType: "email" };
const RECOVERY: AuthLink = { kind: "auth-recovery", tokenHash: "h2", otpType: "recovery" };

const arrive = (link: AuthLink) => usePendingAuthLinkStore.setState({ link });
const pending = () => usePendingAuthLinkStore.getState().link;

describe("AuthLinkHost", () => {
  beforeEach(() => {
    mockConfirm.mockReset();
    mockSignOut.mockReset().mockResolvedValue(undefined);
    jest.mocked(router.replace).mockReset();
    mockVerifyOtp.mockReset().mockResolvedValue({ error: null });
    usePendingAuthLinkStore.setState({ link: null });
  });

  it("mit Sitzung: löst vor der Antwort nichts ein und meldet nicht ab", async () => {
    mockStatus = "authenticated";
    mockConfirm.mockReturnValue(new Promise<boolean>(() => {}));
    arrive(CONFIRM);

    await renderScreen(<AuthLinkHost />);
    await waitFor(() => expect(mockConfirm).toHaveBeenCalledTimes(1));

    expect(mockConfirm).toHaveBeenCalledWith({
      title: "Über diesen Link neu anmelden?",
      body: expect.stringContaining("selbst angefordert"),
      confirm: "Neu anmelden",
      cancel: "Abbrechen",
    });
    expect(mockVerifyOtp).not.toHaveBeenCalled();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it("mit Sitzung: Abbrechen verwirft den Link, das Konto bleibt", async () => {
    mockStatus = "authenticated";
    mockConfirm.mockResolvedValue(false);
    arrive(CONFIRM);

    const { rerender } = await renderScreen(<AuthLinkHost />);
    await waitFor(() => expect(mockConfirm).toHaveBeenCalledTimes(1));
    // Meldet sich später jemand ab, darf der abgelehnte Link nicht doch noch greifen.
    mockStatus = "unauthenticated";
    await rerender(<AuthLinkHost />);

    expect(pending()).toBeNull();
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(mockVerifyOtp).not.toHaveBeenCalled();
  });

  it("mit Sitzung: Bestätigen meldet zuerst dieses Gerät ab und löst erst im Login ein", async () => {
    mockStatus = "authenticated";
    mockConfirm.mockResolvedValue(true);
    let finishSignOut: () => void = () => {};
    mockSignOut.mockReturnValue(new Promise((resolve) => (finishSignOut = resolve)));
    arrive(CONFIRM);

    const { rerender } = await renderScreen(<AuthLinkHost />);
    await waitFor(() => expect(mockSignOut).toHaveBeenCalledWith("local"));
    // Die Sitzung ist schon weg, `useSignOut` räumt aber noch die Daten des alten Kontos.
    mockStatus = "unauthenticated";
    await rerender(<AuthLinkHost />);
    expect(mockVerifyOtp).not.toHaveBeenCalled();
    await act(() => {
      finishSignOut();
    });

    await waitFor(() =>
      expect(mockVerifyOtp).toHaveBeenCalledWith({ token_hash: "h1", type: "email" }),
    );
    expect(mockVerifyOtp).toHaveBeenCalledTimes(1);
    expect(mockConfirm).toHaveBeenCalledTimes(1);
  });

  it("ein neuerer Link überholt den offenen Dialog: dessen Antwort zählt nicht mehr", async () => {
    mockStatus = "authenticated";
    let answerFirst: (ok: boolean) => void = () => {};
    mockConfirm
      .mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)))
      .mockReturnValueOnce(new Promise(() => {}));
    arrive(CONFIRM);

    await renderScreen(<AuthLinkHost />);
    await act(() => {
      arrive(RECOVERY);
    });
    expect(mockConfirm).toHaveBeenCalledTimes(2);
    await act(() => {
      answerFirst(true);
    });

    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it("ein neuerer Link während des Abmeldens: der alte verfällt, die neue Rückfrage gilt", async () => {
    mockStatus = "authenticated";
    mockConfirm.mockResolvedValueOnce(true).mockReturnValueOnce(new Promise<boolean>(() => {}));
    let finishSignOut: () => void = () => {};
    mockSignOut.mockReturnValue(new Promise((resolve) => (finishSignOut = resolve)));
    arrive(CONFIRM);

    await renderScreen(<AuthLinkHost />);
    await waitFor(() => expect(mockSignOut).toHaveBeenCalledTimes(1));
    await act(() => {
      arrive(RECOVERY);
    });
    await act(() => {
      finishSignOut();
    });

    expect(mockConfirm).toHaveBeenCalledTimes(2);
    expect(usePendingAuthLinkStore.getState()).toEqual({ link: null, asking: RECOVERY });
  });

  it("scheitert das Abmelden, wird nichts eingelöst", async () => {
    mockStatus = "authenticated";
    mockConfirm.mockResolvedValue(true);
    mockSignOut.mockRejectedValue(new Error("Netz weg"));
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    arrive(CONFIRM);

    await renderScreen(<AuthLinkHost />);
    await waitFor(() => expect(warn).toHaveBeenCalled());

    expect(mockVerifyOtp).not.toHaveBeenCalled();
    expect(pending()).toBeNull();
    warn.mockRestore();
  });

  it("ohne Sitzung: löst ohne Rückfrage genau einmal ein", async () => {
    mockStatus = "unauthenticated";
    arrive(RECOVERY);

    const { rerender } = await renderScreen(<AuthLinkHost />);
    await rerender(<AuthLinkHost />);

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/(auth)/new-password"));
    expect(mockVerifyOtp).toHaveBeenCalledTimes(1);
    expect(mockVerifyOtp).toHaveBeenCalledWith({ token_hash: "h2", type: "recovery" });
    expect(mockConfirm).not.toHaveBeenCalled();
  });

  it("abgelaufener Reset-Link führt zum erneuten Anfordern", async () => {
    mockStatus = "unauthenticated";
    mockVerifyOtp.mockResolvedValue({ error: new Error("Email link is invalid or has expired") });
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    arrive(RECOVERY);

    await renderScreen(<AuthLinkHost />);

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/(auth)/reset-password"));
    warn.mockRestore();
  });

  it("wartet, solange die Sitzung noch lädt", async () => {
    mockStatus = "loading";
    await renderScreen(<AuthLinkHost />);
    await act(() => {
      arrive(CONFIRM);
    });

    expect(mockVerifyOtp).not.toHaveBeenCalled();
    expect(mockConfirm).not.toHaveBeenCalled();
    expect(pending()).toEqual(CONFIRM);
  });
});
