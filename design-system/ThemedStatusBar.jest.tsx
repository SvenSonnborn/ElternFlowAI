import type { ReactNode } from "react";

import { render, screen } from "@testing-library/react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";

import RootLayout from "@/app/_layout";
import { renderScreen } from "@/testing/renderScreen";

import { ThemedStatusBar } from "./ThemeProvider";
import { useThemeStore } from "./themeStore";

jest.mock("expo-status-bar", () => ({ StatusBar: jest.fn(() => null) }));
// Tailwind-Direktiven; Jest kann CSS nicht parsen.
jest.mock("@/global.css", () => ({}));

// Nur die Optionen des Root-Stacks interessieren; ein echter Navigator bräuchte
// die Routen-Dateien.
jest.mock("expo-router", () => ({
  ...jest.requireActual<typeof import("expo-router")>("expo-router"),
  Stack: Object.assign(
    jest.fn(() => null),
    { Screen: () => null },
  ),
}));

// `RootLayout` rendert seinen `SafeAreaProvider` ohne `initialMetrics`; der echte
// rendert dann im Test nichts. Der Mock der Bibliothek liefert feste Maße.
jest.mock(
  "react-native-safe-area-context",
  () =>
    jest.requireActual<{ default: typeof import("react-native-safe-area-context") }>(
      "react-native-safe-area-context/jest/mock",
    ).default,
);

// Sitzung, Realtime und Deep Links sprächen mit Supabase; der Gate zeigte beim
// Kaltstart den Splash statt des Stacks.
jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  AuthGate: ({ children }: { children: ReactNode }) => children,
  initDeepLinkHandler: () => () => {},
  useInitSession: () => {},
}));
jest.mock("@/features/realtime", () => ({ useFamilyRealtime: () => {} }));
jest.mock("@/app-sections/auth/InviteLinkHost", () => ({ InviteLinkHost: () => null }));
jest.mock("@/app-sections/event/ScopeSheetHost", () => ({ ScopeSheetHost: () => null }));

const statusBar = StatusBar as unknown as jest.Mock<null, [{ style: string }]>;
const stack = Stack as unknown as jest.Mock<
  null,
  [{ screenOptions?: { statusBarStyle?: string } }]
>;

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

describe("Root-Stack: Statusleiste", () => {
  afterEach(async () => {
    await screen.unmount();
    useThemeStore.setState({ themeName: "light" });
    stack.mockClear();
  });

  // Auf iOS fragt der Root-View-Controller nach dem obersten Screen von
  // react-native-screens; ohne `statusBarStyle` folgt die Leiste dort dem System.
  it.each([
    ["dark", "light"],
    ["light", "dark"],
  ] as const)("App-Theme %s → statusBarStyle %s", async (themeName, style) => {
    useThemeStore.setState({ themeName });
    await render(<RootLayout />);
    const options = stack.mock.calls[stack.mock.calls.length - 1]![0].screenOptions;
    expect(options?.statusBarStyle).toBe(style);
  });
});
