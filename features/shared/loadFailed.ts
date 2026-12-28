/**
 * Ob eine Query nie Daten hatte und mindestens ein Versuch gescheitert ist.
 *
 * Bewusst über `errorUpdateCount` statt `error`: React Query setzt den Fehler
 * zurück, sobald eine Query ohne Daten neu lädt, und die Fehlerkarte verschwände
 * während des erneuten Versuchs. Der Zähler bleibt stehen. Ein gescheitertes
 * Nachladen zählt nicht, der letzte Stand bleibt (ADR-083).
 */
export function loadFailed(query: { data: unknown; errorUpdateCount: number }): boolean {
  return query.data === undefined && query.errorUpdateCount > 0;
}
