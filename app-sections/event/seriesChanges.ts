import { anchorChangesToDate, type EventChanges } from "@/features/calendar/recurrence";
import { instantToFloating } from "@/features/calendar/timezone";

const DAY_MS = 86_400_000;

/**
 * Was unter Scope „Alle" in die Serie geht: nur, was der Nutzer gegenüber dem
 * geöffneten Stand geändert hat. Jedes unveränderte Feld behält den Wert des
 * Masters — mit oder ohne Regeländerung (Spec 2026-11-19, B5). Sonst trüge
 * eine per „Nur diesen" verschobene Occurrence ihren Override (Titel, Ort,
 * 18:00 am Dienstag) in die ganze Serie, nur weil jemand die Anzahl ändert.
 *
 * - `opened` ist das Formular beim Öffnen, genauso normalisiert wie `form`
 *   (ganztägig: geschnappt wie `finalRange`) — sonst zählte schon die
 *   Normalisierung als Änderung.
 * - `rule` ist die Regel-Occurrence (`initial.ruleOccurrence`): die Werte des
 *   Masters am Tag dieser Occurrence. Auf einer Occurrence ohne Override
 *   gleicht sie `opened`, und es ändert sich nichts gegenüber früher.
 *
 * Die Uhrzeit ist **eine** Einheit aus Start-Tageszeit, Wandzeit-Dauer in
 * `timeZone` und `all_day`: Ist eines davon geändert, gehen alle aus dem
 * Formular in die Serie, sonst bleiben alle bei der Regel. Einzeln übernommen
 * entstünde ein ganztägiger Termin mit Uhrzeiten oder umgekehrt. Eine reine
 * Datumsänderung zählt nicht, das Datum hält
 * `anchoredChanges` (`recurrence.ts`) ohnehin am Master fest. Eine geänderte
 * Uhrzeit wird am Tag der Regel-Occurrence verankert, nicht am Master: Dann
 * liegt `start_at` weiter auf dem `occurrenceKey`, `canApplyOptimistically`
 * bleibt wahr, und optimistische Anzeige, Konflikt-Dialog und Schreibpfad
 * lesen dasselbe `vars.changes`. Die Verankerung bleibt für den
 * Konflikt-Dialog und den Rückfall von `useUpdateEvent` wichtig; die
 * Vorausrechnung (`projectSeries`) bräuchte sie für die Anzeige nicht.
 * Über eine Zeitumstellung hinweg gilt die Ausnahme `anchorAtRuleDay`.
 *
 * `literal` (Serie wird Einzeltermin, `recurrence.rrule_freq === null`): Dann
 * verankert der Schreibpfad nichts mehr, also zählt auch das Datum, und eine
 * geänderte Zeit gilt wörtlich aus dem Formular.
 */
export function seriesChanges(input: {
  form: EventChanges;
  opened: EventChanges;
  rule: EventChanges;
  timeZone: string;
  literal: boolean;
}): EventChanges {
  const { form, opened, rule, timeZone, literal } = input;
  const pick = <K extends "title" | "location" | "description">(key: K): EventChanges[K] =>
    form[key] === opened[key] ? rule[key] : form[key];
  const times = !timeChanged(form, opened, timeZone, literal)
    ? rule
    : literal
      ? form
      : anchorAtRuleDay(form, rule, timeZone);
  return {
    title: pick("title"),
    start_at: times.start_at,
    end_at: times.end_at,
    location: pick("location"),
    description: pick("description"),
    all_day: times.all_day,
  };
}

/**
 * Fällt die gewählte Zeit am Regel-Tag in die Lücke der Sommerzeit-Umstellung
 * (02:30 am Sprungtag), schiebt `floatingToInstant` sie eine Stunde weiter, und
 * `anchoredChanges` schriebe 03:30 in die ganze Serie. Dann bleiben die
 * Formularzeiten: Die Wandzeit stimmt, nur `canApplyOptimistically` wird falsch,
 * und die Anzeige wartet auf das Laden nach dem Speichern.
 */
function anchorAtRuleDay(form: EventChanges, rule: EventChanges, timeZone: string): EventChanges {
  const anchored = anchorChangesToDate(new Date(rule.start_at), form, timeZone);
  const a = wallClock(anchored, timeZone);
  const b = wallClock(form, timeZone);
  return a.timeOfDay === b.timeOfDay && a.durationMs === b.durationMs ? anchored : form;
}

function timeChanged(
  form: EventChanges,
  opened: EventChanges,
  timeZone: string,
  literal: boolean,
): boolean {
  if (form.all_day !== opened.all_day) return true;
  if (literal) return form.start_at !== opened.start_at || form.end_at !== opened.end_at;
  const a = wallClock(form, timeZone);
  const b = wallClock(opened, timeZone);
  return a.timeOfDay !== b.timeOfDay || a.durationMs !== b.durationMs;
}

/** Start-Tageszeit und Dauer als Wandzeit in `timeZone`, ohne das Datum. */
function wallClock(changes: EventChanges, timeZone: string) {
  const start = instantToFloating(new Date(changes.start_at), timeZone).getTime();
  const end = instantToFloating(new Date(changes.end_at), timeZone).getTime();
  return { timeOfDay: start % DAY_MS, durationMs: end - start };
}
