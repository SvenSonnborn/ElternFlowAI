import { describe, expect, mock, test } from "bun:test";

import type { Database } from "@/features/supabase/database.types";

import { lightTheme } from "@/design-system/themes";

import { createRecordingEventOps } from "./eventChange";
import { expandEvents } from "./expand";
import {
  applyDeleteScope,
  applyEditScope,
  type ApplyEditScopeArgs,
  type EventChanges,
  type EventOps,
  type RecurrenceChanges,
} from "./recurrence";
import { allOccurrences, occurrencesBetween } from "./rrule";
import { projectSeriesRow } from "./seriesProjection";
import { instantToFloating, zonedDateKey } from "./timezone";

type EventRow = Database["public"]["Tables"]["events"]["Row"];
type Master = ApplyEditScopeArgs["master"];

function makeOps(): EventOps {
  return {
    cancelOccurrence: mock(() => Promise.resolve()),
    modifyOccurrence: mock(() => Promise.resolve()),
    deleteMaster: mock(() => Promise.resolve()),
    updateMaster: mock(() => Promise.resolve()),
    setRruleUntil: mock(() => Promise.resolve()),
    setRruleCount: mock(() => Promise.resolve()),
    deleteExceptionsFromDate: mock(() => Promise.resolve()),
    deleteAllExceptions: mock(() => Promise.resolve()),
    insertSplitEvent: mock(() => Promise.resolve()),
  };
}

/** Ops that record the order calls were made in, for the split-durability tests. */
function makeRecordingOps(): { ops: EventOps; calls: string[] } {
  const calls: string[] = [];
  const base = makeOps();
  const ops = {} as Record<string, unknown>;
  for (const key of Object.keys(base) as (keyof EventOps)[]) {
    ops[key] = (...args: unknown[]) => {
      calls.push(key);
      return (base[key] as (...a: unknown[]) => Promise<void>)(...args);
    };
  }
  return { ops: ops as unknown as EventOps, calls };
}

// 2026-05-04 is a Monday. A weekly/byweekday=[Mo] series from here runs
// 05-04, 05-11, 05-18, 05-25, 06-01, 06-08, 06-15, 06-22, 06-29, 07-06.
const MASTER_START = new Date("2026-05-04T16:30:00.000Z");
const MASTER_UPDATED_AT = "2026-05-01T00:00:00.000Z";

function makeMaster(overrides: Partial<Master> = {}): Master {
  return {
    id: "evt-1",
    family_id: "fam-1",
    type_id: "type-1",
    child_id: null,
    parent_id: null,
    title: "Original",
    description: null,
    location: null,
    start_at: MASTER_START.toISOString(),
    end_at: new Date(MASTER_START.getTime() + 3600_000).toISOString(),
    all_day: false,
    timezone: "Europe/Berlin",
    rrule_freq: "weekly",
    rrule_interval: 1,
    rrule_byweekday: [1],
    rrule_until: null,
    rrule_count: null,
    created_by: null,
    created_at: "2026-04-20T00:00:00.000Z",
    updated_at: MASTER_UPDATED_AT,
    event_exceptions: [],
    ...overrides,
  };
}

describe("applyDeleteScope", () => {
  test("scope=this on recurring → cancelOccurrence", async () => {
    const ops = makeOps();
    await applyDeleteScope({
      ops,
      scope: "this",
      eventId: "evt-1",
      occurrenceKey: "2026-05-11",
      isRecurring: true,
      master: makeMaster(),
    });
    expect(ops.cancelOccurrence).toHaveBeenCalledWith("evt-1", "2026-05-11");
    expect(ops.deleteMaster).not.toHaveBeenCalled();
  });

  test("scope=this on single event → deleteMaster", async () => {
    const ops = makeOps();
    await applyDeleteScope({
      ops,
      scope: "this",
      eventId: "evt-1",
      occurrenceKey: "2026-05-04",
      isRecurring: false,
      master: makeMaster({ rrule_freq: null, rrule_byweekday: null }),
    });
    expect(ops.deleteMaster).toHaveBeenCalledWith("evt-1");
    expect(ops.cancelOccurrence).not.toHaveBeenCalled();
  });

  test("scope=forward → setRruleUntil(day-before) + deleteExceptionsFromDate", async () => {
    const ops = makeOps();
    await applyDeleteScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: true,
      master: makeMaster(),
    });
    expect(ops.setRruleUntil).toHaveBeenCalledWith("evt-1", "2026-06-14T21:59:59.999Z");
    expect(ops.deleteExceptionsFromDate).toHaveBeenCalledWith("evt-1", "2026-06-15");
    expect(ops.deleteMaster).not.toHaveBeenCalled();
    expect(ops.setRruleCount).not.toHaveBeenCalled();
  });

  test("scope=forward with cutoff < dtstart → behaves like all (deleteMaster)", async () => {
    const ops = makeOps();
    await applyDeleteScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-05-01",
      isRecurring: true,
      master: makeMaster(),
    });
    expect(ops.deleteMaster).toHaveBeenCalledWith("evt-1");
    expect(ops.setRruleUntil).not.toHaveBeenCalled();
  });

  test("scope=all → deleteMaster", async () => {
    const ops = makeOps();
    await applyDeleteScope({
      ops,
      scope: "all",
      eventId: "evt-1",
      occurrenceKey: "2026-05-11",
      isRecurring: true,
      master: makeMaster(),
    });
    expect(ops.deleteMaster).toHaveBeenCalledWith("evt-1");
  });

  test("scope=forward on non-recurring event → deleteMaster (no rrule ops)", async () => {
    const ops = makeOps();
    await applyDeleteScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-05-11",
      isRecurring: false,
      master: makeMaster({ rrule_freq: null, rrule_byweekday: null }),
    });
    expect(ops.deleteMaster).toHaveBeenCalledWith("evt-1");
    expect(ops.setRruleUntil).not.toHaveBeenCalled();
    expect(ops.deleteExceptionsFromDate).not.toHaveBeenCalled();
  });

  // ── count-bounded series ──────────────────────────────────────────────────
  // `rrule_until` and `rrule_count` are mutually exclusive in the DB
  // (constraint events_rrule_count_xor_until), so a count-series must be
  // truncated by shrinking its count — never by writing an until.

  test("scope=forward on count-series → setRruleCount(consumed), never setRruleUntil", async () => {
    const ops = makeOps();
    await applyDeleteScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: true,
      master: makeMaster({ rrule_count: 10 }),
    });
    // 6 occurrences (05-04 … 06-08) survive before the cutoff.
    expect(ops.setRruleCount).toHaveBeenCalledWith("evt-1", 6);
    expect(ops.setRruleUntil).not.toHaveBeenCalled();
    expect(ops.deleteExceptionsFromDate).toHaveBeenCalledWith("evt-1", "2026-06-15");
    expect(ops.deleteMaster).not.toHaveBeenCalled();
  });

  test("scope=forward on count-series from the first occurrence → deleteMaster", async () => {
    const ops = makeOps();
    await applyDeleteScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-05-04",
      isRecurring: true,
      master: makeMaster({ rrule_count: 10 }),
    });
    // Nothing is consumed before the cutoff → the whole series goes.
    expect(ops.deleteMaster).toHaveBeenCalledWith("evt-1");
    expect(ops.setRruleCount).not.toHaveBeenCalled();
    expect(ops.setRruleUntil).not.toHaveBeenCalled();
  });
});

const CHANGES: EventChanges = {
  title: "Neuer Titel",
  start_at: "2026-06-15T15:00:00.000Z",
  end_at: "2026-06-15T16:00:00.000Z",
  location: "Sportplatz Nord",
  description: null,
  all_day: false,
};

/**
 * `CHANGES`, verankert am Datum von `MASTER_START` — was `applyEditScope` seit
 * ADR-032 bei Scope „alle" auf einer Serie schreibt.
 *
 * Die UTC-Werte sind offsetunabhängig: Anker und Eingabe liegen beide in der
 * Sommerzeit, die Umrechnung „Datum des Masters + Tageszeit der Eingabe" kürzt
 * den Offset dann heraus. Deshalb stimmt die Erwartung unter `Europe/Berlin`
 * (lokal) wie unter `UTC` (CI).
 */
const CHANGES_ANCHORED: EventChanges = {
  ...CHANGES,
  start_at: "2026-05-04T15:00:00.000Z",
  end_at: "2026-05-04T16:00:00.000Z",
};

