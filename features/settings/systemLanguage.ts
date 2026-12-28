/**
 * iOS und Web: nichts zu tun. Auf iOS gibt `DateTimePickerSheet` der
 * Datumsauswahl die Sprache mit, Dialoge des Browsers lassen sich nicht
 * umstellen. Die Android-Fassung steht in `systemLanguage.android.ts`; getrennt
 * auch, weil sich `expo` unter `bun test` nicht laden lässt.
 */
export async function applySystemLanguage(_language: string): Promise<void> {}
