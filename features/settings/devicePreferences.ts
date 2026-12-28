/**
 * Design- und Sprachwahl dieses Geräts, gemerkt in AsyncStorage. Pro Gerät,
 * nicht pro Konto (Spec der Entscheidungsrunde, Nr. 8): Die Wahl gilt schon auf
 * der Login-Maske und übersteht ein Abmelden, weil nichts beim Abmelden den
 * Gerätespeicher leert.
 *
 * Muster wie `features/auth/pendingInvite.ts`: Der Store trägt `hydrated`, damit
 * der Start darauf warten kann — `gateLayout` zeigt bis dahin den Splash,
 * `useHydrateDevicePreferences` hält so lange den nativen Splash. Ohne das
 * Warten blitzte beim Kaltstart das helle Design oder die Gerätesprache auf,
 * bevor die gespeicherte Wahl greift.
 *
 * `chooseTheme` und `chooseLanguage` sind die einzigen Wege, eine Wahl zu
 * ändern, die einen Neustart übersteht. Wer `useThemeStore` oder
 * `i18n.changeLanguage` direkt setzt, ändert nur die laufende Sitzung.
 *
 * Dieselben Stellen melden die Wahl dem System, damit Datumsauswahl und
 * Rückfragen der App folgen und nicht dem Gerät (ADR-092).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import i18next from "i18next";
import { Appearance, Platform } from "react-native";
import { create } from "zustand";

import type { ThemeName } from "@/design-system/themes";
import type { SupportedLanguage } from "@/features/i18n";

import { useThemeStore } from "@/design-system/themeStore";

import { applySystemLanguage } from "./systemLanguage";

// Nur der Typ aus `@/features/i18n`: Ein Wert-Import initialisierte i18next
// beim Laden, und `bun test` hält i18next uninitialisiert (ADR-020, Wächter in
// `features/calendar/palette.test.ts`). Die Sprache wechselt deshalb über das
// i18next-Singleton, das `@/features/i18n` in der App initialisiert — als
// Methode am Singleton, nicht als benannter Export: Der ist beim Laden
// festgehalten, und ein Test könnte den Wechsel nicht beobachten.
const SUPPORTED_LANGUAGES: Record<SupportedLanguage, true> = { de: true, en: true };

const THEME_KEY = "settings.theme";
const LANGUAGE_KEY = "settings.language";

interface DevicePreferencesState {
  hydrated: boolean;
}

/**
 * `hydrated` fällt nie auf `false` zurück. `gateLayout` verlässt sich darauf:
 * Es ersetzt den Navigator nur vor dessen erstem Mount durch den Splash
 * (ADR-040).
 */
export const useDevicePreferencesStore = create<DevicePreferencesState>(() => ({
  hydrated: false,
}));

// Gespeicherte Werte kommen von außen (ältere App-Version, Handarbeit im
// Web-Speicher) und werden geprüft, bevor sie greifen.
function isThemeName(value: string | null): value is ThemeName {
  return value === "light" || value === "dark";
}

function isSupportedLanguage(value: string | null): value is SupportedLanguage {
  return value !== null && Object.hasOwn(SUPPORTED_LANGUAGES, value);
}

/** react-native-web kennt `setColorScheme` nicht. */
function applySystemTheme(name: ThemeName): void {
  if (Platform.OS !== "web") Appearance.setColorScheme(name);
}

/**
 * Liest die gemerkte Wahl einmal und wendet sie an. Fehlt sie, ist sie
 * unbekannt oder scheitert das Lesen, bleibt das Verhalten ohne gespeicherte
 * Wahl: helles Design, Sprache des Geräts. `hydrated` steht danach in jedem
 * Fall, auch wenn der Sprachwechsel scheitert, sonst bliebe der Start auf dem
 * Splash stehen; der Aufrufer wartet nicht auf das Ergebnis.
 *
 * Geprüft wird erst *nach* dem Lesen (wie `hydratePendingInvite`): Ein zweiter
 * Aufruf im StrictMode oder nach Fast Refresh überschreibt keine Wahl, die in
 * der laufenden App schon getroffen wurde.
 *
 * Auf einem Gerät, das weder Deutsch noch Englisch spricht, bleibt es ab
 * Android 13 beim Deutschen vom ersten Start, auch wenn das Gerät später auf
 * Englisch wechselt: Das System merkt sich die gemeldete Sprache (ADR-092).
 */
export async function hydrateDevicePreferences(): Promise<void> {
  let theme: string | null = null;
  let language: string | null = null;
  try {
    [theme, language] = await Promise.all([
      AsyncStorage.getItem(THEME_KEY),
      AsyncStorage.getItem(LANGUAGE_KEY),
    ]);
  } catch {
    theme = null;
    language = null;
  }
  if (useDevicePreferencesStore.getState().hydrated) return;
  if (isThemeName(theme)) useThemeStore.setState({ themeName: theme });
  applySystemTheme(useThemeStore.getState().themeName);
  try {
    // eslint-disable-next-line import/no-named-as-default-member -- siehe Kopf der Datei
    if (isSupportedLanguage(language)) await i18next.changeLanguage(language);
  } catch (e) {
    console.warn("[devicePreferences] failed to apply language", e);
  }
  void applySystemLanguage(i18next.language);
  useDevicePreferencesStore.setState({ hydrated: true });
}

/**
 * Schaltet das Design sofort um und merkt es. Scheitert das Speichern, gilt die
 * Wahl trotzdem bis zum nächsten Neustart.
 */
export async function chooseTheme(name: ThemeName): Promise<void> {
  useThemeStore.setState({ themeName: name });
  applySystemTheme(name);
  try {
    await AsyncStorage.setItem(THEME_KEY, name);
  } catch (e) {
    console.warn("[devicePreferences] failed to store theme", e);
  }
}

/**
 * Wechselt die Sprache und merkt sie. Scheitert das Speichern, gilt die Wahl
 * trotzdem bis zum nächsten Neustart, ab Android 13 meist darüber hinaus, weil
 * das System die gemeldete Sprache behält.
 */
export async function chooseLanguage(language: SupportedLanguage): Promise<void> {
  // eslint-disable-next-line import/no-named-as-default-member -- siehe Kopf der Datei
  await i18next.changeLanguage(language);
  void applySystemLanguage(language);
  try {
    await AsyncStorage.setItem(LANGUAGE_KEY, language);
  } catch (e) {
    console.warn("[devicePreferences] failed to store language", e);
  }
}