describe("applyEditScope", () => {
  test("scope=this on recurring → modifyOccurrence with full override", async () => {
    const ops = makeOps();
    await applyEditScope({
      ops,
      scope: "this",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: true,
      master: makeMaster(),
      changes: CHANGES,
    });
    expect(ops.modifyOccurrence).toHaveBeenCalledWith("evt-1", "2026-06-15", CHANGES);
    expect(ops.updateMaster).not.toHaveBeenCalled();
  });

  test("scope=this on single → updateMaster", async () => {
    const ops = makeOps();
    await applyEditScope({
      ops,
      scope: "this",
      eventId: "evt-1",
      occurrenceKey: "2026-05-04",
      isRecurring: false,
      master: makeMaster({ rrule_freq: null, rrule_byweekday: null }),
      changes: CHANGES,
    });
    expect(ops.updateMaster).toHaveBeenCalledWith("evt-1", CHANGES);
  });

  test("scope=all → updateMaster", async () => {
    const ops = makeOps();
    await applyEditScope({
      ops,
      scope: "all",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: true,
      master: makeMaster(),
      changes: CHANGES,
    });
    expect(ops.updateMaster).toHaveBeenCalledWith("evt-1", CHANGES_ANCHORED);
    expect(ops.insertSplitEvent).not.toHaveBeenCalled();
  });

  test("scope=forward → setRruleUntil + insertSplitEvent + deleteExceptionsFromDate", async () => {
    const ops = makeOps();
    const master = makeMaster();
    await applyEditScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: true,
      master,
      changes: CHANGES,
    });
    expect(ops.setRruleUntil).toHaveBeenCalledWith("evt-1", "2026-06-14T21:59:59.999Z");
    // Unbounded series → the tail stays unbounded.
    expect(ops.insertSplitEvent).toHaveBeenCalledWith(master, CHANGES, null, undefined);
    expect(ops.deleteExceptionsFromDate).toHaveBeenCalledWith("evt-1", "2026-06-15");
    expect(ops.updateMaster).not.toHaveBeenCalled();
  });

  test("scope=forward with cutoff < dtstart → updateMaster (no split)", async () => {
    const ops = makeOps();
    await applyEditScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-05-01",
      isRecurring: true,
      master: makeMaster(),
      changes: CHANGES,
    });
    // Bleibt literal: „ab diesem Termin" verankert die Serie absichtlich neu —
    // hier liegt der Schnitt am oder vor dem Serienanfang, die „Schwanzhälfte"
    // ist die ganze Serie. Siehe `anchoredChanges` in `recurrence.ts`.
    expect(ops.updateMaster).toHaveBeenCalledWith("evt-1", CHANGES);
    expect(ops.insertSplitEvent).not.toHaveBeenCalled();
  });

  test("scope=forward on non-recurring event → updateMaster (no split)", async () => {
    const ops = makeOps();
    await applyEditScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: false,
      master: makeMaster({ rrule_freq: null, rrule_byweekday: null }),
      changes: CHANGES,
    });
    // Bleibt literal: Hier gibt es weder Serie noch Serienanfang — der Grund
    // ist schlicht `isRecurring === false`, nicht der Anker aus `anchoredChanges`.
    expect(ops.updateMaster).toHaveBeenCalledWith("evt-1", CHANGES);
    expect(ops.insertSplitEvent).not.toHaveBeenCalled();
    expect(ops.setRruleUntil).not.toHaveBeenCalled();
  });

  // ── count-bounded series ──────────────────────────────────────────────────

  test("scope=forward on count-series → count split across head and tail", async () => {
    const ops = makeOps();
    const master = makeMaster({ rrule_count: 10 });
    await applyEditScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: true,
      master,
      changes: CHANGES,
    });
    // Head keeps the 6 consumed occurrences, tail carries the remaining 4.
    expect(ops.setRruleCount).toHaveBeenCalledWith("evt-1", 6);
    expect(ops.setRruleUntil).not.toHaveBeenCalled();
    expect(ops.insertSplitEvent).toHaveBeenCalledWith(master, CHANGES, 4, undefined);
    expect(ops.deleteExceptionsFromDate).toHaveBeenCalledWith("evt-1", "2026-06-15");
    expect(ops.updateMaster).not.toHaveBeenCalled();
  });

  test("scope=forward on count-series from the first occurrence → updateMaster (no split)", async () => {
    const ops = makeOps();
    await applyEditScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-05-04",
      isRecurring: true,
      master: makeMaster({ rrule_count: 10 }),
      changes: CHANGES,
    });
    // Bleibt literal: „ab diesem Termin" verankert die Serie absichtlich neu —
    // hier liegt der Schnitt am oder vor dem Serienanfang, die „Schwanzhälfte"
    // ist die ganze Serie. Siehe `anchoredChanges` in `recurrence.ts`.
    expect(ops.updateMaster).toHaveBeenCalledWith("evt-1", CHANGES);
    expect(ops.insertSplitEvent).not.toHaveBeenCalled();
    expect(ops.setRruleCount).not.toHaveBeenCalled();
  });

  test("scope=forward on a daily count-series splits on the exact occurrence count", async () => {
    const ops = makeOps();
    const master = makeMaster({
      rrule_freq: "daily",
      rrule_byweekday: null,
      rrule_count: 5,
    });
    await applyEditScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-05-07",
      isRecurring: true,
      master,
      changes: CHANGES,
    });
    // 05-04, 05-05, 05-06 consumed → 05-07 and 05-08 remain.
    expect(ops.setRruleCount).toHaveBeenCalledWith("evt-1", 3);
    expect(ops.insertSplitEvent).toHaveBeenCalledWith(master, CHANGES, 2, undefined);
  });

  // Die Reihenfolge des Splits — erst der Schwanz, dann der Kopf — stammt aus
  // der Zeit getrennter Aufrufe. Seit Block 7 laufen die Schritte in einer
  // Transaktion (`apply_event_change`); die Tests halten die Folge trotzdem
  // fest, weil sie die Schrittfolge ist, die der Server bekommt.

  test("scope=forward creates the split event before shortening the count", async () => {
    const { ops, calls } = makeRecordingOps();
    await applyEditScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: true,
      master: makeMaster({ rrule_count: 10 }),
      changes: CHANGES,
    });
    expect(calls).toEqual(["insertSplitEvent", "setRruleCount", "deleteExceptionsFromDate"]);
  });

  test("scope=forward creates the split event before setting until", async () => {
    const { ops, calls } = makeRecordingOps();
    await applyEditScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: true,
      master: makeMaster(),
      changes: CHANGES,
    });
    expect(calls).toEqual(["insertSplitEvent", "setRruleUntil", "deleteExceptionsFromDate"]);
  });

  // ── series rule edits ─────────────────────────────────────────────────────
  // A rule change redefines the whole series, so it goes to the master no
  // matter which scope the caller passes, and takes the now-orphaned
  // per-occurrence exceptions with it.

  const NEW_RULE: RecurrenceChanges = {
    rrule_freq: "daily",
    rrule_interval: 1,
    rrule_byweekday: null,
    rrule_count: null,
    rrule_until: null,
  };

  test("exceptions are cleared before the rule moves, not after", async () => {
    // Seit Block 7 in einer Transaktion; die Folge bleibt die, die der Server
    // als Schritte bekommt.
    const { ops, calls } = makeRecordingOps();
    await applyEditScope({
      ops,
      scope: "all",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: true,
      master: makeMaster(),
      changes: CHANGES,
      recurrence: NEW_RULE,
    });
    expect(calls).toEqual(["deleteAllExceptions", "updateMaster"]);
  });

  test("recurrence change → updateMaster carries the rule and exceptions are cleared", async () => {
    const ops = makeOps();
    await applyEditScope({
      ops,
      scope: "all",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: true,
      master: makeMaster(),
      changes: CHANGES,
      recurrence: NEW_RULE,
    });
    expect(ops.updateMaster).toHaveBeenCalledWith("evt-1", CHANGES_ANCHORED, NEW_RULE);
    expect(ops.deleteAllExceptions).toHaveBeenCalledWith("evt-1");
    expect(ops.insertSplitEvent).not.toHaveBeenCalled();
  });

  test("recurrence change wins over scope=forward — no split is attempted", async () => {
    const ops = makeOps();
    await applyEditScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: true,
      master: makeMaster(),
      changes: CHANGES,
      recurrence: NEW_RULE,
    });
    expect(ops.updateMaster).toHaveBeenCalledWith("evt-1", CHANGES_ANCHORED, NEW_RULE);
    expect(ops.insertSplitEvent).not.toHaveBeenCalled();
    expect(ops.setRruleUntil).not.toHaveBeenCalled();
  });

  test("recurrence identical to the master → exceptions survive", async () => {
    const ops = makeOps();
    const unchanged: RecurrenceChanges = {
      rrule_freq: "weekly",
      rrule_interval: 1,
      rrule_byweekday: [1],
      rrule_count: null,
      rrule_until: null,
    };
    await applyEditScope({
      ops,
      scope: "all",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: true,
      master: makeMaster(),
      changes: CHANGES,
      recurrence: unchanged,
    });
    expect(ops.updateMaster).toHaveBeenCalledWith("evt-1", CHANGES_ANCHORED, unchanged);
    expect(ops.deleteAllExceptions).not.toHaveBeenCalled();
  });

  test("dasselbe Serienende in anderer Schreibweise ist keine Regeländerung", async () => {
    // Konstruiert: Heute bringt kein Pfad beide Schreibweisen hierher — das
    // Formular reicht `until` als Server-String durch (ADR-038). Der Test hält
    // fest, dass `ruleDiffers` davon nicht mehr abhängt: PostgREST liefert
    // `…+00:00`, `toISOString()` schreibt `…Z`, gemeint ist derselbe Zeitpunkt.
    const ops = makeOps();
    const sameEnd: RecurrenceChanges = {
      rrule_freq: "weekly",
      rrule_interval: 1,
      rrule_byweekday: [1],
      rrule_count: null,
      rrule_until: "2026-09-27T21:59:59.999Z",
    };
    await applyEditScope({
      ops,
      scope: "all",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: true,
      master: makeMaster({ rrule_until: "2026-09-27T21:59:59.999+00:00" }),
      changes: CHANGES,
      recurrence: sameEnd,
    });
    expect(ops.deleteAllExceptions).not.toHaveBeenCalled();
  });

  test("ein anderes Serienende bleibt eine Regeländerung", async () => {
    // Gegenprobe: Der Zeitvergleich darf nicht großzügiger werden als nötig.
    const ops = makeOps();
    const laterEnd: RecurrenceChanges = {
      rrule_freq: "weekly",
      rrule_interval: 1,
      rrule_byweekday: [1],
      rrule_count: null,
      rrule_until: "2026-10-04T21:59:59.999Z",
    };
    await applyEditScope({
      ops,
      scope: "all",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: true,
      master: makeMaster({ rrule_until: "2026-09-27T21:59:59.999+00:00" }),
      changes: CHANGES,
      recurrence: laterEnd,
    });
    expect(ops.deleteAllExceptions).toHaveBeenCalledWith("evt-1");
  });

  test("a changed count alone counts as a rule change", async () => {
    const ops = makeOps();
    const bounded: RecurrenceChanges = {
      rrule_freq: "weekly",
      rrule_interval: 1,
      rrule_byweekday: [1],
      rrule_count: 8,
      rrule_until: null,
    };
    await applyEditScope({
      ops,
      scope: "all",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: true,
      master: makeMaster(),
      changes: CHANGES,
      recurrence: bounded,
    });
    expect(ops.deleteAllExceptions).toHaveBeenCalledWith("evt-1");
  });

  test("turning a series into a single event nulls every rrule column", async () => {
    const ops = makeOps();
    const none: RecurrenceChanges = {
      rrule_freq: null,
      rrule_interval: 1,
      rrule_byweekday: null,
      rrule_count: null,
      rrule_until: null,
    };
    await applyEditScope({
      ops,
      scope: "all",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: true,
      master: makeMaster(),
      changes: CHANGES,
      recurrence: none,
    });
    // rrule_freq: null heißt keine Regel mehr und damit kein `dtstart` zu
    // schützen — die Eingabe gilt literal, nicht verankert (ADR-032 Decision 3).
    expect(ops.updateMaster).toHaveBeenCalledWith("evt-1", CHANGES, none);
    expect(ops.deleteAllExceptions).toHaveBeenCalledWith("evt-1");
  });

  test("scope=forward past the end of a count-series → truncate head, no tail", async () => {
    const ops = makeOps();
    await applyEditScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-08-31",
      isRecurring: true,
      master: makeMaster({ rrule_count: 10 }),
      changes: CHANGES,
    });
    // All 10 occurrences are before the cutoff → nothing left to split off.
    expect(ops.setRruleCount).toHaveBeenCalledWith("evt-1", 10);
    expect(ops.insertSplitEvent).not.toHaveBeenCalled();
  });
});

