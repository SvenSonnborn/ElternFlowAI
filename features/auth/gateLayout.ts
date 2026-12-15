import type { RoutePath } from "./decideRoute";
import type { SessionStatus } from "./session";

export interface GateLayoutInput {
  sessionStatus: SessionStatus;
  parentIsLoading: boolean;
  /** Ergebnis von `decideRoute`. */
  target: RoutePath | null;
  /** Hat der Gate seine Kinder (den Root-Navigator) schon einmal gerendert? */
  navigatorMounted: boolean;
  /** Sind Design- und Sprachwahl des Geräts gelesen (`useDevicePreferencesStore`)? */
  preferencesHydrated: boolean;
}

export type GateLayout =
  /** Kinder NICHT rendern, Splash an ihrer Stelle. */
  | { kind: "splash" }
  /** Kinder NICHT rendern, `<Redirect>` an ihrer Stelle. */
  | { kind: "redirect"; href: RoutePath }
  /** Kinder rendern; `redirect` daneben, `cover` als deckende Fläche darüber. */
  | { kind: "app"; redirect: RoutePath | null; cover: boolean };

/**
 * Entscheidet, was `AuthGate` rendert — Splash, Redirect oder die Kinder —
 * und hält dabei die eine Regel fest, die der Gate sonst nur im Kopf trägt:
 * **Der Root-Navigator überlebt einen Redirect nur, solange eine Sitzung
 * besteht.**
 *
 * Warum: Expo-Router verlangt einen gemounteten Root-Navigator; nur
 * verschachtelte Layouts dürfen ihn aufschieben. Ein `<Redirect>`, der einen
 * schon gemounteten Root-Navigator ersetzt, lässt `useSyncState.flushUpdates`
 * beim Login-Übergang in „Maximum update depth exceeded" laufen (ADR-040).
 * Deshalb steht mit Sitzung nach dem ersten Mount der Redirect *neben* den
 * Kindern, und Warten sowie ein anstehender Redirect zeigen den Splash als
 * Deckfläche *über* ihnen (`cover`) statt an ihrer Stelle.
 *
 * Vor dem ersten Mount bleibt das Ersetzen bewusst: Stünde der Stack von Anfang
 * an, mounteten ohne Sitzung die geschützten Screens und fragten anonym `events`,
 * `tasks` und `meal_plan_entries` ab. Ohne Sitzung gilt das auch *nach* dem
 * Mount — beim Abmelden bliebe sonst `(tabs)` unter `/login` gemountet: Das
 * Dashboard lädt nach `qc.clear()` ohne Sitzung nach und läuft in `42501`
 * (`anon` hat keine Tabellenrechte, ADR-053), und der Root-Stack wüchse mit
 * jedem Zyklus um ein `(tabs)`. Das Ersetzen setzt den Stack zurück; die Schleife tritt nur beim
 * Umleiten *in* die App auf.
 *
 * Vor allem anderen wartet der Gate, bis Design- und Sprachwahl des Geräts
 * gelesen sind: Sonst zeichnete die Login-Maske oder das Dashboard ein Bild im
 * hellen Design und in der Gerätesprache, bevor die gespeicherte Wahl greift
 * (Spec Nr. 8). Der Splash ersetzt hier die Kinder; das ist nur vor dem ersten
 * Mount erlaubt (ADR-040), deshalb prüft die Regel `navigatorMounted` mit. In
 * der App greift das nie, weil `hydrated` nicht auf `false` zurückfällt — die
 * Invariante hält trotzdem für jede Eingabe.
 *
 * „Warten" heißt `loading` oder (`authenticated` und Parent lädt) — dieselbe
 * Bedingung, bei der `decideRoute` früh `null` liefert, damit niemand während
 * des Wartens umgeleitet wird.
 *
 * Rein und ohne `react-native`-Import, damit die Regel unter `bun test` steht;
 * `AuthGate` ist nur noch der Renderer dazu.
 */
export function gateLayout(input: GateLayoutInput): GateLayout {
  if (!input.preferencesHydrated && !input.navigatorMounted) return { kind: "splash" };

  const waiting =
    input.sessionStatus === "loading" ||
    (input.sessionStatus === "authenticated" && input.parentIsLoading);

  if (input.sessionStatus === "unauthenticated" && input.target) {
    return { kind: "redirect", href: input.target };
  }

  if (input.navigatorMounted) {
    return { kind: "app", redirect: input.target, cover: waiting || input.target !== null };
  }

  if (waiting) return { kind: "splash" };
  if (input.target) return { kind: "redirect", href: input.target };
  return { kind: "app", redirect: null, cover: false };
}
