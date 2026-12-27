import type { CalendarOccurrence } from "@/features/calendar";

import { zonedDateKey } from "@/features/calendar/timezone";

/** Wem ein Termin gehört; beide `null` heißt familienweit. */
export interface ConflictPerson {
  childId: string | null;
  parentId: string | null;
}

/**
 * Die Kollisionsprüfung für Anlegen und Bearbeiten — eine Funktion für beide
 * Formulare, damit die Regel nicht zweimal gepflegt wird (Spec „stille
 * Fehler", C: keine doppelte Konfliktlogik).
 *
 * Kollision heißt: echte Überlappung (sich berührende Kanten zählen nicht) und
 * dieselbe Person. Die `null`-Wächter sind Absicht: Ein familienweiter Termin
 * kollidiert mit jedem, und ein bloßes `o.childId === person.childId` hielte
 * zwei `null` für „gleiche Person" — ein Elternteil-Termin kollidierte dann
 * mit jedem Kind-Termin.
 *
 * `self` schließt genau eine Occurrence aus (`eventId` **und** `occurrenceKey`):
 * Beim Bearbeiten ist der Termin sonst sein eigener Konflikt, die
 * Geschwister-Occurrences derselben Serie bleiben aber echte Treffer.
 */
export function findConflicts(
  occurrences: readonly CalendarOccurrence[],
  checked: { startAt: Date; endAt: Date },
  person: ConflictPerson,
  self?: { eventId: string; occurrenceKey: string },
): CalendarOccurrence[] {
  const familyWide = person.childId === null && person.parentId === null;
  return occurrences.filter((o) => {
    if (self && o.eventId === self.eventId && o.occurrenceKey === self.occurrenceKey) return false;
    const samePerson =
      familyWide ||
      (o.childId === null && o.parentId === null) ||
      (person.childId !== null && o.childId === person.childId) ||
      (person.parentId !== null && o.parentId === person.parentId);
    return (
      samePerson &&
      o.startAt.getTime() < checked.endAt.getTime() &&
      checked.startAt.getTime() < o.endAt.getTime()
    );
  });
}

/**
 * Die Folgetermine einer Serie, die mit einem anderen Termin kollidieren.
 * `series` ist die Vorschau (`previewSeries`), nicht das Gespeicherte.
 *
 * Nur Termine **nach** `firstKey`: Den ersten bzw. bearbeiteten prüft
 * `findConflicts` mit den Zeiten aus dem Formular. Die Occurrences derselben
 * Serie fallen hier ganz heraus, anders als dort: In `occurrences` stehen sie
 * noch mit den alten Zeiten, die Vorschau träfe also auf sich selbst.
 */
export function findSeriesConflicts(
  series: readonly CalendarOccurrence[],
  occurrences: readonly CalendarOccurrence[],
  person: ConflictPerson,
  firstKey: string,
): CalendarOccurrence[] {
  const others = occurrences.filter((o) => o.eventId !== series[0]?.eventId);
  return series.filter(
    (o) => o.occurrenceKey > firstKey && findConflicts(others, o, person).length > 0,
  );
}

/**
 * Die Beginne aller Termine, die der Serientext der Warnung zählt; leer heißt, es
 * bleibt beim Text mit Titel und Uhrzeit. Der gilt, solange der Termin im Formular
 * selbst kollidiert und kein anderer betroffen ist. Kollidiert an seinem Tag
 * nur ein Folgetermin (zu einer anderen Uhrzeit), gäbe es diesen Text nicht, und
 * die Kollision bliebe ohne Hinweis.
 *
 * `findConflicts` prüft das Datum im Formular, auch wenn die Serie dort gar nicht
 * oder schon mit einem Folgetermin steht. Dieser Tag zählt deshalb nur mit, wenn
 * - er mit einem **anderen** Termin kollidiert, nicht bloß mit der eigenen Serie,
 * - dort nicht schon ein Folgetermin kollidiert: Auf einem neuen Tag kann das je
 *   nach Umfang derselbe Termin sein, er zählte doppelt. Sind Tag (`dayKept`) und
 *   Regel unverändert, ist es immer ein anderer, und beide zählen,
 * - er zur Serie gehört. Bei unveränderter Regel (`ruleKept`) immer: Unter „Nur
 *   diesen“ und „Diesen und alle folgenden“ findet der Termin wirklich dort statt.
 *   Sonst nur, wenn die Vorschau `series` den Tag enthält („Werktags“ ab Samstag
 *   beginnt am Montag).
 *
 * Verglichen werden Tage in der Zone des Termins.
 */
export function seriesClashStarts(input: {
  series: readonly CalendarOccurrence[];
  /** Die kollidierenden Folgetermine (`findSeriesConflicts`). */
  followers: readonly CalendarOccurrence[];
  /** Womit der Termin im Formular kollidiert (`findConflicts`). */
  conflicts: readonly CalendarOccurrence[];
  /** Beginn im Formular. */
  startAt: Date;
  ruleKept: boolean;
  /** Der Starttag im Formular ist der vom Öffnen. */
  dayKept: boolean;
}): Date[] {
  const { series, followers, conflicts, startAt, ruleKept, dayKept } = input;
  const first = followers[0];
  if (!first) return [];
  const formDay = zonedDateKey(startAt, first.timezone);
  const onFormDay = (o: CalendarOccurrence) => zonedDateKey(o.startAt, o.timezone) === formDay;
  const formClashes = conflicts.some((o) => o.eventId !== first.eventId);
  const separate = ruleKept && dayKept;
  if (formClashes && !separate && followers.every(onFormDay)) return [];

  const countsFormDay =
    formClashes &&
    (separate || (!followers.some(onFormDay) && (ruleKept || series.some(onFormDay))));
  return [...(countsFormDay ? [startAt] : []), ...followers.map((o) => o.startAt)];
}