// ── Serienanker ───────────────────────────────────────────────────────────
// Aus UTC-Strings gebaut, nicht aus lokalen Date-Komponenten: Seit ADR-034
// rechnet `anchoredChanges` in `master.timezone` ("Europe/Berlin", der
// `makeMaster`-Default), nicht mehr mit lokalen Gettern — eine Fixture aus
// `new Date(y, m, d, h, min)` (Wandzeit der **Runner**-Zone) ließ die
// Erwartung deshalb mit der Runner-Zone wandern, bis sie zonenexplizit wurde.
// 04.05. und 15.06. liegen in Berlin durchgehend in der Sommerzeit (CEST,
// +2 h) — die UTC-Werte unten sind das Ergebnis dieser einen Umrechnung, kein
// Zufall.

/** Montag, 04.05.2026, 18:30 Europe/Berlin (CEST, +2 h → 16:30 UTC). */
const ANCHOR_MASTER_START = new Date("2026-05-04T16:30:00.000Z");

function anchorMaster(overrides: Partial<Master> = {}): Master {
  return makeMaster({
    start_at: ANCHOR_MASTER_START.toISOString(),
    end_at: new Date("2026-05-04T17:30:00.000Z").toISOString(), // 19:30 Europe/Berlin
    ...overrides,
  });
}

/** Der Nutzer bearbeitet die Occurrence vom 15.06. und stellt sie auf 17:00–18:00 Europe/Berlin. */
const ANCHOR_CHANGES: EventChanges = {
  title: "Neuer Titel",
  start_at: new Date("2026-06-15T15:00:00.000Z").toISOString(), // 17:00 Europe/Berlin
  end_at: new Date("2026-06-15T16:00:00.000Z").toISOString(), // 18:00 Europe/Berlin
  location: "Sportplatz Nord",
  description: null,
  all_day: false,
};

/** Datum des Masters, Uhrzeit aus der Eingabe, Dauer aus der Eingabe. */
const ANCHOR_EXPECTED: EventChanges = {
  ...ANCHOR_CHANGES,
  start_at: new Date("2026-05-04T15:00:00.000Z").toISOString(), // 17:00 Europe/Berlin, 04.05.
  end_at: new Date("2026-05-04T16:00:00.000Z").toISOString(), // 18:00 Europe/Berlin, 04.05.
};

describe("applyEditScope — Serienanker", () => {
  test("scope=all auf einer Serie behält das Datum des Masters und übernimmt nur die Uhrzeit", async () => {
    const ops = makeOps();

    await applyEditScope({
      ops,
      scope: "all",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: true,
      master: anchorMaster(),
      changes: ANCHOR_CHANGES,
    });

    expect(ops.updateMaster).toHaveBeenCalledWith("evt-1", ANCHOR_EXPECTED);
  });

  test("die Dauer aus der Eingabe gewinnt, nicht die des Masters", async () => {
    const ops = makeOps();
    // Master läuft eine Stunde, die Eingabe zweieinhalb.
    const longer: EventChanges = {
      ...ANCHOR_CHANGES,
      end_at: new Date("2026-06-15T17:30:00.000Z").toISOString(), // 19:30 Europe/Berlin
    };

    await applyEditScope({
      ops,
      scope: "all",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: true,
      master: anchorMaster(),
      changes: longer,
    });

    expect(ops.updateMaster).toHaveBeenCalledWith("evt-1", {
      ...longer,
      start_at: ANCHOR_EXPECTED.start_at,
      end_at: new Date("2026-05-04T17:30:00.000Z").toISOString(), // 19:30 Europe/Berlin, 04.05.
    });
  });

  test("scope=all auf einem Einzeltermin schreibt die Eingabe literal", async () => {
    // Dort verschiebt eine Datumsänderung den Termin tatsächlich — es gibt
    // keine Serie, die dabei etwas verlieren könnte.
    const ops = makeOps();

    await applyEditScope({
      ops,
      scope: "all",
      eventId: "evt-1",
      occurrenceKey: "2026-05-04",
      isRecurring: false,
      master: anchorMaster({ rrule_freq: null, rrule_byweekday: null }),
      changes: ANCHOR_CHANGES,
    });

    expect(ops.updateMaster).toHaveBeenCalledWith("evt-1", ANCHOR_CHANGES);
  });

  test("recurrence → Einzeltermin (rrule_freq null) auf einer Serie schreibt die Eingabe literal", async () => {
    // „Keine Wiederholung" wählen erzwingt Scope `all` und schickt eine
    // RecurrenceChanges mit rrule_freq: null. isRecurring beschreibt den Master
    // *vor* dem Schreiben und ist hier noch true — der Anker darf trotzdem
    // nicht greifen, denn ohne Regel gibt es kein `dtstart` mehr zu schützen.
    const ops = makeOps();
    const none: RecurrenceChanges = {
      rrule_freq: null,
      rrule_interval: 1,
      rrule_byweekday: null,
      rrule_count: null,
      rrule_until: null,
    };

    await applyEditScope({
      ops,
      scope: "all",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: true,
      master: anchorMaster(),
      changes: ANCHOR_CHANGES,
      recurrence: none,
    });

    expect(ops.updateMaster).toHaveBeenCalledWith("evt-1", ANCHOR_CHANGES, none);
  });
});

// ── Schreibpfad rechnet in der Zone des Termins (ADR-034) ──────────────────
// `anchoredChanges` nahm die Tageszeit bisher mit lokalen Gettern, also der
// Zone des **Lesers**. Die Fixture unten überbrückt Berlins Zeitumstellung am
// 25.10.2026 (Master vor der Umstellung am 06.10., bearbeitete Occurrence
// danach am 27.10., beide 18:00 Ortszeit — „unveränderte Eingabe": der Nutzer
// öffnet die spätere Occurrence und speichert mit Scope „alle", ohne etwas
// anzufassen): Unter `TZ=Europe/Berlin` (Runner- und Terminzone fallen
// zusammen) las der alte Code zufällig richtig, unter `TZ=America/New_York`
// (kein Wechsel im Umrechnungszeitraum) verschob er die Master-Zeile um eine
// Stunde. Nachgerechnet und belegt (siehe `task-4-report.md`) — dieser Test
// hält nur noch die grüne (gefixte) Seite fest.
describe("applyEditScope — Schreibpfad rechnet in der Zone des Termins (ADR-034)", () => {
  test("scope=all, unveränderte Eingabe über die Herbst-Zeitumstellung hinweg → Berliner Wanduhrzeit bleibt 18:00", async () => {
    const ops = makeOps();
    const master = makeMaster({
      // Di, 06.10.2026, 18:00 Europe/Berlin (CEST, +2 h).
      start_at: "2026-10-06T16:00:00.000Z",
      end_at: "2026-10-06T17:00:00.000Z",
    });
    // Die bearbeitete Occurrence: Di, 27.10.2026, 18:00–19:00 Europe/Berlin —
    // nach der Umstellung, deshalb CET (+1 h) statt CEST. Zeitlich unverändert
    // gegenüber dem, was der Kalender anzeigt; nur das Datum ist eine andere
    // Occurrence derselben Serie.
    const unchanged: EventChanges = {
      title: master.title,
      start_at: "2026-10-27T17:00:00.000Z",
      end_at: "2026-10-27T18:00:00.000Z",
      location: master.location,
      description: master.description,
      all_day: master.all_day,
    };

    await applyEditScope({
      ops,
      scope: "all",
      eventId: "evt-1",
      occurrenceKey: "2026-10-27",
      isRecurring: true,
      master,
      changes: unchanged,
    });

    // Datum bleibt das des Masters (06.10.), Uhrzeit bleibt 18:00–19:00 Berlin
    // — unter jeder Runner-Zone. Vor dem Fix lieferte das nur unter
    // `TZ=Europe/Berlin` diesen Wert; unter `TZ=America/New_York` kam
    // `start_at: "2026-10-06T17:00:00.000Z"` (19:00 statt 18:00 Berlin) heraus.
    expect(ops.updateMaster).toHaveBeenCalledWith("evt-1", {
      ...unchanged,
      start_at: "2026-10-06T16:00:00.000Z",
      end_at: "2026-10-06T17:00:00.000Z",
    });
  });
});

