import { addDays, differenceInCalendarDays, set, startOfDay } from "date-fns";

import { floatingToInstant, zonedDateKey } from "./timezone";

/** The four pickers a start/end range exposes in the create and edit forms. */
export type RangeField = "startDate" | "endDate" | "startTime" | "endTime";

export interface DateRange {
  startAt: Date;
  endAt: Date;
}

function mergeDateAndTime(date: Date, time: Date): Date {
  return set(date, {
    hours: time.getHours(),
    minutes: time.getMinutes(),
    seconds: 0,
    milliseconds: 0,
  });
}

/**
 * Applies a single picker selection to a range.
 *
 * Moving the start date drags the end date along by the same number of calendar
 * days, so a multi-day event keeps its span when it is rescheduled instead of
 * silently collapsing back to a single day.
 */
export function applyRangePick(range: DateRange, field: RangeField, selected: Date): DateRange {
  switch (field) {
    case "startDate": {
      const startAt = mergeDateAndTime(selected, range.startAt);
      const shiftDays = differenceInCalendarDays(startAt, range.startAt);
      return { startAt, endAt: shiftDays === 0 ? range.endAt : addDays(range.endAt, shiftDays) };
    }
    case "endDate":
      return { ...range, endAt: mergeDateAndTime(selected, range.endAt) };
    case "startTime":
      return { ...range, startAt: mergeDateAndTime(range.startAt, selected) };
    case "endTime":
      return { ...range, endAt: mergeDateAndTime(range.endAt, selected) };
  }
}

/**
 * The catalog key naming a range field, for the picker sheet's accessible
 * name. The sheet renders a bare `<input>` on web with no visible label of its
 * own, so without this a screen reader cannot tell which end of the range is
 * being edited.
 */
export function rangeFieldLabelKey(field: RangeField): string {
  switch (field) {
    case "startDate":
      return "cal.edit.fieldStartDate";
    case "endDate":
      return "cal.edit.fieldEndDate";
    case "startTime":
      return "cal.edit.fieldStart";
    case "endTime":
      return "cal.edit.fieldEnd";
  }
}

/** The end day falls before the start day — invalid whatever the times say. */
export function isDateRangeInvalid(range: DateRange): boolean {
  return startOfDay(range.endAt) < startOfDay(range.startAt);
}

/**
 * A timed event that ends at or before it starts. All-day events carry
 * synthetic 00:00/23:59 times, so only `isDateRangeInvalid` applies to them.
 */
export function isTimeRangeInvalid(range: DateRange, allDay: boolean): boolean {
  if (allDay) return false;
  return range.endAt.getTime() <= range.startAt.getTime();
}

/** Der Kalendertag von `instant` in `timeZone`, dort um `time` (`HH:mm`). */
function atTimeOfDay(instant: Date, time: string, timeZone: string): Date {
  return floatingToInstant(
    new Date(`${zonedDateKey(instant, timeZone)}T${time}:00.000Z`),
    timeZone,
  );
}

/**
 * Widens a range to whole days **in `timeZone`** (the event's own zone,
 * `events.timezone`), not in the reader's device zone (ADR-033/034).
 *
 * - Saving an unchanged all-day event from any device zone yields bit-for-bit
 *   the same instants: the day is read in `timeZone`, so the reader's zone
 *   never enters the calculation.
 * - The end stays 23:59, not 23:59:59.999, because `spans.ts` relies on it.
 * - In a midnight DST gap `floatingToInstant` picks the later instant, as
 *   `zonedDayBounds` does.
 */
export function toAllDayRange(range: DateRange, timeZone: string): DateRange {
  return {
    startAt: atTimeOfDay(range.startAt, "00:00", timeZone),
    endAt: atTimeOfDay(range.endAt, "23:59", timeZone),
  };
}

/**
 * Die Uhrzeiten, mit denen ein ganztägiger Termin zu einem mit Uhrzeit wird:
 * 09:00 am ersten und 10:00 am letzten Tag. Beide Tage kommen aus der Zone des
 * Termins — für einen Leser in einer anderen Zone endet der ganze Tag oft schon
 * am nächsten Kalendertag, und lokale Getter machten daraus zwei Tage.
 */
export function toTimedRange(range: DateRange, timeZone: string): DateRange {
  return {
    startAt: atTimeOfDay(range.startAt, "09:00", timeZone),
    endAt: atTimeOfDay(range.endAt, "10:00", timeZone),
  };
}

/** True when the range covers more than the one calendar day it starts on. */
export function isMultiDay(range: DateRange): boolean {
  return differenceInCalendarDays(range.endAt, range.startAt) > 0;
}
