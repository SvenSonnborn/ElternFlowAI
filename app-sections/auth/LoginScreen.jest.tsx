import { fireEvent, screen } from "@testing-library/react-native";

import { renderScreen } from "@/testing/renderScreen";

import { LoginScreen } from "./LoginScreen";

jest.mock("expo-router", () => ({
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
