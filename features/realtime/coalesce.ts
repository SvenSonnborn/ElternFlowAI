import type { QueryKey } from "@tanstack/react-query";

/**
 * Wie lange eingehende Änderungen gesammelt werden, bevor invalidiert wird.
 *
 * Der Gewinn ist nicht Kosmetik: Eine Scope-Löschung fasst mehrere Zeilen an
 * (Exception schreiben **und** Master-Zeile anfassen), jede davon erzeugt ein
 * eigenes Broadcast. Ohne Fenster wären das mehrere Refetches derselben
 * Range-Query. 300 ms liegen unter der Schwelle, ab der „sofort" nicht mehr
 * sofort wirkt.
 */
export const COALESCE_WINDOW_MS = 300;

/**
 * Dedupliziert Query-Keys eines Sammelfensters, Reihenfolge des ersten
 * Auftretens.
 *
 * `JSON.stringify` als Identität ist hier tragfähig, weil alle Kalender-Keys
 * aus Strings bestehen (`calendarKeys` in features/calendar/queries.ts). Käme je
 * ein Key mit Objekt-Segment dazu, müsste diese Funktion mitwachsen — deshalb
 * steht es hier und nicht nur im Test.
 */
export function mergeInvalidationKeys(keys: readonly QueryKey[]): QueryKey[] {
  const seen = new Set<string>();
  const out: QueryKey[] = [];
  for (const key of keys) {
    const id = JSON.stringify(key);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(key);
  }
  return out;
}

/**
 * Teilt die Schlüssel eines Sammelfensters in „jetzt invalidieren“ und
 * „zurückstellen, solange eine eigene Mutation darauf läuft“ (ADR-065).
 *
 * Zurückstellen statt verwerfen: Das `onSettled`-Nachladen der eigenen
 * Mutation reicht nicht immer. Sein `select` kann vor dem Commit einer fremden
 * Änderung gelaufen sein, deren Broadcast dann erst währenddessen ankommt —
 * verworfen bliebe sie bis zum nächsten Laden unsichtbar. Zurückgestellt
 * kostet sie höchstens ein zusätzliches Nachladen, und ein Nachladen mitten im
 * Schreibvorgang kann den optimistischen Cache-Patch nicht mehr überschreiben.
 *
 * Im Hook ist das Prädikat `qc.isMutating({ mutationKey: key }) > 0`. TanStack
 * vergleicht dort per Präfix in einer Richtung: Der Invalidierungsschlüssel ist
 * der Filter und muss Präfix des `mutationKey` der Mutation sein, nicht
 * umgekehrt. Deshalb tragen die Schreib-Hooks genau die Wurzel, die der Mapper
 * liefert, oder einen längeren Schlüssel darunter.
 *
 * Reihenfolge bleibt erhalten, dedupliziert wird nicht — das erledigt der
 * Aufrufer per {@link mergeInvalidationKeys}.
 */
export function splitByPendingMutations(
  keys: readonly QueryKey[],
  isMutating: (key: QueryKey) => boolean,
): { now: QueryKey[]; deferred: QueryKey[] } {
  const now: QueryKey[] = [];
  const deferred: QueryKey[] = [];
  for (const key of keys) {
    (isMutating(key) ? deferred : now).push(key);
  }
  return { now, deferred };
}
