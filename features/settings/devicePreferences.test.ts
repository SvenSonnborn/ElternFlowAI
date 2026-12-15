import AsyncStorage from "@react-native-async-storage/async-storage";
import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import i18next from "i18next";

import { useThemeStore } from "@/design-system/themeStore";

import {
  chooseLanguage,
  chooseTheme,
  hydrateDevicePreferences,
  useDevicePreferencesStore,
} from "./devicePreferences";

// i18next bleibt in `bun test` uninitialisiert (ADR-020); beobachtet wird der
// Aufruf, der die Sprache wechselt. Ohne Aufruf bleibt die Gerätesprache.
let changeLanguage: ReturnType<typeof spyOn<typeof i18next, "changeLanguage">>;

function stored(values: Record<string, string>) {
  spyOn(AsyncStorage, "getItem").mockImplementation((key: string) =>
    Promise.resolve(values[key] ?? null),
  );
}

beforeEach(() => {
  useDevicePreferencesStore.setState({ hydrated: false });
  useThemeStore.setState({ themeName: "light" });
  // Die Rückgabe (eine `TFunction`) liest `devicePreferences` nicht.
  changeLanguage = spyOn(i18next, "changeLanguage").mockResolvedValue(undefined as never);
});

afterEach(() => {
  mock.restore();
});

describe("hydrateDevicePreferences", () => {
  test("gespeichertes dunkles Design und Englisch greifen beim Hydrieren", async () => {
    stored({ "settings.theme": "dark", "settings.language": "en" });
    await hydrateDevicePreferences();
    expect(useThemeStore.getState().themeName).toBe("dark");
    expect(changeLanguage).toHaveBeenCalledWith("en");
    expect(useDevicePreferencesStore.getState().hydrated).toBe(true);
  });

  test("ohne gespeicherte Wahl bleiben helles Design und Gerätesprache", async () => {
    stored({});
    await hydrateDevicePreferences();
    expect(useThemeStore.getState().themeName).toBe("light");
    expect(changeLanguage).not.toHaveBeenCalled();
    expect(useDevicePreferencesStore.getState().hydrated).toBe(true);
  });

  test("unbekannte gespeicherte Werte werden übergangen", async () => {
    stored({ "settings.theme": "system", "settings.language": "fr" });
    await hydrateDevicePreferences();
    expect(useThemeStore.getState().themeName).toBe("light");
    expect(changeLanguage).not.toHaveBeenCalled();
    expect(useDevicePreferencesStore.getState().hydrated).toBe(true);
  });

  test("scheitert das Lesen, startet die App mit dem heutigen Verhalten", async () => {
    spyOn(AsyncStorage, "getItem").mockImplementation(() => Promise.reject(new Error("disk")));
    await hydrateDevicePreferences();
    expect(useThemeStore.getState().themeName).toBe("light");
    expect(changeLanguage).not.toHaveBeenCalled();
    expect(useDevicePreferencesStore.getState().hydrated).toBe(true);
  });

  // Sonst bliebe der Start für immer auf dem Splash: Der Hook ruft das Hydrieren
  // mit `void` auf und sähe den Fehler nie.
  test("scheitert der Sprachwechsel, gilt das Design und der Start geht weiter", async () => {
    stored({ "settings.theme": "dark", "settings.language": "en" });
    changeLanguage.mockRejectedValue(new Error("i18n"));
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    await hydrateDevicePreferences();
    expect(useThemeStore.getState().themeName).toBe("dark");
    expect(useDevicePreferencesStore.getState().hydrated).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  test("ein Aufruf nach dem Hydrieren überschreibt keine Wahl aus der App", async () => {
    useDevicePreferencesStore.setState({ hydrated: true });
    stored({ "settings.theme": "dark", "settings.language": "en" });
    await hydrateDevicePreferences();
    expect(useThemeStore.getState().themeName).toBe("light");
    expect(changeLanguage).not.toHaveBeenCalled();
  });
});

describe("chooseTheme / chooseLanguage", () => {
  test("chooseTheme schaltet sofort um und merkt die Wahl", async () => {
    const setItem = spyOn(AsyncStorage, "setItem");
    await chooseTheme("dark");
    expect(useThemeStore.getState().themeName).toBe("dark");
    expect(setItem).toHaveBeenCalledWith("settings.theme", "dark");
  });

  test("chooseLanguage wechselt die Sprache und merkt die Wahl", async () => {
    const setItem = spyOn(AsyncStorage, "setItem");
    await chooseLanguage("en");
    expect(changeLanguage).toHaveBeenCalledWith("en");
    expect(setItem).toHaveBeenCalledWith("settings.language", "en");
  });

  test("scheitert das Speichern, gilt die Wahl trotzdem", async () => {
    spyOn(AsyncStorage, "setItem").mockImplementation(() => Promise.reject(new Error("quota")));
    spyOn(console, "warn").mockImplementation(() => {});
    await chooseTheme("dark");
    await chooseLanguage("en");
    expect(useThemeStore.getState().themeName).toBe("dark");
    expect(changeLanguage).toHaveBeenCalledWith("en");
  });
});
