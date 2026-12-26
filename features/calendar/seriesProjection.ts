import type { EventChangeStep } from "./eventChange";
import type { EventWithRelations } from "./expand";
import type { ApplyEditScopeArgs } from "./recurrence";

import { createRecordingEventOps } from "./eventChange";
import { applyEditScope } from "./recurrence";

/**
 * Die Master-Zeile einer Serie, wie der Server sie nach dem Speichern hält —
 * vorausgerechnet für die sofortige Anzeige (Spec 2026-11-30, §1).
 *
 * Die Vorausrechnung baut `applyEditScope` nicht nach, sondern **führt es aus**:
 * gegen denselben aufzeichnenden `createRecordingEventOps`, mit dem
 * `updateEvent` die Schritte für `apply_event_change` sammelt. Anker
 * (`anchoredChanges`), Regelvergleich (`ruleDiffers`) und das Löschen der
 * Exceptions kommen damit aus derselben Rechnung wie das Schreiben, und die
 * Anzeige kann nicht zeigen, was der Server so nicht bekommt. ADR-027
 * (Decision 1) hatte einen Patch auf Master-Ebene verworfen, weil er
 * `applyEditScope` im Client hätte nachbauen müssen; hier wird nichts
 * nachgebaut.
 *
 * Angewendet werden nur die zwei Schritte, die eine einzelne Zeile ändern.
 * Alles andere — vor allem die Aufspaltung bei `forward` — ergibt `null`, und
 * der Aufrufer bleibt beim bisherigen Weg.
 */

// Die Spalten, die der Schritt `update_master` in `apply_event_change` liest
// (`supabase/migrations/20261226120000_event_change_all_day.sql`).
const CHANGE_KEYS = ["title", "description", "location", "start_at", "end_at", "all_day"] as const;
const RECURRENCE_KEYS = [
  "rrule_freq",
  "rrule_interval",
  "rrule_byweekday",
  "rrule_count",
  "rrule_until",
] as const;

/** Die vorhandenen Schlüssel aus `keys`, auch die mit Wert `null`. */
function presentKeys<T extends object, K extends keyof T>(
  source: T,
  keys: readonly K[],
): Partial<Pick<T, K>> {
  const out: Partial<Pick<T, K>> = {};
  for (const key of keys) {
    if (key in source) out[key] = source[key];
  }
  return out;
}

/**
 * Wendet aufgezeichnete Schritte auf eine Kopie von `master` an, oder `null`.
 *
 * `update_master` übernimmt **nur die vorhandenen Schlüssel** aus `changes` und
 * `recurrence`, ein explizites `null` eingeschlossen — wie der gleichnamige
 * Schritt in `apply_event_change`. Darum löscht eine Regel mit `rrule_until`
 * ein altes `rrule_count`: `RecurrenceChanges` schickt alle fünf Spalten mit.
 * `delete_all_exceptions` leert `event_exceptions`. `updated_at`,
 * `event_types` und alle übrigen Spalten bleiben stehen.
 *
 * Jeder andere Schritt ergibt `null`: Nach dem heutigen `applyEditScope`
 * entsteht er unter „Alle“ und bei einer Regeländerung nicht, und eine Zeile,
 * die ihn nur halb abbildete, zeigte etwas, das der Server nicht schreibt.
 */
export function projectSeriesRow(
  master: EventWithRelations,
  steps: readonly EventChangeStep[],
): EventWithRelations | null {
  let row: EventWithRelations = { ...master };
  for (const step of steps) {
    switch (step.op) {
      case "update_master":
        row = {
          ...row,
          ...presentKeys(step.changes, CHANGE_KEYS),
          ...(step.recurrence ? presentKeys(step.recurrence, RECURRENCE_KEYS) : {}),
        };
        break;
      case "delete_all_exceptions":
        row = { ...row, event_exceptions: [] };
        break;
      default:
        return null;
    }
  }
  return row;
}

/**
 * Die Serie nach dem Speichern: `applyEditScope` mit genau den Argumenten, die
 * `updateEvent` übergibt, aufgezeichnet statt geschrieben, und das Ergebnis
 * über `projectSeriesRow`. `master` ist die Zeile aus dem Cache.
 *
 * Importiert bewusst nichts aus `mutations.ts`: `useUpdateEvent` ruft diese
 * Funktion, der Import zurück ergäbe einen Zyklus.
 */
export async function projectSeries(
  master: EventWithRelations,
  args: Omit<ApplyEditScopeArgs, "ops" | "master">,
): Promise<EventWithRelations | null> {
  const { ops, steps } = createRecordingEventOps({
    eventId: args.eventId,
    occurrenceKey: args.occurrenceKey,
  });
  await applyEditScope({ ...args, ops, master });
  return projectSeriesRow(master, steps);
}
