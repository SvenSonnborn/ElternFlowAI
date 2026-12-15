import AsyncStorage from "@react-native-async-storage/async-storage";
import { renderHook, waitFor } from "@testing-library/react-native";
import * as SplashScreen from "expo-splash-screen";

import { useThemeStore } from "@/design-system/themeStore";

import { useDevicePreferencesStore } from "./devicePreferences";
import { useHydrateDevicePreferences } from "./useHydrateDevicePreferences";

jest.mock("expo-splash-screen", () => ({ hide: jest.fn(), preventAutoHideAsync: jest.fn() }));

// `getItem` ist im AsyncStorage-Mock schon ein `jest.fn`; `jest.spyOn` gäbe
// dieselbe Funktion zurück, ein Durchreichen ans „Original" riefe sich selbst
// auf. Jeder Test setzt deshalb seine eigene Implementierung.
const getItem = jest.mocked(AsyncStorage.getItem);

beforeEach(() => {
  jest.mocked(SplashScreen.hide).mockClear();
  useDevicePreferencesStore.setState({ hydrated: false });
  useThemeStore.setState({ themeName: "light" });
});

it("versteckt den nativen Splash erst, wenn die Wahl gelesen und angewendet ist", async () => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  getItem.mockImplementation(async (key) => {
    await held;
    return key === "settings.theme" ? "dark" : null;
  });

  await renderHook(() => useHydrateDevicePreferences());
  // Ein eigener Frame läuft nach einem, den der Hook beim Mount geplant hätte:
  // Ein zu frühes Verstecken wäre danach schon geschehen.
  await new Promise((resolve) => requestAnimationFrame(resolve));
  expect(SplashScreen.hide).not.toHaveBeenCalled();

  release();
  await waitFor(() => expect(SplashScreen.hide).toHaveBeenCalledTimes(1));
  expect(useThemeStore.getState().themeName).toBe("dark");
});

it("versteckt den Splash auch, wenn das Lesen scheitert", async () => {
  getItem.mockRejectedValue(new Error("disk"));

  await renderHook(() => useHydrateDevicePreferences());
  await waitFor(() => expect(SplashScreen.hide).toHaveBeenCalledTimes(1));
  expect(useThemeStore.getState().themeName).toBe("light");
});
