import { describe, expect, test } from "bun:test";

import type { EventWithRelations } from "./expand";
import type { ApplyEditScopeArgs, EventChanges, RecurrenceChanges } from "./recurrence";

import { lostExceptions } from "./lostExceptions";

const STAMP = "2026-11-01T00:00:00.000Z";

/** Dienstags 18:00 Berlin ab 01.12.2026, an `days` einzeln geändert (der erste) oder abgesagt. */
function dienstags(days: string[]): EventWithRelations {
  return {
    id: "evt-1",
    family_id: "fam-1",
    type_id: "type-1",
    child_id: null,
    parent_id: null,
    title: "Klavier",
    description: null,
    location: null,
    start_at: "2026-12-01T17:00:00.000Z",
    end_at: "2026-12-01T18:00:00.000Z",
    all_day: false,
    timezone: "Europe/Berlin",
    rrule_freq: "weekly",
    rrule_interval: 1,
    rrule_byweekday: [2],
    rrule_count: null,
    rrule_until: null,
    created_by: null,
    created_at: STAMP,
    updated_at: STAMP,
    event_types: null,
    event_exceptions: days.map((day, i) => ({
      id: `x-${day}`,
      event_id: "evt-1",
      occurrence_date: day,
      action: i === 0 ? "modified" : "cancelled",
      override: i === 0 ? { title: "Einzeln" } : null,
      created_at: STAMP,
      updated_at: STAMP,
    })),
  };
}

const weekly: RecurrenceChanges = {
  rrule_freq: "weekly",
  rrule_interval: 1,
  rrule_byweekday: [2],
  rrule_count: null,
  rrule_until: null,
};
const daily: RecurrenceChanges = { ...weekly, rrule_freq: "daily", rrule_byweekday: null };

/** Das Formular mit neuem Titel, eine Stunde lang ab `day` 18:00 Berlin. */
function on(day: string): EventChanges {
  return {
    title: "Neu",
    start_at: `${day}T17:00:00.000Z`,
    end_at: `${day}T18:00:00.000Z`,
    location: null,
    description: null,
    all_day: false,
  };
}

interface Case {
  name: string;
  exceptions: string[];
  occurrenceKey: string;
  save: Pick<ApplyEditScopeArgs, "scope" | "recurrence" | "tailChanges">;
  /** Der Tag im Formular; ohne Angabe der der Occurrence. */
  movedTo?: string;
  /** Abweichende Regel der gespeicherten Serie. */
  rule?: Partial<EventWithRelations>;
  lost: number;
}

const cases: Case[] = [
  {
    name: "„Alle“ mit neuer Regel: alle, auch die des bearbeiteten Termins",
    exceptions: ["2026-12-08", "2026-12-15"],
    occurrenceKey: "2026-12-15",
    save: { scope: "all", recurrence: daily },
    lost: 2,
  },
  {
    name: "„Alle“ mit unveränderter Regel",
    exceptions: ["2026-12-08", "2026-12-15"],
    occurrenceKey: "2026-12-15",
    save: { scope: "all", recurrence: weekly },
    lost: 0,
  },
  {
    name: "„Nur diesen“",
    exceptions: ["2026-12-08", "2026-12-15"],
    occurrenceKey: "2026-12-15",
    save: { scope: "this" },
    lost: 0,
  },
  {
    name: "„Diesen und alle folgenden“: nur die dahinter, nicht die davor und nicht die eigene",
    exceptions: ["2026-12-08", "2026-12-15", "2026-12-22"],
    occurrenceKey: "2026-12-15",
    save: { scope: "forward" },
    lost: 1,
  },
  {
    name: "„Diesen und alle folgenden“ auf einem einzeln geänderten Termin: ebenso",
    exceptions: ["2026-12-08", "2026-12-15", "2026-12-22"],
    occurrenceKey: "2026-12-15",
    save: { scope: "forward", tailChanges: on("2026-12-15") },
    lost: 1,
  },
  {
    name: "„Diesen und alle folgenden“ am ersten Termin, der Tag bleibt",
    exceptions: ["2026-12-01", "2026-12-15"],
    occurrenceKey: "2026-12-01",
    save: { scope: "forward" },
    lost: 0,
  },
  {
    name: "„Diesen und alle folgenden“ am ersten Termin, neuer Wochentag: alle außer der eigenen",
    exceptions: ["2026-12-01", "2026-12-08", "2026-12-15"],
    occurrenceKey: "2026-12-01",
    save: { scope: "forward" },
    movedTo: "2026-12-02",
    lost: 2,
  },
  {
    name: "„Diesen und alle folgenden“ am ersten Termin einer Monatsserie, neuer Tag",
    exceptions: ["2027-01-01", "2027-02-01"],
    occurrenceKey: "2026-12-01",
    save: { scope: "forward" },
    movedTo: "2026-12-03",
    rule: { rrule_freq: "monthly", rrule_byweekday: null },
    lost: 2,
  },
];

describe("lostExceptions", () => {
  test.each(cases)("$name → $lost", async (row) => {
    const master = { ...dienstags(row.exceptions), ...row.rule };
    const lost = await lostExceptions(master, {
      ...row.save,
      eventId: "evt-1",
      occurrenceKey: row.occurrenceKey,
      isRecurring: true,
      changes: on(row.movedTo ?? row.occurrenceKey),
    });
    expect(lost).toBe(row.lost);
  });
});
