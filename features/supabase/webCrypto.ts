/**
 * Hermes hat kein WebCrypto. `auth-js` nähme für den PKCE-Schlüssel dann
 * `Math.random` und schickte ihn ungehasht (`plain`); mit `expo-crypto` kommt er
 * aus sicherem Zufall und geht als SHA-256 hinaus (ADR-076).
 *
 * Nur die zwei Funktionen, die `auth-js` dafür braucht. Geladen wird das vom
 * Root-Layout und nicht von `client.ts`, weil Bun `expo-crypto` nicht laden kann.
 */
import * as ExpoCrypto from "expo-crypto";

// Der Typ kennt nur Umgebungen mit WebCrypto.
const scope = globalThis as { crypto?: unknown };
scope.crypto ??= {
  getRandomValues: ExpoCrypto.getRandomValues,
  subtle: { digest: ExpoCrypto.digest },
};
