import { format, parseISO } from "date-fns";

import { homeClock } from "@/features/calendar/homeTime";
import { HOME_TIME_ZONE } from "@/features/calendar/homeTimeZone";
import { zonedDateKey } from "@/features/calendar/timezone";

import { formatFieldDate } from "./formatFieldDate";

/**
 * Der Tag steht nur davor, wenn hier und zu Hause verschiedene Tage sind. Er
 * kommt als Schlüssel herein: Ein lokales `Date` mit der deutschen Uhrzeit
 * kann in eine Lücke der Gerätezone fallen.
 */
function withDay(dayKey: string, otherDayKey: string, clock: string, lang: "de" | "en"): string {
  if (dayKey === otherDayKey) return clock;
  const day = parseISO(dayKey);
  // `day` als „heute": im Feld steht dann der Wochentag statt des Jahres.
  return `${formatFieldDate(day, day, lang)}, ${clock}`;
}

/** Die Uhrzeit zu Hause, für jemanden, der gerade woanders ist. */
export function homeTimeText(instant: Date, lang: "de" | "en"): string {
  return withDay(
    zonedDateKey(instant, HOME_TIME_ZONE),
    format(instant, "yyyy-MM-dd"),
    homeClock(instant),
    lang,
  );
}

/** Das Gegenstück zu `homeTimeText`: die Uhrzeit hier am Gerät. */
export function hereTimeText(instant: Date, lang: "de" | "en"): string {
  return withDay(
    format(instant, "yyyy-MM-dd"),
    zonedDateKey(instant, HOME_TIME_ZONE),
    format(instant, "HH:mm"),
    lang,
  );
}
