import AsyncStorage from "@react-native-async-storage/async-storage";
import { Appearance, Platform } from "react-native";

import { useThemeStore } from "@/design-system/themeStore";
import i18n from "@/features/i18n";

import {
  chooseLanguage,
  chooseTheme,
  hydrateDevicePreferences,
  useDevicePreferencesStore,
} from "./devicePreferences";

// Jest löst Dateien für iOS auf; die Sprache der Systemdialoge setzt nur Android.
jest.mock("./systemLanguage", () =>
  jest.requireActual<typeof import("./systemLanguage")>("./systemLanguage.android"),
);

const mockSetLanguage = jest.fn((_tag: string) => Promise.resolve());
let mockModuleMissing = false;
jest.mock("expo", () => {
  const actual = jest.requireActual<typeof import("expo")>("expo");
  return {
    ...actual,
    requireNativeModule: (name: string) => {
      if (name !== "AppLocale") return actual.requireNativeModule<object>(name);
      if (mockModuleMissing) throw new Error("Cannot find native module 'AppLocale'");
      return { setLanguage: mockSetLanguage };
    },
  };
});

const getItem = jest.mocked(AsyncStorage.getItem);
let setColorScheme: jest.SpyInstance;

function stored(values: Record<string, string>) {
  getItem.mockImplementation((key) => Promise.resolve(values[key] ?? null));
}

beforeEach(async () => {
  await i18n.changeLanguage("de");
  useDevicePreferencesStore.setState({ hydrated: false });
  useThemeStore.setState({ themeName: "light" });
  mockSetLanguage.mockClear();
  setColorScheme = jest.spyOn(Appearance, "setColorScheme").mockImplementation(() => {});
});

afterEach(() => {
  mockModuleMissing = false;
  jest.restoreAllMocks();
});

describe("Systemdialoge folgen der App", () => {
  it("Kaltstart ohne gespeicherte Wahl: helles Design und die Sprache der App", async () => {
    stored({});
    await hydrateDevicePreferences();
    expect(setColorScheme).toHaveBeenLastCalledWith("light");
    expect(mockSetLanguage).toHaveBeenLastCalledWith("de-DE");
  });

  it("Kaltstart mit gespeicherter Wahl", async () => {
    stored({ "settings.theme": "dark", "settings.language": "en" });
    await hydrateDevicePreferences();
    expect(setColorScheme).toHaveBeenLastCalledWith("dark");
    // Britisch wie die iOS-Auswahl.
    expect(mockSetLanguage).toHaveBeenLastCalledWith("en-GB");
  });

  it("Wechsel in den Einstellungen", async () => {
    await chooseTheme("dark");
    expect(setColorScheme).toHaveBeenLastCalledWith("dark");
    await chooseLanguage("en");
    expect(mockSetLanguage).toHaveBeenLastCalledWith("en-GB");
  });

  // Ein älterer Debug-Build kennt das Modul nicht, dann wirft schon das Laden.
  it.each(["fehlt", "scheitert"])("das native Modul %s: die App startet trotzdem", async (fall) => {
    stored({});
    mockModuleMissing = fall === "fehlt";
    mockSetLanguage.mockRejectedValueOnce(new Error("abgelehnt"));
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    await hydrateDevicePreferences();
    await Promise.resolve();
    expect(useDevicePreferencesStore.getState().hydrated).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("Web: react-native-web kennt setColorScheme nicht", async () => {
    jest.replaceProperty(Platform, "OS", "web");
    await chooseTheme("dark");
    expect(setColorScheme).not.toHaveBeenCalled();
  });
});