// ── Serienanker: die Dauer muss Wandzeit sein, nicht absolut (Befund D, PR #121) ──
// `anchoredChanges` verankert den Start korrekt in `master.timezone`, nahm die
// Dauer bisher aber als absolute Millisekunden-Differenz zwischen den beiden
// Eingabewerten und addierte sie absolut auf den Anker. Überquert die
// bearbeitete Spanne eine Zeitumstellung, die verankerte Spanne aber nicht (der
// Normalfall — der Anker sitzt an einem beliebigen anderen Datum), weichen
// Wandzeit- und absolute Dauer um genau den DST-Offset voneinander ab, und die
// vom Nutzer gewählte End-Uhrzeit verschiebt sich. Dasselbe Muster wie
// `floatingDurationMs` in `expand.ts` (ADR-033) — dort für die
// Occurrence-Dauer bereits gelöst, hier fehlte die Übertragung auf den
// Schreibpfad.
describe("applyEditScope — Serienanker rechnet die Dauer in Wandzeit, nicht absolut (Befund D, PR #121)", () => {
  test("bearbeitete Spanne überquert die Herbst-Rückstellung, der Anker nicht → Wanduhr-Dauer (74h) bleibt erhalten, nicht die absolute (75h)", async () => {
    const ops = makeOps();
    const master = makeMaster({
      // Datum, das der Anker übernimmt: Fr, 05.06.2026 (Uhrzeit irrelevant —
      // `mergeDateAndTimeOfDay` nimmt sie von `changes.start_at`).
      start_at: "2026-06-05T07:00:00.000Z",
      end_at: "2026-06-05T08:00:00.000Z",
    });
    // Die bearbeitete Occurrence: Fr, 23.10.2026 18:00 → Mo, 26.10.2026 20:00
    // Europe/Berlin — eine Wanduhr-Dauer von 74 h, die am 25.10. die
    // Rückstellung von CEST auf CET überquert (absolute Dauer: 75 h).
    const changes: EventChanges = {
      title: "Wochenendfahrt",
      start_at: "2026-10-23T16:00:00.000Z", // 18:00 Europe/Berlin (CEST, +2 h)
      end_at: "2026-10-26T19:00:00.000Z", // 20:00 Europe/Berlin (CET, +1 h)
      location: null,
      description: null,
      all_day: false,
    };

    await applyEditScope({
      ops,
      scope: "all",
      eventId: "evt-1",
      occurrenceKey: "2026-10-23",
      isRecurring: true,
      master,
      changes,
    });

    // Verankerter Start: 05.06.2026, Uhrzeit aus der Eingabe (18:00 Berlin).
    // Verankertes Ende: dieselbe Wanduhr-Dauer (74 h) ab dem Anker — der Anker
    // selbst überquert keine Umstellung, eine absolute Addition (75 h) läge
    // fälschlich eine Stunde später (08.06. 21:00 statt der gewählten 20:00).
    expect(ops.updateMaster).toHaveBeenCalledWith("evt-1", {
      ...changes,
      start_at: "2026-06-05T16:00:00.000Z", // 18:00 Europe/Berlin, 05.06.
      end_at: "2026-06-08T18:00:00.000Z", // 20:00 Europe/Berlin, 08.06.
    });
  });
});

describe("setRruleUntil bekommt einen Tagesende-Instant", () => {
  test("tägliche Serie, forward gelöscht ab dem 15.06. → der 14.06. bleibt vollständig", async () => {
    const ops = makeOps();
    const master = makeMaster({
      rrule_freq: "daily",
      rrule_byweekday: null,
      // 01.06.2026, 18:00 Berlin.
      start_at: "2026-06-01T16:00:00.000Z",
      end_at: "2026-06-01T17:00:00.000Z",
      timezone: "Europe/Berlin",
    });

    await applyDeleteScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-06-15",
      isRecurring: true,
      master,
    });

    // 14.06. 23:59:59.999 Berlin = 21:59:59.999 UTC — nicht 2026-06-14T00:00:00Z,
    // und erst recht nicht der nackte Datumsstring.
    expect(ops.setRruleUntil).toHaveBeenCalledWith("evt-1", "2026-06-14T21:59:59.999Z");
  });

  test("das Vorkommen am Cutoff-Tag überlebt die Grenze", () => {
    // Gegenprobe auf der Auswertungsseite: mit dem Tagesende-UNTIL liefert die
    // Regel den 14.06. noch, mit Mitternacht-UTC nicht.
    const truncated = {
      ...makeMaster({
        rrule_freq: "daily",
        rrule_byweekday: null,
        start_at: "2026-06-01T16:00:00.000Z",
        end_at: "2026-06-01T17:00:00.000Z",
        timezone: "Europe/Berlin",
      }),
      rrule_until: "2026-06-14T21:59:59.999Z",
    };
    const last = allOccurrences(truncated).at(-1);
    expect(last?.toISOString()).toBe("2026-06-14T16:00:00.000Z");
  });
});

// ── Zonenfeste `dateOnly` → `zonedDateKey`-Vergleiche (ADR-034) ────────────
// Alle bisherigen Fixtures in dieser Datei liegen zeitlich weit von jeder
// Zonengrenze entfernt (`Europe/Berlin`, Mittagszeiten) — dort liefern ein
// lokaler `format(d, "yyyy-MM-dd")` und `zonedDateKey(d, master.timezone)`
// zufällig dasselbe Ergebnis, egal welche Zone der Runner fährt. Die beiden
// Fälle hier wählen bewusst `master.timezone: "Pacific/Auckland"` (UTC+12 im
// Juni, keine Sommerzeit zu dieser Jahreszeit) und einen Serienanker knapp
// nach lokaler Mitternacht: `2026-06-01T13:00:00.000Z` ist in Auckland bereits
// der 02.06., in Berlin, UTC und New York noch der 01.06. — ein lokaler
// Vergleich liefert in **allen drei** Runner-Zonen dasselbe, aber falsche,
// Datum (einen Tag zu früh), weil er nie in `master.timezone` rechnet.

describe("Zonenfeste `dateOnly` → `zonedDateKey`-Vergleiche (ADR-034)", () => {
  test("consumedBefore zählt nach der Zone des Termins, nicht nach der des Runners", async () => {
    const ops = makeOps();
    const master = makeMaster({
      rrule_freq: "daily",
      rrule_byweekday: null,
      rrule_count: 10,
      // 2026-06-01T13:00 UTC = 2026-06-02, 01:00 in Auckland — die Serie läuft
      // dort täglich um 01:00, an Berlin/UTC/NY vorbei immer einen Tag später.
      start_at: "2026-06-01T13:00:00.000Z",
      end_at: "2026-06-01T14:00:00.000Z",
      timezone: "Pacific/Auckland",
    });
    // Auckland-Daten der ersten vier Vorkommen: 06-02, 06-03, 06-04, 06-05.
    // Ein lokaler Vergleich (Berlin/UTC/NY) läse dieselben Instants als
    // 06-01, 06-02, 06-03, 06-04 — einen Tag zu früh, aber identisch in allen
    // drei Zonen, weil der Offset zu Auckland (10–16 h) in keiner von ihnen
    // eine zweite Tagesgrenze überschreitet (nachgemessen).
    await applyDeleteScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-06-05",
      isRecurring: true,
      master,
    });
    // Korrekt (Auckland-Zone): nur 06-02, 06-03, 06-04 liegen vor 06-05 → 3.
    // Falsch (lokale Getter, jede der drei Runner-Zonen): auch das vierte
    // Vorkommen läse noch als "06-04" < "06-05" → 4.
    expect(ops.setRruleCount).toHaveBeenCalledWith("evt-1", 3);
    expect(ops.deleteExceptionsFromDate).toHaveBeenCalledWith("evt-1", "2026-06-05");
    expect(ops.deleteMaster).not.toHaveBeenCalled();
  });

  test("der dtstart-Cutoff-Vergleich läuft in der Zone des Termins, nicht der des Runners", async () => {
    const ops = makeOps();
    const master = makeMaster({
      rrule_freq: "daily",
      rrule_byweekday: null,
      rrule_count: null,
      start_at: "2026-06-01T13:00:00.000Z",
      end_at: "2026-06-01T14:00:00.000Z",
      timezone: "Pacific/Auckland",
    });
    // occurrenceKey trifft exakt das Auckland-Datum des Serienanfangs
    // (06-02) — „ab diesem Termin löschen" ist damit „ab dem Serienanfang",
    // der Schnitt muss also auf die ganze Serie fallen (deleteMaster).
    await applyDeleteScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-06-02",
      isRecurring: true,
      master,
    });
    // Korrekt (Auckland-Zone): dayBefore("06-02") = "06-01" < zonedDateKey(dtstart) = "06-02"
    // → Schnitt liegt am/vor dem Serienanfang → deleteMaster.
    // Falsch (lokale Getter, jede der drei Runner-Zonen): dtstart läse als
    // "06-01" statt "06-02" → "06-01" < "06-01" ist falsch → setRruleUntil
    // liefe stattdessen, obwohl ab dem ersten Vorkommen gelöscht wird.
    expect(ops.deleteMaster).toHaveBeenCalledWith("evt-1");
    expect(ops.setRruleUntil).not.toHaveBeenCalled();
  });
});

