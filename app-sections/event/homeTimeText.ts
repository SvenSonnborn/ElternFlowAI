import { format, parseISO } from "date-fns";

import { homeClock } from "@/features/calendar/homeTime";
import { HOME_TIME_ZONE } from "@/features/calendar/homeTimeZone";
import { zonedDateKey } from "@/features/calendar/timezone";

import { formatFieldDate } from "./formatFieldDate";

/** Ist zu Hause an diesem Zeitpunkt ein anderer Tag als hier am Gerät? */
function onOtherDay(instant: Date): boolean {
  return zonedDateKey(instant, HOME_TIME_ZONE) !== format(instant, "yyyy-MM-dd");
}

/**
 * Der Tag kommt als Schlüssel herein: Ein lokales `Date` mit der deutschen
 * Uhrzeit kann in eine Lücke der Gerätezone fallen.
 */
function withDay(dayKey: string, showDay: boolean, clock: string, lang: "de" | "en"): string {
  if (!showDay) return clock;
  const day = parseISO(dayKey);
  // `day` als „heute": im Feld steht dann der Wochentag statt des Jahres.
  return `${formatFieldDate(day, day, lang)}, ${clock}`;
}

function atHome(instant: Date, showDay: boolean, lang: "de" | "en"): string {
  return withDay(zonedDateKey(instant, HOME_TIME_ZONE), showDay, homeClock(instant), lang);
}

/** Die Uhrzeit zu Hause, für jemanden, der gerade woanders ist. Mit Tag nur, wenn er abweicht. */
export function homeTimeText(instant: Date, lang: "de" | "en"): string {
  return atHome(instant, onOtherDay(instant), lang);
}

/**
 * Beginn und Ende zu Hause. Weicht an einem der beiden der Tag ab, steht er an
 * beiden: Ein Ende ohne Tag läse sich als der Tag des Beginns.
 */
export function homeRangeText(
  startAt: Date,
  endAt: Date,
  lang: "de" | "en",
): { from: string; to: string } {
  const showDay = onOtherDay(startAt) || onOtherDay(endAt);
  return { from: atHome(startAt, showDay, lang), to: atHome(endAt, showDay, lang) };
}

/** Das Gegenstück zu `homeTimeText`: die Uhrzeit hier am Gerät. */
export function hereTimeText(instant: Date, lang: "de" | "en"): string {
  return withDay(
    format(instant, "yyyy-MM-dd"),
    onOtherDay(instant),
    format(instant, "HH:mm"),
    lang,
  );
}
