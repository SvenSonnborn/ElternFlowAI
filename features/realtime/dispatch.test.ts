import { describe, expect, test } from "bun:test";

import { calendarKeys } from "@/features/calendar/queries";
import { mealKeys } from "@/features/meals/queries";
import { taskKeys } from "@/features/tasks/keys";

import type { FamilyChange } from "./normalize";

import { invalidationKeysFor, reconnectInvalidationKeys } from "./dispatch";

function change(table: string, id: string, eventId?: string): FamilyChange {
  return {
    table,
    type: "UPDATE",
    rowId: id,
    record: eventId ? { id, event_id: eventId } : { id },
    oldRecord: null,
    receivedAt: 0,
  };
}

describe("invalidationKeysFor", () => {
  test("ein leeres Fenster invalidiert nichts", () => {
    expect(invalidationKeysFor([])).toEqual([]);
  });

  test("bündelt ein Fenster aus Master-Zeile und zwei Exceptions auf zwei Schlüssel", () => {
    const keys = invalidationKeysFor([
      change("events", "evt-1"),
      change("event_exceptions", "exc-1", "evt-1"),
      change("event_exceptions", "exc-2", "evt-1"),
    ]);
    expect(keys).toEqual([calendarKeys.eventsRoot, calendarKeys.one("evt-1")]);
  });

  test("zwei verschiedene Events behalten ihre eigenen Schlüssel", () => {
    const keys = invalidationKeysFor([change("events", "evt-1"), change("events", "evt-2")]);
    expect(keys).toHaveLength(3);
  });

  test("Änderungen fremder Tabellen fallen heraus", () => {
    expect(invalidationKeysFor([change("reminders", "rem-1")])).toEqual([]);
  });

  test("ein gemischtes Fenster aus allen vier Tabellen", () => {
    const keys = invalidationKeysFor([
      change("events", "e1"),
      change("event_exceptions", "exc-1", "e1"),
      change("meal_plan_entries", "m1"),
      change("meal_plan_entries", "m2"),
      change("tasks", "t1"),
      change("tasks", "t2"),
    ]);
    expect(keys).toEqual([
      calendarKeys.eventsRoot,
      calendarKeys.one("e1"),
      mealKeys.plansRoot,
      taskKeys.familyRoot,
    ]);
  });
});

describe("reconnectInvalidationKeys", () => {
  test("deckt die Wurzeln von Kalender, Essensplan und Aufgaben ab, aber nicht types oder reminders", () => {
    const keys = reconnectInvalidationKeys();
    expect(keys).toEqual([
      calendarKeys.eventsRoot,
      calendarKeys.oneRoot,
      mealKeys.plansRoot,
      taskKeys.familyRoot,
    ]);
  });
});
