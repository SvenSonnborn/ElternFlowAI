import { fireEvent, screen } from "@testing-library/react-native";

import i18n from "@/features/i18n";
import { refocus } from "@/testing/focusEffect";
import { renderScreen } from "@/testing/renderScreen";
import { tapTwice } from "@/testing/tapTwice";

import { LoginScreen } from "./LoginScreen";

const mockSignIn = { mutateAsync: jest.fn(), isPending: false, error: null };

jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useSignIn: () => mockSignIn,
}));

jest.mock("expo-router", () => ({
  useFocusEffect:
    jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
      .useFocusEffectMock,
  Link: ({ children }: { children: unknown }) => children,
  router: { push: jest.fn() },
}));

describe("LoginScreen", () => {
  it("trägt an der Wurzel die testID, auf die der Startcheck wartet", async () => {
    await renderScreen(<LoginScreen />);

    // Vertrag mit `.maestro/startcheck.yaml`: Der Startcheck in der CI erkennt
    // den Login an dieser testID, nicht am Text, der an Gerätesprache und Copy
    // hängt. Wer sie umbenennt, muss den Flow mitziehen.
    expect(screen.getByTestId("login-screen")).toBeTruthy();
  });

  it("trägt die testIDs für den E2E-Login", async () => {
    await renderScreen(<LoginScreen />);

    // Die IDs sitzen am Eingabefeld selbst: Maestro tippt das Element an und
    // schreibt dann ins fokussierte Feld. Eine ID an der Hülle träfe keinen Input.
    await fireEvent.changeText(screen.getByTestId("login-email"), "a@test.local");
    expect(screen.getByDisplayValue("a@test.local")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("login-password"), "geheim123");
    expect(screen.getByDisplayValue("geheim123")).toBeTruthy();
    expect(screen.getByTestId("login-submit")).toBeTruthy();
  });
});

describe("LoginScreen: Sperre", () => {
  async function fillAndGetButton() {
    await renderScreen(<LoginScreen />);
    await fireEvent.changeText(screen.getByTestId("login-email"), "a@test.local");
    await fireEvent.changeText(screen.getByTestId("login-password"), "geheim123");
    return screen.getByRole("button", { name: i18n.t("auth.signIn") });
  }

  beforeEach(() => {
    jest.clearAllMocks();
    mockSignIn.mutateAsync.mockResolvedValue(undefined);
  });

  it("Doppeltipp auf Anmelden: ein signIn", async () => {
    await tapTwice(await fillAndGetButton());
    expect(mockSignIn.mutateAsync).toHaveBeenCalledTimes(1);
  });

  it("Anmelden scheitert: erneuter Tipp meldet an", async () => {
    mockSignIn.mutateAsync.mockRejectedValueOnce(new Error("bad"));
    const button = await fillAndGetButton();
    await fireEvent.press(button);
    await fireEvent.press(button);
    expect(mockSignIn.mutateAsync).toHaveBeenCalledTimes(2);
  });

  it("nach erfolgreichem Anmelden wirkt Anmelden erst nach refocus", async () => {
    const button = await fillAndGetButton();
    await fireEvent.press(button);
    await fireEvent.press(button);
    expect(mockSignIn.mutateAsync).toHaveBeenCalledTimes(1);
    await refocus();
    await fireEvent.press(button);
    expect(mockSignIn.mutateAsync).toHaveBeenCalledTimes(2);
  });
});