describe("applyEditScope — dieser und folgende auf einer Occurrence mit Override (Spec 2026-12-08, Nr. 7)", () => {
  // Montags 16:00 Berlin ab 2026-06-01, zehn Mal: 06-01 … 08-03.
  const klavier = (overrides: Partial<Master> = {}) =>
    makeMaster({
      title: "Musikschule",
      start_at: "2026-06-01T14:00:00.000Z",
      end_at: "2026-06-01T15:00:00.000Z",
      rrule_count: 10,
      ...overrides,
    });
  // Der Override: auf Dienstag 18:00 verschoben.
  const changes: EventChanges = {
    title: "Musikschule Raum 2",
    start_at: "2026-06-23T16:00:00.000Z",
    end_at: "2026-06-23T17:00:00.000Z",
    location: "Raum 5",
    description: null,
    all_day: false,
  };
  // Die Regel-Seite, am Regel-Tag der Occurrence verankert.
  const tailChanges: EventChanges = {
    title: "Musikschule",
    start_at: "2026-06-22T14:00:00.000Z",
    end_at: "2026-06-22T15:00:00.000Z",
    location: "Raum 5",
    description: null,
    all_day: false,
  };

  async function run(
    master: Master,
    occurrenceKey: string,
    extra: Partial<Parameters<typeof applyEditScope>[0]> = { tailChanges },
  ) {
    const ops = makeOps();
    await applyEditScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey,
      isRecurring: true,
      master,
      changes,
      ...extra,
    });
    return ops;
  }

  test("Anzahl-Serie: neue Serie ab dem nächsten Regel-Termin, alte endet mit der Occurrence", async () => {
    const calls = makeRecordingOps();
    await applyEditScope({
      ops: calls.ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-06-22",
      isRecurring: true,
      master: klavier(),
      changes,
      tailChanges,
    });
    expect(calls.calls).toEqual([
      "insertSplitEvent",
      "setRruleCount",
      "deleteExceptionsFromDate",
      "modifyOccurrence",
    ]);
    const ops = await run(klavier(), "2026-06-22");
    expect(ops.insertSplitEvent).toHaveBeenCalledWith(
      klavier(),
      {
        title: "Musikschule",
        start_at: "2026-06-29T14:00:00.000Z",
        end_at: "2026-06-29T15:00:00.000Z",
        location: "Raum 5",
        description: null,
        all_day: false,
      },
      6,
      undefined,
    );
    expect(ops.setRruleCount).toHaveBeenCalledWith("evt-1", 4);
    expect(ops.deleteExceptionsFromDate).toHaveBeenCalledWith("evt-1", "2026-06-22");
    expect(ops.modifyOccurrence).toHaveBeenCalledWith("evt-1", "2026-06-22", changes);
    expect(ops.updateMaster).not.toHaveBeenCalled();
  });

  test("Serie ohne Ende: Ende am Tag der Occurrence", async () => {
    const master = klavier({ rrule_count: null });
    const ops = await run(master, "2026-06-22");
    expect(ops.insertSplitEvent).toHaveBeenCalledWith(
      master,
      expect.objectContaining({ start_at: "2026-06-29T14:00:00.000Z" }),
      null,
      undefined,
    );
    expect(ops.setRruleUntil).toHaveBeenCalledWith("evt-1", "2026-06-22T21:59:59.999Z");
    expect(ops.deleteExceptionsFromDate).toHaveBeenCalledWith("evt-1", "2026-06-22");
    expect(ops.modifyOccurrence).toHaveBeenCalledWith("evt-1", "2026-06-22", changes);
  });

  test("erste Occurrence: kein updateMaster, alte Serie behält nur sie", async () => {
    const ops = await run(klavier(), "2026-06-01");
    expect(ops.updateMaster).not.toHaveBeenCalled();
    expect(ops.setRruleCount).toHaveBeenCalledWith("evt-1", 1);
    expect(ops.insertSplitEvent).toHaveBeenCalledWith(
      klavier(),
      expect.objectContaining({ start_at: "2026-06-08T14:00:00.000Z" }),
      9,
      undefined,
    );
  });

  test("letzte Occurrence: keine neue Serie", async () => {
    const ops = await run(klavier(), "2026-08-03");
    expect(ops.insertSplitEvent).not.toHaveBeenCalled();
    expect(ops.setRruleCount).toHaveBeenCalledWith("evt-1", 10);
    expect(ops.deleteExceptionsFromDate).toHaveBeenCalledWith("evt-1", "2026-08-03");
    expect(ops.modifyOccurrence).toHaveBeenCalledWith("evt-1", "2026-08-03", changes);
  });

  test("über die Zeitumstellung: neue Serie behält die Wandzeit", async () => {
    const master = klavier({ rrule_count: null });
    const ops = await run(master, "2026-10-19", {
      tailChanges: {
        ...tailChanges,
        start_at: "2026-10-19T14:00:00.000Z",
        end_at: "2026-10-19T15:00:00.000Z",
      },
    });
    expect(ops.insertSplitEvent).toHaveBeenCalledWith(
      master,
      expect.objectContaining({ start_at: "2026-10-26T15:00:00.000Z" }),
      null,
      undefined,
    );
  });

  test("Override hinter dem nächsten Regel-Tag: neue Serie beginnt trotzdem am nächsten Regel-Tag", async () => {
    const later: EventChanges = {
      ...changes,
      start_at: "2026-07-01T16:00:00.000Z",
      end_at: "2026-07-01T17:00:00.000Z",
    };
    const ops = await run(klavier(), "2026-06-22", { tailChanges, changes: later });
    expect(ops.insertSplitEvent).toHaveBeenCalledWith(
      klavier(),
      expect.objectContaining({ start_at: "2026-06-29T14:00:00.000Z" }),
      6,
      undefined,
    );
    expect(ops.modifyOccurrence).toHaveBeenCalledWith("evt-1", "2026-06-22", later);
  });

  test("tailChanges mit anderer Startzeit: die neue Serie startet in deren Wandzeit", async () => {
    // Master 16:00 Berlin, `tailChanges` schiebt auf 17:00 (15:00Z im Sommer).
    const ops = await run(klavier(), "2026-06-22", {
      tailChanges: {
        ...tailChanges,
        start_at: "2026-06-22T15:00:00.000Z",
        end_at: "2026-06-22T16:00:00.000Z",
      },
    });
    expect(ops.insertSplitEvent).toHaveBeenCalledWith(
      klavier(),
      expect.objectContaining({
        start_at: "2026-06-29T15:00:00.000Z",
        end_at: "2026-06-29T16:00:00.000Z",
      }),
      6,
      undefined,
    );
  });

  test("Until-Serie, letzte Occurrence: keine neue Serie, Ende am Tag der Occurrence, höchstens drei Schritte", async () => {
    const master = klavier({ rrule_count: null, rrule_until: "2026-08-03T21:59:59.999Z" });
    const { ops, steps } = createRecordingEventOps({
      eventId: "evt-1",
      occurrenceKey: "2026-08-03",
    });
    await applyEditScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-08-03",
      isRecurring: true,
      master,
      changes,
      tailChanges,
    });
    const names = steps.map((s) => s.op);
    expect(names).not.toContain("insert_split_event");
    expect(names).toContain("modify_occurrence");
    expect(steps.length).toBeLessThanOrEqual(3);
    // Das Ende bleibt der Tag der Occurrence (Berlin, Sommerzeit).
    const until = steps.find((s) => s.op === "set_rrule_until");
    if (until) expect(JSON.stringify(until)).toContain("2026-08-03T21:59:59.999Z");
  });

  test("über createRecordingEventOps: höchstens vier Schritte", async () => {
    const { ops, steps } = createRecordingEventOps({
      eventId: "evt-1",
      occurrenceKey: "2026-06-22",
    });
    await applyEditScope({
      ops,
      scope: "forward",
      eventId: "evt-1",
      occurrenceKey: "2026-06-22",
      isRecurring: true,
      master: klavier(),
      changes,
      tailChanges,
    });
    expect(steps.map((s) => s.op)).toEqual([
      "insert_split_event",
      "set_rrule_count",
      "delete_exceptions_from",
      "modify_occurrence",
    ]);
  });

  test("ohne tailChanges: Schnitt an der Occurrence, der Wochentag wandert mit", async () => {
    const ops = await run(klavier(), "2026-06-22", {});
    expect(ops.insertSplitEvent).toHaveBeenCalledWith(klavier(), changes, 7, [2]);
    expect(ops.setRruleCount).toHaveBeenCalledWith("evt-1", 3);
    expect(ops.deleteExceptionsFromDate).toHaveBeenCalledWith("evt-1", "2026-06-22");
    expect(ops.modifyOccurrence).not.toHaveBeenCalled();
  });
});

