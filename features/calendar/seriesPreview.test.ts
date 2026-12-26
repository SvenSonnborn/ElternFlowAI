import { describe, expect, test } from "bun:test";

import { lightTheme } from "@/design-system/themes";

import type { EventWithRelations } from "./expand";
import type { EventChanges, RecurrenceChanges } from "./recurrence";

import { expandEvents } from "./expand";
import { previewSeries, seriesCheckEnd } from "./seriesPreview";
import { projectSeries } from "./seriesProjection";

/**
 * Donnerstags 16:00–17:00 in Berlin ab dem 01.10.2026. Der 08.10. ist abgesagt, der 15.10. einzeln
 * auf 18:00–19:00 gelegt; am 25.10. endet die Sommerzeit.
 */
function series(over: Partial<EventWithRelations> = {}): EventWithRelations {
  const exception = {
    event_id: "e1",
    created_at: "2026-09-01T00:00:00.000Z",
    updated_at: "2026-09-01T00:00:00.000Z",
  };
  return {
    id: "e1",
    family_id: "f1",
    type_id: "t1",
    child_id: null,
    parent_id: null,
    title: "Klavier",
    description: null,
    location: null,
    start_at: "2026-10-01T14:00:00.000Z",
    end_at: "2026-10-01T15:00:00.000Z",
    all_day: false,
    timezone: "Europe/Berlin",
    rrule_freq: "weekly",
    rrule_interval: 1,
    rrule_byweekday: [4],
    rrule_count: null,
    rrule_until: null,
    created_by: null,
    created_at: "2026-09-01T00:00:00.000Z",
    updated_at: "2026-09-01T00:00:00.000Z",
    event_types: null,
    event_exceptions: [
      {
        ...exception,
        id: "x1",
        occurrence_date: "2026-10-08",
        action: "cancelled",
        override: null,
      },
      {
        ...exception,
        id: "x2",
        occurrence_date: "2026-10-15",
        action: "modified",
        override: {
          start_at: "2026-10-15T16:00:00.000Z",
          end_at: "2026-10-15T17:00:00.000Z",
          all_day: false,
        },
      },
    ],
    ...over,
  };
}

function changes(over: Partial<EventChanges> = {}): EventChanges {
  return {
    title: "Klavier",
    start_at: "2026-10-01T14:00:00.000Z",
    end_at: "2026-10-01T15:00:00.000Z",
    location: null,
    description: null,
    all_day: false,
    ...over,
  };
}

const daily: RecurrenceChanges = {
  rrule_freq: "daily",
  rrule_interval: 1,
  rrule_byweekday: null,
  rrule_count: null,
  rrule_until: null,
};

const FROM = new Date("2026-10-01T14:00:00.000Z");
const TO = new Date("2026-10-30T23:00:00.000Z");

const starts = (
  row: EventWithRelations,
  edit: EventChanges,
  recurrence: RecurrenceChanges | null = null,
) => previewSeries(row, edit, recurrence, FROM, TO, lightTheme).map((o) => o.startAt.toISOString());

describe("previewSeries", () => {
  test("neue Uhrzeit gilt für alle, Abgesagtes fehlt, einzeln Verschobenes behält seine Zeit", () => {
    // Bearbeitet am 22.10.: Die Serie bleibt trotzdem am 01.10. verankert.
    const edit = changes({
      start_at: "2026-10-22T15:00:00.000Z", // 17:00 Berlin
      end_at: "2026-10-22T16:00:00.000Z",
    });
    expect(starts(series(), edit)).toEqual([
      "2026-10-01T15:00:00.000Z",
      "2026-10-15T16:00:00.000Z",
      "2026-10-22T15:00:00.000Z",
      "2026-10-29T16:00:00.000Z", // 17:00 Berlin, jetzt Winterzeit
    ]);
  });

  test("ganztägig geht mit den Zeiten in die Serie, nicht in den einzeln geänderten Termin", () => {
    const edit = changes({
      start_at: "2026-09-30T22:00:00.000Z",
      end_at: "2026-10-01T21:59:00.000Z",
      all_day: true,
    });
    const out = previewSeries(series(), edit, null, FROM, TO, lightTheme);
    expect(out.map((o) => o.allDay)).toEqual([true, false, true, true]);
  });

  test("Serie mit Anzahl 3: höchstens drei Termine", () => {
    expect(starts(series({ rrule_count: 3, event_exceptions: [] }), changes())).toHaveLength(3);
  });

  test("neue Regel: die Ausnahmen fallen weg", () => {
    const out = starts(series(), changes(), { ...daily, rrule_count: 15 });
    expect(out).toHaveLength(15);
    expect(out).toContain("2026-10-08T14:00:00.000Z");
    expect(out).toContain("2026-10-15T14:00:00.000Z");
  });

  // Die Vorschau setzt die Schritte selbst zusammen, weil `applyEditScope` asynchron ist. Gleich
  // bleiben müssen sie trotzdem: Hier rechnet der echte Schreibweg mit.
  const later = changes({
    start_at: "2026-10-22T15:00:00.000Z",
    end_at: "2026-10-22T16:00:00.000Z",
  });
  const single = series({ rrule_freq: null, rrule_byweekday: null, event_exceptions: [] });
  const sameRule = { ...daily, rrule_freq: "weekly" as const, rrule_byweekday: [4] };
  test.each([
    ["neue Uhrzeit", series(), later, null],
    ["neue Regel", series(), later, daily],
    ["unverändert mitgeschickte Regel", series(), later, sameRule],
    ["Einzeltermin wird Serie, mit neuem Datum", single, later, daily],
    ["Serie wird Einzeltermin", series(), later, { ...daily, rrule_freq: null }],
  ])("gleicht dem Schreibweg „Alle Termine“: %s", async (_name, row, edit, recurrence) => {
    const saved = await projectSeries(row, {
      scope: "all",
      eventId: row.id,
      occurrenceKey: "2026-10-22",
      isRecurring: row.rrule_freq !== null,
      changes: edit,
      recurrence,
    });
    const expected = expandEvents([saved!], FROM, TO, lightTheme);
    expect(expected.length).toBeGreaterThan(0);
    expect(previewSeries(row, edit, recurrence, FROM, TO, lightTheme)).toEqual(expected);
  });
});

describe("seriesCheckEnd", () => {
  test("drei Monate später, zur selben Uhrzeit in der Zone des Termins", () => {
    // 01.02., 01:00 in Auckland; in Berlin und in UTC ist das noch der 31.01.
    const start = new Date("2026-01-31T12:00:00.000Z");
    // 01.05., 01:00 in Auckland, jetzt Normalzeit.
    expect(seriesCheckEnd(start, "Pacific/Auckland").toISOString()).toBe(
      "2026-04-30T13:00:00.000Z",
    );
  });

  test("gibt es den Tag im Zielmonat nicht, endet sie an dessen letztem", () => {
    const start = new Date("2026-11-30T09:00:00.000Z");
    expect(seriesCheckEnd(start, "Europe/Berlin").toISOString()).toBe("2027-02-28T09:00:00.000Z");
  });
});
