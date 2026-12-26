import type { Theme } from "@/design-system/themes";

import type { EventChangeStep } from "./eventChange";
import type { EventWithRelations } from "./expand";
import type { EventChanges, RecurrenceChanges } from "./recurrence";
import type { CalendarOccurrence } from "./types";

import { expandEvents } from "./expand";
import { anchorChangesToDate } from "./recurrence";
import { ruleOf, sameRule } from "./rule";
import { projectSeriesRow } from "./seriesProjection";
import { floatingToInstant, instantToFloating } from "./timezone";

/** So weit prüft das Formular eine Serie auf Kollisionen; eine offene Serie hat kein Ende. */
export const SERIES_CHECK_MONTHS = 3;

/**
 * Das Ende des Prüffensters: `SERIES_CHECK_MONTHS` nach `start`, zur selben
 * Uhrzeit in der Zone des Termins. Gibt es den Tag im Zielmonat nicht, ist es
 * dessen letzter, wie bei `addMonths` aus date-fns; das selbst rechnet in der
 * Zone des Geräts.
 */
export function seriesCheckEnd(start: Date, timeZone: string): Date {
  const end = instantToFloating(start, timeZone);
  const day = end.getUTCDate();
  end.setUTCMonth(end.getUTCMonth() + SERIES_CHECK_MONTHS);
  if (end.getUTCDate() !== day) end.setUTCDate(0);
  return floatingToInstant(end, timeZone);
}

/**
 * Die Termine der Serie zwischen `from` und `to`, wie „Alle Termine“ sie
 * schriebe. Für die Kollisionswarnung: Der Umfang wird erst nach dem Tippen auf
 * „Speichern“ gewählt, die Warnung steht vorher da.
 *
 * Die Schritte entsprechen `applyEditScope` unter „Alle“ (Anker am Master,
 * außer die Serie beginnt oder endet mit dieser Änderung; neue Regel löscht die
 * Exceptions). `projectSeries` führt es selbst aus, ist aber asynchron und passt
 * nicht in ein `useMemo`; `seriesPreview.test.ts` hält beide beieinander.
 */
export function previewSeries(
  row: EventWithRelations,
  changes: EventChanges,
  recurrence: RecurrenceChanges | null,
  from: Date,
  to: Date,
  theme: Theme,
): CalendarOccurrence[] {
  const staysSeries = row.rrule_freq !== null && recurrence?.rrule_freq !== null;
  const steps: EventChangeStep[] = [
    {
      op: "update_master",
      changes: staysSeries
        ? anchorChangesToDate(new Date(row.start_at), changes, row.timezone)
        : changes,
      ...(recurrence && { recurrence }),
    },
  ];
  if (recurrence && !sameRule(ruleOf(row), ruleOf(recurrence))) {
    steps.push({ op: "delete_all_exceptions" });
  }
  const projected = projectSeriesRow(row, steps);
  return projected ? expandEvents([projected], from, to, theme) : [];
}
