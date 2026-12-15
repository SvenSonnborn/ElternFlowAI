import { fireEvent, screen } from "@testing-library/react-native";

import i18n from "@/features/i18n";
import { renderScreen } from "@/testing/renderScreen";
import { tapTwice } from "@/testing/tapTwice";

import { ResetPasswordScreen } from "./ResetPasswordScreen";

const mockReset = { mutateAsync: jest.fn(), isPending: false, error: null };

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
