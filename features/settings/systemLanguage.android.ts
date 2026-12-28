import { requireNativeModule } from "expo";

interface AppLocaleModule {
  setLanguage(tag: string): Promise<void>;
}

/**
 * Sagt Android, in welcher Sprache die Systemdialoge dieser App stehen sollen.
 * Die Datumsauswahl nimmt Monat und Wochentage von dort und kennt auf Android
 * keine eigene Angabe dafür (ADR-092).
 *
 * Wirft nie: Fehlt das Modul (älterer Debug-Build) oder scheitert der Aufruf,
 * steht der Dialog in der Sprache des Geräts, und die App läuft weiter.
 */
export async function applySystemLanguage(language: string): Promise<void> {
  try {
    // Britisch wie die iOS-Auswahl in `DateTimePickerSheet`. Steht das Gerät schon
    // auf Englisch, lässt das Modul dessen Region stehen.
    const tag = language.startsWith("de") ? "de-DE" : "en-GB";
    await requireNativeModule<AppLocaleModule>("AppLocale").setLanguage(tag);
  } catch (e) {
    console.warn("[systemLanguage] failed to apply", e);
  }
}
