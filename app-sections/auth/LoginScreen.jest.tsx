import { fireEvent, screen } from "@testing-library/react-native";

import { useSessionStore } from "@/features/auth";
import i18n from "@/features/i18n";
import { refocus } from "@/testing/focusEffect";
import { renderScreen } from "@/testing/renderScreen";
import { tapTwice } from "@/testing/tapTwice";

import { LoginScreen } from "./LoginScreen";

const mockSignIn = { mutateAsync: jest.fn(), isPending: false, error: null as Error | null };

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

describe("LoginScreen: Fehlerbox", () => {
  beforeEach(() => {
    mockSignIn.error = null;
    useSessionStore.setState({ emailConfirmed: false });
  });

  it("falsche Zugangsdaten: Überschrift und was jetzt hilft", async () => {
    mockSignIn.error = new Error("Invalid login credentials");
    await renderScreen(<LoginScreen />);
    expect(screen.getByText("E-Mail oder Passwort falsch")).toBeOnTheScreen();
    expect(
      screen.getByText("Versuch es noch einmal oder setze dein Passwort zurück."),
    ).toBeOnTheScreen();
  });

  it.each([
    ["Network request failed", "auth.error.network"],
    ["Email not confirmed", "auth.error.emailNotConfirmed"],
  ])("%s: nur die Ursache, keine Schuld bei den Zugangsdaten", async (message, key) => {
    mockSignIn.error = new Error(message);
    await renderScreen(<LoginScreen />);
    expect(screen.getByText(i18n.t(key))).toBeOnTheScreen();
    expect(screen.queryByText(/Passwort falsch/)).toBeNull();
  });
});

describe("LoginScreen: Bestätigungs-Hinweis", () => {
  const HINWEIS = "Deine E-Mail ist bestätigt. Melde dich jetzt an.";

  // Zurücksetzen vor jedem Test: Im `afterEach` wäre der Screen noch gemountet und React warnte.
  beforeEach(() => {
    mockSignIn.error = null;
    useSessionStore.setState({ emailConfirmed: false });
  });

  it("Merker gesetzt: Hinweis", async () => {
    useSessionStore.setState({ emailConfirmed: true });
    await renderScreen(<LoginScreen />);
    expect(screen.getByText(HINWEIS)).toBeOnTheScreen();
  });

  it("Merker und Anmeldefehler: nur die Fehlerbox", async () => {
    useSessionStore.setState({ emailConfirmed: true });
    mockSignIn.error = new Error("Invalid login credentials");
    await renderScreen(<LoginScreen />);
    expect(screen.getByText(i18n.t("auth.error.title"))).toBeOnTheScreen();
    expect(screen.queryByText(HINWEIS)).toBeNull();
  });

  it("nach einem gescheiterten Versuch bleibt der Hinweis weg, auch beim erneuten", async () => {
    useSessionStore.setState({ emailConfirmed: true });
    mockSignIn.mutateAsync.mockRejectedValueOnce(new Error("bad"));
    await renderScreen(<LoginScreen />);
    await fireEvent.changeText(screen.getByTestId("login-email"), "a@test.local");
    await fireEvent.changeText(screen.getByTestId("login-password"), "geheim123");
    // `error` bleibt im Mock null, wie bei TanStack während des nächsten Versuchs.
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("auth.signIn") }));
    expect(screen.queryByText(HINWEIS)).toBeNull();
  });

  it("ohne Merker: nichts", async () => {
    await renderScreen(<LoginScreen />);
    expect(screen.queryByText(HINWEIS)).toBeNull();
  });
});
