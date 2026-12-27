import type { EventWithRelations } from "./expand";
import type { ApplyEditScopeArgs } from "./recurrence";

import { createRecordingEventOps } from "./eventChange";
import { applyEditScope } from "./recurrence";

/**
 * Wie viele einzeln geänderte oder abgesagte Termine von `master` dieses
 * Speichern löscht — die Zahl im Warnsatz.
 *
 * Wie `projectSeries` führt die Funktion `applyEditScope` gegen aufzeichnende
 * Schritte aus, statt dessen Regeln nachzubauen: Die Warnung kann so nichts
 * anderes sagen, als der Server gleich tut. Im Konflikt ist `master` die fremde
 * Fassung, denn deren Exceptions fallen weg.
 *
 * Unter „Diesen und alle folgenden“ zählt der bearbeitete Termin nie mit, obwohl
 * der Schritt auch seine Exception löscht: Er bekommt die eigene Fassung, und
 * was dabei weicht, zeigen die Vergleichszeilen.
 *
 * Importiert wie `projectSeries` nichts aus `mutations.ts` (Zyklus).
 */
export async function lostExceptions(
  master: EventWithRelations,
  args: Omit<ApplyEditScopeArgs, "ops" | "master">,
): Promise<number> {
  const { scope, eventId, occurrenceKey } = args;
  const { ops, steps } = createRecordingEventOps({ eventId, occurrenceKey });
  await applyEditScope({ ...args, ops, master });

  const all = steps.some((step) => step.op === "delete_all_exceptions");
  const fromHere = steps.some((step) => step.op === "delete_exceptions_from");
  const lost = (master.event_exceptions ?? []).filter(({ occurrence_date: day }) => {
    if (scope === "forward" && day === occurrenceKey) return false;
    return all || (fromHere && day >= occurrenceKey);
  });
  return lost.length;
}
