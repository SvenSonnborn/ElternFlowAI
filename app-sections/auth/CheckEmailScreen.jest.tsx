import { screen } from "@testing-library/react-native";

import i18n from "@/features/i18n";
import { renderScreen } from "@/testing/renderScreen";
import { tapTwice } from "@/testing/tapTwice";

import { CheckEmailScreen } from "./CheckEmailScreen";

const mockResend = jest.fn<Promise<unknown>, [args: unknown]>();

jest.mock("@/features/supabase", () => ({
  supabase: { auth: { resend: (args: unknown) => mockResend(args) } },
}));

jest.mock("expo-router", () => ({
  useFocusEffect:
    jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
      .useFocusEffectMock,
  useLocalSearchParams: () => ({ email: "a@test.local" }),
  router: { back: jest.fn() },
}));

describe("CheckEmailScreen: Sperre", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("Doppeltipp auf Erneut senden: eine Anfrage", async () => {
    mockResend.mockResolvedValue({ error: null });
    await renderScreen(<CheckEmailScreen />);
    await tapTwice(screen.getByRole("button", { name: i18n.t("auth.checkEmail.resend") }));
    expect(mockResend).toHaveBeenCalledTimes(1);
  });

  it("Fehler beim Senden: Knopf bleibt nach dem Versuch gesperrt, kein zweiter Aufruf", async () => {
    mockResend.mockRejectedValue(new Error("offline"));
    await renderScreen(<CheckEmailScreen />);
    await tapTwice(screen.getByRole("button", { name: i18n.t("auth.checkEmail.resend") }));
    expect(mockResend).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: i18n.t("auth.checkEmail.title") })).toBeDisabled();
  });
});