describe("applyEditScope — dieser und folgende auf einen anderen Tag", () => {
  // Dienstags 18:00 Berlin ab 01.12.2026.
  const dienstags = (overrides: Partial<Master> = {}) =>
    makeMaster({
      start_at: "2026-12-01T17:00:00.000Z",
      end_at: "2026-12-01T18:00:00.000Z",
      rrule_byweekday: [2],
      ...overrides,
    });
  // Montag bis Freitag 18:00 Berlin ab Montag, 14.12.2026.
  const werktags = (overrides: Partial<Master> = {}) =>
    makeMaster({
      start_at: "2026-12-14T17:00:00.000Z",
      end_at: "2026-12-14T18:00:00.000Z",
      rrule_byweekday: [1, 2, 3, 4, 5],
      ...overrides,
    });

  /** Das Formular mit neuem Start (UTC), eine Stunde lang. */
  const movedTo = (start: string): EventChanges => ({
    title: "Original",
    start_at: start,
    end_at: new Date(new Date(start).getTime() + 3600_000).toISOString(),
    location: null,
    description: null,
    all_day: false,
  });

  /** Was der Screen bei einem Termin mit Override zusätzlich schickt. */
  type Tail = Pick<ApplyEditScopeArgs, "tailChanges" | "tailFollowsDay">;

  async function record(
    master: Master,
    occurrenceKey: string,
    changes: EventChanges,
    tail: Tail = {},
  ) {
    const { ops, steps } = createRecordingEventOps({ eventId: master.id, occurrenceKey });
    await applyEditScope({
      ops,
      scope: "forward",
      eventId: master.id,
      occurrenceKey,
      isRecurring: true,
      master,
      changes,
      ...tail,
    });
    return steps;
  }

  /**
   * Was nach dem Speichern bis `to` im Kalender steht, als Wandzeit der Serie:
   * die Schritte angewandt wie in `apply_event_change`, die entstandenen Zeilen
   * über `occurrencesBetween` ausgewertet.
   */
  async function save(
    master: Master,
    occurrenceKey: string,
    changes: EventChanges,
    to = "2026-12-31T22:59:59.999Z",
    tail: Tail = {},
  ) {
    let old: EventRow = master;
    let split: EventRow | null = null;
    let override: Partial<EventChanges> | null = null;
    for (const step of await record(master, occurrenceKey, changes, tail)) {
      switch (step.op) {
        case "update_master":
          old = { ...old, ...step.changes, ...step.recurrence };
          break;
        case "set_rrule_until":
          old = { ...old, rrule_until: step.until };
          break;
        case "set_rrule_count":
          old = { ...old, rrule_count: step.count };
          break;
        case "modify_occurrence":
          override = step.override;
          break;
        case "insert_split_event":
          split = {
            ...master,
            ...step.changes,
            rrule_byweekday: step.rrule_byweekday ?? master.rrule_byweekday,
            rrule_count: step.rrule_count,
            rrule_until: step.rrule_count === null ? master.rrule_until : null,
          };
          break;
      }
    }
    const starts = (row: EventRow | null) =>
      row ? occurrencesBetween(row, new Date("2026-11-01T00:00:00.000Z"), new Date(to)) : [];
    const wall = (d: Date) =>
      instantToFloating(d, master.timezone).toISOString().slice(5, 16).replace("T", " ");
    return {
      old: starts(old).map((d) =>
        override?.start_at && zonedDateKey(d, master.timezone) === occurrenceKey
          ? `${wall(new Date(override.start_at))} (geändert)`
          : wall(d),
      ),
      split: starts(split).map(wall),
    };
  }

  test("Dienstag auf Mittwoch: der Termin bleibt, die neue Serie läuft mittwochs", async () => {
    expect(await save(dienstags(), "2026-12-15", movedTo("2026-12-16T17:00:00.000Z"))).toEqual({
      old: ["12-01 18:00", "12-08 18:00"],
      split: ["12-16 18:00", "12-23 18:00", "12-30 18:00"],
    });
  });

  test("dieselbe Serie mit Anzahl 5: zusammen weiterhin fünf Termine", async () => {
    const saved = await save(
      dienstags({ rrule_count: 5 }),
      "2026-12-15",
      movedTo("2026-12-16T17:00:00.000Z"),
      "2027-06-30T00:00:00.000Z",
    );
    expect(saved).toEqual({
      old: ["12-01 18:00", "12-08 18:00"],
      split: ["12-16 18:00", "12-23 18:00", "12-30 18:00"],
    });
  });

  test("Dienstag auf Montag davor: die neue Serie läuft montags", async () => {
    expect(await save(dienstags(), "2026-12-15", movedTo("2026-12-14T17:00:00.000Z"))).toEqual({
      old: ["12-01 18:00", "12-08 18:00"],
      split: ["12-14 18:00", "12-21 18:00", "12-28 18:00"],
    });
  });

  test("der neue Wochentag gilt in der Zone der Serie", async () => {
    // Dienstags 08:00 in Auckland (UTC+13) ist in Berlin noch Montag.
    const master = dienstags({
      timezone: "Pacific/Auckland",
      start_at: "2026-11-30T19:00:00.000Z",
      end_at: "2026-11-30T20:00:00.000Z",
    });
    expect(await save(master, "2026-12-15", movedTo("2026-12-15T19:00:00.000Z"))).toEqual({
      old: ["12-01 08:00", "12-08 08:00"],
      split: ["12-16 08:00", "12-23 08:00", "12-30 08:00"],
    });
  });

  test.each([
    { name: "ohne Ende", end: {}, count: null },
    { name: "mit Anzahl", end: { rrule_count: 5 }, count: 5 },
    // 01., 15., 29.12., 12. und 26.01.
    { name: "mit Enddatum", end: { rrule_until: "2027-01-31T22:59:59.999Z" }, count: 5 },
  ])("erster Termin auf Mittwoch, $name: die ganze Serie läuft mittwochs", async (row) => {
    const master = dienstags({ rrule_interval: 2, ...row.end });
    const changes = movedTo("2026-12-02T17:00:00.000Z");
    // Die Exceptions hängen an den alten Dienstagen, mit ihnen fielen sie ins Leere.
    expect(await record(master, "2026-12-01", changes)).toEqual([
      { op: "delete_all_exceptions" },
      {
        op: "update_master",
        changes,
        recurrence: {
          rrule_freq: "weekly",
          rrule_interval: 2,
          rrule_byweekday: [3],
          rrule_count: row.count,
          rrule_until: null,
        },
      },
    ]);
    expect(await save(master, "2026-12-01", changes)).toEqual({
      old: ["12-02 18:00", "12-16 18:00", "12-30 18:00"],
      split: [],
    });
  });

  test("Mo–Fr, Freitag auf Samstag: der Samstag bleibt einzeln, die Serie läuft ab Montag weiter", async () => {
    const saved = await save(
      werktags(),
      "2026-12-18",
      movedTo("2026-12-19T16:00:00.000Z"),
      "2026-12-22T22:59:59.999Z",
    );
    expect(saved).toEqual({
      old: ["12-14 18:00", "12-15 18:00", "12-16 18:00", "12-17 18:00", "12-19 17:00 (geändert)"],
      split: ["12-21 17:00", "12-22 17:00"],
    });
  });

  test("Mo–Fr, Freitag auf Donnerstag: der alte Freitag bleibt nicht stehen", async () => {
    // Donnerstag passt zur Regel. Als Beginn der neuen Serie brächte er den
    // Freitag zurück, von dem der Termin gerade weggezogen wurde.
    const saved = await save(
      werktags(),
      "2026-12-18",
      movedTo("2026-12-17T16:00:00.000Z"),
      "2026-12-22T22:59:59.999Z",
    );
    expect(saved).toEqual({
      old: ["12-14 18:00", "12-15 18:00", "12-16 18:00", "12-17 18:00", "12-17 17:00 (geändert)"],
      split: ["12-21 17:00", "12-22 17:00"],
    });
  });

  test("Mo–Fr mit Enddatum: die Tage der Serie bleiben, also auch ihr Ende", async () => {
    const saved = await save(
      werktags({ rrule_until: "2026-12-22T22:59:59.999Z" }),
      "2026-12-18",
      movedTo("2026-12-19T17:00:00.000Z"),
      "2027-06-30T00:00:00.000Z",
    );
    expect(saved).toEqual({
      old: ["12-14 18:00", "12-15 18:00", "12-16 18:00", "12-17 18:00", "12-19 18:00 (geändert)"],
      split: ["12-21 18:00", "12-22 18:00"],
    });
  });

  test("Mo–Fr mit Anzahl, erster Termin auf Sonntag: zusammen bleibt es bei der Anzahl", async () => {
    const saved = await save(
      werktags({ rrule_count: 6 }),
      "2026-12-14",
      movedTo("2026-12-13T17:00:00.000Z"),
      "2027-06-30T00:00:00.000Z",
    );
    expect(saved).toEqual({
      old: ["12-13 18:00 (geändert)"],
      split: ["12-15 18:00", "12-16 18:00", "12-17 18:00", "12-18 18:00", "12-21 18:00"],
    });
  });

  const taeglich = (overrides: Partial<Master> = {}) =>
    dienstags({
      rrule_freq: "daily",
      rrule_byweekday: null,
      start_at: "2026-12-13T17:00:00.000Z",
      end_at: "2026-12-13T18:00:00.000Z",
      ...overrides,
    });
  const monatlich = (overrides: Partial<Master> = {}) =>
    dienstags({
      rrule_freq: "monthly",
      rrule_byweekday: null,
      start_at: "2026-11-15T17:00:00.000Z",
      end_at: "2026-11-15T18:00:00.000Z",
      ...overrides,
    });

  // Das alte Enddatum passt nur zu den alten Tagen: Verschoben fiele dahinter
  // ein Termin weg oder käme einer dazu. Gezählt bleiben es immer gleich viele.
  test.each([
    {
      name: "wöchentlich, einen Tag früher",
      master: dienstags({ rrule_until: "2026-12-14T22:59:59.999Z" }),
      key: "2026-12-08",
      start: "2026-12-07T17:00:00.000Z",
      old: ["12-01 18:00"],
      split: ["12-07 18:00"],
    },
    {
      name: "wöchentlich, einen Tag später",
      master: dienstags({ rrule_until: "2026-12-22T22:59:59.999Z" }),
      key: "2026-12-08",
      start: "2026-12-09T17:00:00.000Z",
      old: ["12-01 18:00"],
      split: ["12-09 18:00", "12-16 18:00", "12-23 18:00"],
    },
    {
      name: "wöchentlich, erster Termin",
      master: dienstags({ rrule_until: "2026-12-22T22:59:59.999Z" }),
      key: "2026-12-01",
      start: "2026-12-02T17:00:00.000Z",
      old: ["12-02 18:00", "12-09 18:00", "12-16 18:00", "12-23 18:00"],
      split: [],
    },
    {
      name: "wöchentlich, hinter das Serienende",
      master: dienstags({ rrule_until: "2026-12-15T22:59:59.999Z" }),
      key: "2026-12-08",
      start: "2026-12-23T17:00:00.000Z",
      old: ["12-01 18:00"],
      split: ["12-23 18:00", "12-30 18:00"],
    },
    {
      name: "alle zwei Wochen",
      master: dienstags({ rrule_interval: 2, rrule_until: "2026-12-29T22:59:59.999Z" }),
      key: "2026-12-15",
      start: "2026-12-16T17:00:00.000Z",
      old: ["12-01 18:00"],
      split: ["12-16 18:00", "12-30 18:00"],
    },
    {
      name: "alle zwei Wochen, in die Woche dazwischen",
      master: dienstags({ rrule_interval: 2, rrule_until: "2026-12-29T22:59:59.999Z" }),
      key: "2026-12-15",
      start: "2026-12-22T17:00:00.000Z",
      old: ["12-01 18:00"],
      split: ["12-22 18:00", "01-05 18:00"],
    },
    {
      name: "monatlich",
      master: monatlich({ rrule_until: "2027-02-15T22:59:59.999Z" }),
      key: "2026-12-15",
      start: "2026-12-16T17:00:00.000Z",
      old: ["11-15 18:00"],
      split: ["12-16 18:00", "01-16 18:00", "02-16 18:00"],
    },
  ])("mit Enddatum, $name: die Zahl der Termine bleibt", async (row) => {
    const saved = await save(row.master, row.key, movedTo(row.start), "2027-06-30T00:00:00.000Z");
    expect(saved).toEqual({ old: [...row.old], split: [...row.split] });
  });

  // Hinter dem Enddatum liegt, was gelöscht wurde („ab hier löschen“) oder einer
  // Folgeserie gehört. Das darf ein verschobener Termin nicht zurückholen.
  test.each([
    {
      name: "täglich, nach „ab hier löschen“ am 11.12.",
      master: taeglich({
        start_at: "2026-12-01T17:00:00.000Z",
        end_at: "2026-12-01T18:00:00.000Z",
        rrule_until: "2026-12-10T22:59:59.999Z",
      }),
      key: "2026-12-05",
      start: "2026-12-07T16:00:00.000Z",
      old: ["12-01 18:00", "12-02 18:00", "12-03 18:00", "12-04 18:00"],
      split: ["12-07 17:00", "12-08 17:00", "12-09 17:00", "12-10 17:00"],
    },
    {
      name: "wöchentlich, Folgeserie ab 05.01.",
      master: dienstags({ rrule_until: "2027-01-04T22:59:59.999Z" }),
      key: "2026-12-15",
      start: "2026-12-22T17:00:00.000Z",
      old: ["12-01 18:00", "12-08 18:00"],
      split: ["12-22 18:00", "12-29 18:00"],
    },
    {
      name: "täglich",
      master: taeglich({ rrule_until: "2026-12-16T22:59:59.999Z" }),
      key: "2026-12-15",
      start: "2026-12-16T17:00:00.000Z",
      old: ["12-13 18:00", "12-14 18:00"],
      split: ["12-16 18:00"],
    },
    {
      name: "täglich, erster Termin",
      master: taeglich({ rrule_until: "2026-12-15T22:59:59.999Z" }),
      key: "2026-12-13",
      start: "2026-12-14T17:00:00.000Z",
      old: ["12-14 18:00", "12-15 18:00"],
      split: [],
    },
  ])("mit Enddatum auf einen Tag der Serie, $name: das Ende bleibt", async (row) => {
    const saved = await save(row.master, row.key, movedTo(row.start), "2027-06-30T00:00:00.000Z");
    expect(saved).toEqual({ old: [...row.old], split: [...row.split] });
  });

  test("mit Enddatum, erster Termin auf einen Tag der Serie: Ende und Absagen bleiben", async () => {
    const master = dienstags({ rrule_until: "2027-01-04T22:59:59.999Z" });
    const changes = movedTo("2026-12-08T17:00:00.000Z");
    expect(await save(master, "2026-12-01", changes, "2027-06-30T00:00:00.000Z")).toEqual({
      old: ["12-08 18:00", "12-15 18:00", "12-22 18:00", "12-29 18:00"],
      split: [],
    });
    // Kein Schritt löscht Exceptions: Ein abgesagter 15.12. bleibt abgesagt.
    expect(await record(master, "2026-12-01", changes)).toEqual([{ op: "update_master", changes }]);
  });

  test.each([
    { name: "wöchentlich", rule: dienstags, before: ["12-01 18:00", "12-08 18:00"] },
    { name: "täglich", rule: taeglich, before: ["12-13 18:00", "12-14 18:00"] },
    { name: "monatlich", rule: monatlich, before: ["11-15 18:00"] },
  ])(
    "letzter Termin hinter das Serienende, $name: er bleibt, als Beginn der neuen Serie",
    async ({ rule, before }) => {
      const master = rule({ rrule_until: "2026-12-15T22:59:59.999Z" });
      const saved = await save(
        master,
        "2026-12-15",
        movedTo("2026-12-16T17:00:00.000Z"),
        "2027-06-30T00:00:00.000Z",
      );
      expect(saved).toEqual({ old: [...before], split: ["12-16 18:00"] });
    },
  );

  const ende = { rrule_until: "2026-12-31T22:59:59.999Z" };
  test.each([
    { name: "ein Wochentag", master: dienstags() },
    { name: "ein Wochentag mit Enddatum", master: dienstags(ende) },
    { name: "täglich mit Enddatum", master: taeglich(ende) },
    { name: "monatlich mit Enddatum", master: monatlich(ende) },
    { name: "Mo–Fr", master: werktags() },
  ])("nur die Uhrzeit geändert, $name: Schritte wie bisher", async ({ master }) => {
    const changes = movedTo("2026-12-15T16:00:00.000Z");
    const steps = await record(master, "2026-12-15", changes);
    expect(steps).toEqual([
      { op: "insert_split_event", changes, rrule_count: null },
      { op: "set_rrule_until", until: "2026-12-14T22:59:59.999Z" },
      { op: "delete_exceptions_from" },
    ]);
    expect(Object.keys(steps[0]!)).not.toContain("rrule_byweekday");
  });

  describe("mit Override: die Serie danach macht den neuen Tag mit", () => {
    // Die Serienwerte, wie `seriesChanges` sie liefert: am Regel-Tag verankert.
    const series = (start = "2026-12-15T17:00:00.000Z") => ({
      ...movedTo(start),
      location: "Halle",
    });
    const follow: Tail = { tailChanges: series(), tailFollowsDay: true };

    test("Uhrzeit und Ort der Folgetermine kommen aus der Serie, der Termin behält seine", async () => {
      // Der 15.12. hat einen eigenen Ort und beginnt schon um 10 Uhr.
      const own = { ...movedTo("2026-12-16T09:00:00.000Z"), location: "Sportplatz" };
      expect(await record(dienstags(), "2026-12-15", own, follow)).toEqual([
        {
          op: "insert_split_event",
          changes: series("2026-12-23T17:00:00.000Z"),
          rrule_count: null,
          rrule_byweekday: [3],
        },
        { op: "set_rrule_until", until: "2026-12-15T22:59:59.999Z" },
        { op: "delete_exceptions_from" },
        { op: "modify_occurrence", override: own },
      ]);
    });

    test.each([
      {
        name: "wöchentlich ohne Ende",
        master: dienstags(),
        start: "2026-12-16T17:00:00.000Z",
        to: "2027-01-06T22:59:59.999Z",
        old: ["12-01 18:00", "12-08 18:00", "12-16 18:00 (geändert)"],
        split: ["12-23 18:00", "12-30 18:00", "01-06 18:00"],
      },
      {
        name: "Anzahl 6: zusammen sechs",
        master: dienstags({ rrule_count: 6 }),
        start: "2026-12-16T17:00:00.000Z",
        old: ["12-01 18:00", "12-08 18:00", "12-16 18:00 (geändert)"],
        split: ["12-23 18:00", "12-30 18:00", "01-06 18:00"],
      },
      {
        name: "Ende 05.01.: zusammen sechs",
        master: dienstags({ rrule_until: "2027-01-05T22:59:59.999Z" }),
        start: "2026-12-16T17:00:00.000Z",
        old: ["12-01 18:00", "12-08 18:00", "12-16 18:00 (geändert)"],
        split: ["12-23 18:00", "12-30 18:00", "01-06 18:00"],
      },
      {
        name: "Ende 05.01., auf einen Tag der Serie: das Ende bleibt",
        master: dienstags({ rrule_until: "2027-01-05T22:59:59.999Z" }),
        start: "2026-12-22T17:00:00.000Z",
        old: ["12-01 18:00", "12-08 18:00", "12-22 18:00 (geändert)"],
        split: ["12-29 18:00", "01-05 18:00"],
      },
      {
        name: "alle zwei Wochen",
        master: dienstags({ rrule_interval: 2 }),
        start: "2026-12-16T17:00:00.000Z",
        to: "2027-01-14T22:59:59.999Z",
        old: ["12-01 18:00", "12-16 18:00 (geändert)"],
        split: ["12-30 18:00", "01-13 18:00"],
      },
      {
        name: "monatlich",
        master: monatlich(),
        start: "2026-12-16T17:00:00.000Z",
        to: "2027-02-28T22:59:59.999Z",
        old: ["11-15 18:00", "12-16 18:00 (geändert)"],
        split: ["01-16 18:00", "02-16 18:00"],
      },
      {
        name: "täglich mit Anzahl 5",
        master: taeglich({ rrule_count: 5 }),
        start: "2026-12-16T17:00:00.000Z",
        old: ["12-13 18:00", "12-14 18:00", "12-16 18:00 (geändert)"],
        split: ["12-17 18:00", "12-18 18:00"],
      },
      {
        name: "zurück auf den Regel-Tag",
        master: dienstags({ rrule_count: 5 }),
        start: "2026-12-15T17:00:00.000Z",
        old: ["12-01 18:00", "12-08 18:00", "12-15 18:00 (geändert)"],
        split: ["12-22 18:00", "12-29 18:00"],
      },
    ])("$name", async ({ master, start, to = "2027-06-30T00:00:00.000Z", old, split }) => {
      expect(await save(master, "2026-12-15", movedTo(start), to, follow)).toEqual({
        old: [...old],
        split: [...split],
      });
    });

    test.each([
      {
        name: "letzter einer Anzahl",
        end: { rrule_count: 3 },
        start: "2026-12-16T17:00:00.000Z",
      },
      {
        name: "letzter vor dem Ende",
        end: { rrule_until: "2026-12-15T22:59:59.999Z" },
        start: "2026-12-16T17:00:00.000Z",
      },
      {
        name: "auf den letzten Tag der Serie",
        end: { rrule_until: "2026-12-22T22:59:59.999Z" },
        start: "2026-12-22T17:00:00.000Z",
      },
    ])("$name: Danach kommt nichts mehr, also auch keine leere neue Serie", async (row) => {
      const changes = movedTo(row.start);
      const steps = await record(dienstags(row.end), "2026-12-15", changes, follow);
      expect(steps.map((step) => step.op)).toEqual([
        "rrule_count" in row.end ? "set_rrule_count" : "set_rrule_until",
        "delete_exceptions_from",
        "modify_occurrence",
      ]);
    });

    test("erster Termin: Die alte Serie behält nur ihn", async () => {
      const saved = await save(
        dienstags({ rrule_count: 4 }),
        "2026-12-01",
        movedTo("2026-12-02T17:00:00.000Z"),
        "2027-06-30T00:00:00.000Z",
        { tailChanges: series("2026-12-01T17:00:00.000Z"), tailFollowsDay: true },
      );
      expect(saved).toEqual({
        old: ["12-02 18:00 (geändert)"],
        split: ["12-09 18:00", "12-16 18:00", "12-23 18:00"],
      });
    });

    // Donnerstag passt zur Regel: Wanderte sie mit, käme der alte Freitag zurück.
    test.each([
      { day: "Samstag", start: "2026-12-19T17:00:00.000Z", moved: "12-19 18:00 (geändert)" },
      { day: "Donnerstag", start: "2026-12-17T17:00:00.000Z", moved: "12-17 18:00 (geändert)" },
    ])("Mo–Fr, Freitag auf $day: Die Serie läuft unverändert ab Montag weiter", async (row) => {
      const saved = await save(
        werktags(),
        "2026-12-18",
        movedTo(row.start),
        "2026-12-22T22:59:59.999Z",
        { tailChanges: series("2026-12-18T17:00:00.000Z"), tailFollowsDay: true },
      );
      expect(saved).toEqual({
        old: ["12-14 18:00", "12-15 18:00", "12-16 18:00", "12-17 18:00", row.moved],
        split: ["12-21 18:00", "12-22 18:00"],
      });
    });

    test("lag er schon vorher auf Mittwoch und nur der Titel ist neu: weiter dienstags", async () => {
      const changes = { ...movedTo("2026-12-16T17:00:00.000Z"), title: "Neu" };
      const saved = await save(dienstags(), "2026-12-15", changes, undefined, {
        tailChanges: series(),
      });
      expect(saved).toEqual({
        old: ["12-01 18:00", "12-08 18:00", "12-16 18:00 (geändert)"],
        split: ["12-22 18:00", "12-29 18:00"],
      });
    });
  });

  describe("erster Termin einer Serie mit Exceptions", () => {
    /** Eine Zeile aus `event_exceptions`: abgesagt, oder mit `title` einzeln geändert. */
    const exceptionOn = (day: string, title?: string) => ({
      id: `x-${day}`,
      event_id: "evt-1",
      occurrence_date: day,
      action: title ? ("modified" as const) : ("cancelled" as const),
      override: title ? { title } : null,
      created_at: MASTER_UPDATED_AT,
      updated_at: MASTER_UPDATED_AT,
    });
    // Der 1.12. auf Dienstag, 8.12.
    const changes = { ...movedTo("2026-12-08T17:00:00.000Z"), title: "Verschoben" };

    /** Die Serie nach dem Speichern, wie der Kalender sie bis zum 5.1. zeigt. */
    async function shown(master: Master, next: EventChanges = changes) {
      const steps = await record(master, "2026-12-01", next);
      // `projectSeriesRow` kennt `modify_occurrence` nicht: hier wie der Server ersetzen.
      const rest = steps.filter((step) => step.op !== "modify_occurrence");
      const row = projectSeriesRow({ ...master, event_types: null }, rest);
      for (const step of steps) {
        if (step.op !== "modify_occurrence") continue;
        row!.event_exceptions = [
          ...(row!.event_exceptions ?? []).filter((ex) => ex.occurrence_date !== "2026-12-01"),
          { ...exceptionOn("2026-12-01", "x"), override: { ...step.override } },
        ];
      }
      const to = new Date("2027-01-05T22:59:59.999Z");
      return expandEvents([row!], new Date("2026-11-30T23:00:00.000Z"), to, lightTheme).map(
        (o) => `${o.occurrenceKey.slice(5)} ${o.title}`,
      );
    }

    const ends = [
      {
        name: "mit Enddatum",
        end: { rrule_until: "2027-01-04T22:59:59.999Z" },
        days: ["12-08", "12-15", "12-22", "12-29"],
      },
      {
        name: "mit Anzahl",
        end: { rrule_count: 4 },
        days: ["12-08", "12-15", "12-22", "12-29"],
      },
      { name: "ohne Ende", end: {}, days: ["12-08", "12-15", "12-22", "12-29", "01-05"] },
    ];

    test.each(ends)("der 8.12. war abgesagt, $name: Er ist da", async ({ end, days }) => {
      const master = dienstags({ ...end, event_exceptions: [exceptionOn("2026-12-08")] });
      expect(await shown(master)).toEqual(days.map((day) => `${day} Verschoben`));
    });

    test("der 8.12. war einzeln geändert: Er trägt die neuen Werte", async () => {
      const master = dienstags({ event_exceptions: [exceptionOn("2026-12-08", "Einzeln")] });
      expect((await shown(master))[0]).toBe("12-08 Verschoben");
      expect(await record(master, "2026-12-01", changes)).toEqual([
        { op: "delete_all_exceptions" },
        { op: "update_master", changes },
      ]);
    });

    test.each(ends)("nur der 15.12. ist abgesagt, $name: Er bleibt es", async ({ end, days }) => {
      const master = dienstags({ ...end, event_exceptions: [exceptionOn("2026-12-15")] });
      expect(await shown(master)).toEqual(
        days.filter((day) => day !== "12-15").map((day) => `${day} Verschoben`),
      );
    });

    // Uhrzeit 18:00 Berlin, außer der Fall nennt eine andere.
    test.each([
      {
        name: "monatlich, zwei Tage später",
        master: monatlich(),
        key: "2026-11-15",
        start: "2026-11-17T17:00:00.000Z",
        exceptions: ["2026-12-15", "2027-01-15"],
        cleared: true,
      },
      {
        name: "monatlich, zwei Tage später, die Absage liegt Jahre dahinter",
        master: monatlich(),
        key: "2026-11-15",
        start: "2026-11-17T17:00:00.000Z",
        exceptions: ["2031-11-15"],
        cleared: true,
      },
      {
        name: "alle zwei Wochen, in die Woche dazwischen",
        master: dienstags({ rrule_interval: 2 }),
        key: "2026-12-01",
        start: "2026-12-08T17:00:00.000Z",
        exceptions: ["2026-12-15"],
        cleared: true,
      },
      {
        name: "monatlich, um einen ganzen Monat",
        master: monatlich({ rrule_count: 6 }),
        key: "2026-11-15",
        start: "2026-12-15T17:00:00.000Z",
        exceptions: ["2027-01-15", "2027-02-15"],
        cleared: false,
      },
      {
        name: "täglich um 00:30, in UTC am Vortag",
        master: taeglich({
          start_at: "2026-12-12T23:30:00.000Z",
          end_at: "2026-12-13T00:30:00.000Z",
        }),
        key: "2026-12-13",
        start: "2026-12-13T23:30:00.000Z",
        exceptions: ["2026-12-16"],
        cleared: false,
      },
      {
        name: "monatlich, nur Exceptions vor dem neuen Tag",
        master: monatlich(),
        key: "2026-11-15",
        start: "2026-11-17T17:00:00.000Z",
        exceptions: ["2026-11-15"],
        cleared: false,
      },
    ])(
      "Regel bleibt, neuer Tag, $name: Exceptions fallen: $cleared",
      async ({ master, key, start, exceptions, cleared }) => {
        const moved = movedTo(start);
        const event_exceptions = exceptions.map((day) => exceptionOn(day));
        expect(await record({ ...master, event_exceptions }, key, moved)).toEqual([
          ...(cleared ? [{ op: "delete_all_exceptions" as const }] : []),
          { op: "update_master", changes: moved },
        ]);
      },
    );

    // Jemand hat ihn einzeln geändert, während das Formular ohne Override offen war.
    const foreign = [exceptionOn("2026-12-01", "Fremd"), exceptionOn("2026-12-15")];
    /** Das Formular mit neuem Titel, Tag und Uhrzeit wie die Serie. */
    const renamed = { ...movedTo("2026-12-01T17:00:00.000Z"), title: "Neu" };

    test("der Tag bleibt, Exception auf ihm: Er bekommt die eigene Fassung einzeln", async () => {
      const master = dienstags({ event_exceptions: foreign });
      expect(await record(master, "2026-12-01", renamed)).toEqual([
        { op: "update_master", changes: renamed },
        { op: "modify_occurrence", override: renamed },
      ]);
    });

    test.each([
      { name: "ohne Ende", end: {}, days: ["12-01", "12-08", "12-22", "12-29", "01-05"] },
      {
        name: "mit Anzahl 6",
        end: { rrule_count: 6 },
        days: ["12-01", "12-08", "12-22", "12-29", "01-05"],
      },
      {
        name: "mit Ende 05.01.",
        end: { rrule_until: "2027-01-05T22:59:59.999Z" },
        days: ["12-01", "12-08", "12-22", "12-29", "01-05"],
      },
    ])(
      "der Tag bleibt, $name: Die eigene Fassung gilt, die Absage bleibt",
      async ({ end, days }) => {
        const master = dienstags({ ...end, event_exceptions: foreign });
        expect(await shown(master, renamed)).toEqual(days.map((day) => `${day} Neu`));
      },
    );

    test("der Tag bleibt ohne Exception auf ihm: ein Schritt", async () => {
      const master = dienstags({ event_exceptions: [exceptionOn("2026-12-15")] });
      expect(await record(master, "2026-12-01", renamed)).toEqual([
        { op: "update_master", changes: renamed },
      ]);
    });

    // Am alten Schlüssel läge sonst ein Override vor dem neuen Anfang der Serie.
    test("der Tag wandert: Die Exception am alten Tag wird nicht neu geschrieben", async () => {
      const master = dienstags({
        rrule_freq: "daily",
        rrule_byweekday: null,
        event_exceptions: [exceptionOn("2026-12-01", "Fremd")],
      });
      const moved = movedTo("2026-12-02T17:00:00.000Z");
      expect(await record(master, "2026-12-01", moved)).toEqual([
        { op: "update_master", changes: moved },
      ]);
    });
  });
});
