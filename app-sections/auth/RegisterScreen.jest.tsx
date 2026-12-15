import { fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import i18n from "@/features/i18n";
import { refocus } from "@/testing/focusEffect";
import { renderScreen } from "@/testing/renderScreen";
import { tapTwice } from "@/testing/tapTwice";

import { RegisterScreen } from "./RegisterScreen";

const mockSignUp = { mutateAsync: jest.fn(), isPending: false, error: null };

jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useSignUp: () => mockSignUp,
}));

jest.mock("expo-router", () => ({
  useFocusEffect:
    jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
      .useFocusEffectMock,
  router: { replace: jest.fn(), back: jest.fn() },
}));

async function fill() {
  await renderScreen(<RegisterScreen />);
  await fireEvent.changeText(screen.getByLabelText(i18n.t("auth.email")), "a@test.local");
  await fireEvent.changeText(screen.getByLabelText(i18n.t("auth.password")), "Sicher#2026");
  await fireEvent.press(screen.getByRole("checkbox"));
  return screen.getByRole("button", { name: i18n.t("auth.register.submit") });
}

describe("RegisterScreen: Sperre", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSignUp.mutateAsync.mockResolvedValue(undefined);
  });

  it("Doppeltipp: ein signUp, ein replace", async () => {
    await tapTwice(await fill());
    expect(mockSignUp.mutateAsync).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledTimes(1);
  });

  it("Registrieren scheitert: erneuter Tipp", async () => {
    mockSignUp.mutateAsync.mockRejectedValueOnce(new Error("bad"));
    const button = await fill();
    await fireEvent.press(button);
    await fireEvent.press(button);
    expect(mockSignUp.mutateAsync).toHaveBeenCalledTimes(2);
  });

  it("nach Erfolg wirkt der Knopf erst nach refocus", async () => {
    const button = await fill();
    await fireEvent.press(button);
    await fireEvent.press(button);
    expect(mockSignUp.mutateAsync).toHaveBeenCalledTimes(1);
    await refocus();
    await fireEvent.press(button);
    expect(mockSignUp.mutateAsync).toHaveBeenCalledTimes(2);
  });
});
