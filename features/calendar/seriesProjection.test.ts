import { describe, expect, test } from "bun:test";

import type { EventChangeStep } from "./eventChange";
import type { EventWithRelations } from "./expand";
import type { EventChanges, RecurrenceChanges } from "./recurrence";

import { projectSeriesRow } from "./seriesProjection";

/** Die Master-Zeile wie `row()` in `optimisticEvents.test.ts`, mit Ort und einer Exception. */
function master(partial: Partial<EventWithRelations> = {}): EventWithRelations {
  return {
    id: "e9",
    family_id: "f1",
    type_id: "t1",
    child_id: null,
    parent_id: null,
    title: "Elternabend",
    description: null,
    location: "Aula",
    start_at: "2026-10-01T17:00:00.000Z", // 19:00 Europe/Berlin
    end_at: "2026-10-01T18:30:00.000Z", // 20:30 Europe/Berlin
    all_day: false,
    timezone: "Europe/Berlin",
    rrule_freq: "weekly",
    rrule_interval: 1,
    rrule_byweekday: null,
    rrule_count: 2,
    rrule_until: null,
    created_by: null,
    created_at: "2026-09-01T00:00:00.000Z",
    updated_at: "2026-09-01T00:00:00.000Z",
    event_types: {
      id: "t1",
      family_id: null,
      slug: "school",
      label: { de: "Schule", en: "School" },
      color: "primary",
      icon: "school",
      created_at: "2026-09-01T00:00:00.000Z",
    },
    event_exceptions: [
      {
        id: "x1",
        event_id: "e9",
        occurrence_date: "2026-10-08",
        action: "modified",
        override: { title: "Elternabend Raum 2" },
        created_at: "2026-09-01T00:00:00.000Z",
        updated_at: "2026-09-01T00:00:00.000Z",
      },
    ],
    ...partial,
  };
}

/**
 * Ein `changes` mit nur einem Teil der Felder. Der Typ verlangt alle sechs, der
 * Server übernimmt aber nur die mitgeschickten Schlüssel — genau das prüft der
 * Test, der diesen Helfer benutzt.
 */
function partialChanges(fields: Partial<EventChanges>): EventChanges {
  return fields as EventChanges;
}

const untilRecurrence: RecurrenceChanges = {
  rrule_freq: "weekly",
  rrule_interval: 1,
  rrule_byweekday: [4],
  rrule_count: null,
  rrule_until: "2026-12-31T22:59:59.000Z",
};

describe("projectSeriesRow", () => {
  test("`update_master` übernimmt nur die mitgeschickten Felder", () => {
    const m = master();
    const out = projectSeriesRow(m, [
      { op: "update_master", changes: partialChanges({ title: "Neu" }) },
    ]);
    // Ort, Start, Regel, `updated_at` und `event_types` bleiben, wie sie sind.
    expect(out).toEqual({ ...m, title: "Neu" });
  });

  test("`update_master` übernimmt `all_day` in beide Richtungen", () => {
    for (const all_day of [true, false]) {
      const out = projectSeriesRow(master({ all_day: !all_day }), [
        { op: "update_master", changes: partialChanges({ all_day }) },
      ]);
      expect(out?.all_day).toBe(all_day);
    }
  });

  test("ein explizites `null` in `changes` schreibt `null`", () => {
    const out = projectSeriesRow(master(), [
      { op: "update_master", changes: partialChanges({ location: null }) },
    ]);
    expect(out?.location).toBeNull();
  });

  test("eine Regel mit `until` löscht das alte `rrule_count` (Review Focus 2)", () => {
    // Übernähme die Projektion nur die gesetzten Werte, blieben count und until
    // nebeneinander stehen — die Zeile, die `events_rrule_count_xor_until`
    // verbietet, und `expandEvents` rechnete mit dem alten count.
    const m = master({ rrule_count: 2 });
    const out = projectSeriesRow(m, [
      { op: "update_master", changes: partialChanges({}), recurrence: untilRecurrence },
    ]);
    expect(out).toEqual({
      ...m,
      rrule_byweekday: [4],
      rrule_count: null,
      rrule_until: "2026-12-31T22:59:59.000Z",
    });
  });

  test("`delete_all_exceptions` leert die Exceptions", () => {
    const out = projectSeriesRow(master(), [
      { op: "delete_all_exceptions" },
      {
        op: "update_master",
        changes: partialChanges({ title: "Neu" }),
        recurrence: untilRecurrence,
      },
    ]);
    expect(out?.event_exceptions).toEqual([]);
    expect(out?.title).toBe("Neu");
  });

  test("jeder andere Schritt ergibt `null`, auch neben `update_master`", () => {
    const others: EventChangeStep[] = [
      { op: "modify_occurrence", override: { title: "Neu" } },
      { op: "cancel_occurrence" },
      { op: "delete_master" },
      { op: "delete_exceptions_from" },
      { op: "set_rrule_until", until: "2026-12-31T22:59:59.000Z" },
      { op: "set_rrule_count", count: 3 },
      {
        op: "insert_split_event",
        changes: partialChanges({ title: "Neu" }),
        rrule_count: null,
      },
    ];
    for (const step of others) {
      expect(projectSeriesRow(master(), [step])).toBeNull();
      expect(
        projectSeriesRow(master(), [
          { op: "update_master", changes: partialChanges({ title: "Neu" }) },
          step,
        ]),
      ).toBeNull();
    }
  });

  test("der Master bleibt unverändert", () => {
    const m = master();
    const before = structuredClone(m);
    projectSeriesRow(m, [
      { op: "delete_all_exceptions" },
      {
        op: "update_master",
        changes: partialChanges({ title: "Neu", location: null }),
        recurrence: untilRecurrence,
      },
    ]);
    expect(m).toEqual(before);
  });
});
