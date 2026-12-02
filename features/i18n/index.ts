import { getLocales, type Locale } from "expo-localization";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import de from "./locales/de.json";
import en from "./locales/en.json";

export const resources = {
  de: { translation: de },
  en: { translation: en },
} as const;

export type SupportedLanguage = keyof typeof resources;
export const defaultLanguage: SupportedLanguage = "de";

const detectDeviceLanguage = (): SupportedLanguage => {
  // Als Liste gelesen, nicht als Tupel: Android überspringt Locales, deren
  // Auslesen wirft — die Liste kann trotz der Signatur leer sein.
  const locales: Locale[] = getLocales();
  const locale = locales[0]?.languageCode?.toLowerCase();
  return locale === "en" ? "en" : defaultLanguage;
};

/* eslint-disable import/no-named-as-default-member */
if (!i18n.isInitialized) {
  i18n.use(initReactI18next);
  void i18n.init({
    resources,
    lng: detectDeviceLanguage(),
    fallbackLng: defaultLanguage,
    interpolation: { escapeValue: false },
    compatibilityJSON: "v4",
  });
}
/* eslint-enable import/no-named-as-default-member */

export default i18n;
