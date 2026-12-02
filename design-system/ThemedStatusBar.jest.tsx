import { screen } from "@testing-library/react-native";
import { StatusBar } from "expo-status-bar";

import { renderScreen } from "@/testing/renderScreen";

import { ThemedStatusBar } from "./ThemeProvider";
import { useThemeStore } from "./themeStore";

jest.mock("expo-status-bar", () => ({ StatusBar: jest.fn(() => null) }));

const statusBar = StatusBar as unknown as jest.Mock<null, [{ style: string }]>;

function lastStyle() {
  return statusBar.mock.calls[statusBar.mock.calls.length - 1]![0].style;
}

describe("ThemedStatusBar", () => {
  afterEach(async () => {
    // Erst abbauen, dann zurücksetzen: sonst rendert der Reset den Baum außerhalb von act.
    await screen.unmount();
    useThemeStore.setState({ themeName: "light" });
    statusBar.mockClear();
  });

  it("dunkles App-Theme → helle Statusleiste", async () => {
    useThemeStore.setState({ themeName: "dark" });
    await renderScreen(<ThemedStatusBar />);
    expect(lastStyle()).toBe("light");
  });

  it("helles App-Theme → dunkle Statusleiste", async () => {
    useThemeStore.setState({ themeName: "light" });
    await renderScreen(<ThemedStatusBar />);
    expect(lastStyle()).toBe("dark");
  });
});
