import { screen } from "@testing-library/react-native";

import NotFoundScreen from "@/app/+not-found";
import { renderScreen } from "@/testing/renderScreen";

jest.mock("expo-router", () => ({
  Link: ({ children }: { children: unknown }) => children,
  Stack: { Screen: () => null },
}));

describe("NotFoundScreen", () => {
  it("folgt der App-Sprache", async () => {
    await renderScreen(<NotFoundScreen />, { language: "en" });

    expect(screen.getByText("This page doesn't exist.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Back to home" })).toBeOnTheScreen();
  });
});
