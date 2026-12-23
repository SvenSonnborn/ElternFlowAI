import { fireEvent, screen } from "@testing-library/react-native";

import i18n from "@/features/i18n";
import { renderScreen } from "@/testing/renderScreen";
import { tapTwice } from "@/testing/tapTwice";

import { ResetPasswordScreen } from "./ResetPasswordScreen";

const mockReset = { mutateAsync: jest.fn(), isPending: false, error: null };
const mockVerifyOtp = jest.fn<Promise<{ error: object | null }>, [object]>();

jest.mock("@/features/supabase", () => ({
  supabase: { auth: { verifyOtp: (args: object) => mockVerifyOtp(args) } },
}));

jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useResetPassword: () => mockReset,
}));

jest.mock("expo-router", () => ({
  useFocusEffect:
    jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
      .useFocusEffectMock,
  router: { replace: jest.fn(), back: jest.fn() },
}));

async function fill() {
  await renderScreen(<ResetPasswordScreen />);
  await fireEvent.changeText(screen.getByLabelText(i18n.t("auth.email")), "a@test.local");
  return screen.getByRole("button", { name: i18n.t("auth.reset.submit") });
}

describe("ResetPasswordScreen: Sperre", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockReset.mutateAsync.mockResolvedValue(undefined);
  });

  it("Doppeltipp: eine Anfrage", async () => {
    await tapTwice(await fill());
    expect(mockReset.mutateAsync).toHaveBeenCalledTimes(1);
  });

  it("nach „gesendet“: erneutes Senden schickt eine zweite Anfrage", async () => {
    const button = await fill();
    await fireEvent.press(button);
    expect(screen.getByText(i18n.t("auth.reset.success"))).toBeTruthy();
    await fireEvent.press(button);
    expect(mockReset.mutateAsync).toHaveBeenCalledTimes(2);
  });
});

describe("ResetPasswordScreen: Code aus der Mail", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockReset.mutateAsync.mockResolvedValue(undefined);
    mockVerifyOtp.mockResolvedValue({ error: null });
  });

  async function enterCode(code: string) {
    await fireEvent.press(await fill());
    await fireEvent.changeText(screen.getByLabelText(i18n.t("auth.reset.codeField")), code);
    return screen.getByRole("button", { name: i18n.t("action.next") });
  }

  it("fragt erst nach dem Senden nach dem Code", async () => {
    const button = await fill();
    expect(screen.queryByLabelText(i18n.t("auth.reset.codeField"))).toBeNull();
    await fireEvent.press(button);
    expect(screen.getByLabelText(i18n.t("auth.reset.codeField"))).toBeTruthy();
  });

  it("löst den Code als Reset ein, bei Doppeltipp nur einmal", async () => {
    await tapTwice(await enterCode(" 12345678 "));
    expect(mockVerifyOtp).toHaveBeenCalledTimes(1);
    expect(mockVerifyOtp).toHaveBeenCalledWith({
      email: "a@test.local",
      token: "12345678",
      type: "recovery",
    });
  });

  it("falscher Code: Hinweis, und ein neuer Versuch geht", async () => {
    mockVerifyOtp.mockResolvedValue({ error: { code: "otp_expired", message: "invalid" } });
    // Der Test-QueryClient meldet jede gescheiterte Mutation.
    jest.spyOn(console, "error").mockImplementation(() => {});
    const next = await enterCode("00000000");
    await fireEvent.press(next);
    expect(await screen.findByText(i18n.t("auth.error.codeInvalid"))).toBeTruthy();
    await fireEvent.press(next);
    expect(mockVerifyOtp).toHaveBeenCalledTimes(2);
  });

  it.each(["auth.reset.codeField", "auth.email"])(
    "der Hinweis verschwindet beim Ändern von %s",
    async (field) => {
      mockVerifyOtp.mockResolvedValue({ error: { code: "otp_expired", message: "invalid" } });
      jest.spyOn(console, "error").mockImplementation(() => {});
      await fireEvent.press(await enterCode("00000000"));
      expect(await screen.findByText(i18n.t("auth.error.codeInvalid"))).toBeTruthy();
      await fireEvent.changeText(screen.getByLabelText(i18n.t(field)), "b@test.local");
      expect(screen.queryByText(i18n.t("auth.error.codeInvalid"))).toBeNull();
    },
  );

  it("der Hinweis verschwindet, sobald man einen neuen Code anfordert", async () => {
    mockVerifyOtp.mockResolvedValue({ error: { code: "otp_expired", message: "invalid" } });
    jest.spyOn(console, "error").mockImplementation(() => {});
    await fireEvent.press(await enterCode("00000000"));
    expect(await screen.findByText(i18n.t("auth.error.codeInvalid"))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("auth.reset.submit") }));
    expect(screen.queryByText(i18n.t("auth.error.codeInvalid"))).toBeNull();
  });

  it("sperrt beide Felder, solange der Code geprüft wird", async () => {
    mockVerifyOtp.mockReturnValue(new Promise(() => {}));
    await fireEvent.press(await enterCode("12345678"));
    for (const field of ["auth.email", "auth.reset.codeField"]) {
      expect(screen.getByLabelText(i18n.t(field))).toHaveProp("editable", false);
    }
  });
});
