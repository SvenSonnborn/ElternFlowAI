/**
 * „Hier" gegen „Zuhause": für Termine, die jemand aus dem Urlaub anlegt.
 *
 * „Hier" kommt aus den lokalen `Date`-Gettern, nicht aus dem Namen der
 * Gerätezone: Verglichen werden Abstände, damit Wien oder Madrid nicht als
 * Urlaub zählen.
 */
import type { DateRange } from "./dateRange";

import { HOME_TIME_ZONE } from "./homeTimeZone";
import { floatingToInstant, instantToFloating, zoneOffsetMs } from "./timezone";

/** Geht die Uhr hier zu diesem Zeitpunkt anders als zu Hause? */
export function differsFromHome(instant: Date): boolean {
  return -instant.getTimezoneOffset() * 60_000 !== zoneOffsetMs(instant, HOME_TIME_ZONE);
}

/**
 * Januar **und** Juli, nicht nur heute: Tunis gleicht Deutschland im Winter,
 * ein dort für den Sommer angelegter Termin läge trotzdem eine Stunde daneben.
 */
export function isAwayFromHome(now: Date): boolean {
  const year = now.getFullYear();
  return [0, 6].some((month) => differsFromHome(new Date(year, month, 1, 12)));
}

/** `setUTC…` statt `Date.UTC`, siehe `zoneOffsetMs`. */
function asHomeInstant(local: Date): Date {
  const floating = new Date(0);
  floating.setUTCFullYear(local.getFullYear(), local.getMonth(), local.getDate());
  floating.setUTCHours(
    local.getHours(),
    local.getMinutes(),
    local.getSeconds(),
    local.getMilliseconds(),
  );
  return floatingToInstant(floating, HOME_TIME_ZONE);
}

/**
 * Liest die getippte Wanduhrzeit als deutsche Zeit. In der deutschen
 * Sprunglücke kann das Ende vor dem Start landen; das prüft das Formular.
 */
export function toHomeTime(range: DateRange): DateRange {
  return { startAt: asHomeInstant(range.startAt), endAt: asHomeInstant(range.endAt) };
}

/** `HH:mm` zu Hause. Als Text, weil es diese Uhrzeit am Ort nicht geben muss. */
export function homeClock(instant: Date): string {
  return instantToFloating(instant, HOME_TIME_ZONE).toISOString().slice(11, 16);
}
