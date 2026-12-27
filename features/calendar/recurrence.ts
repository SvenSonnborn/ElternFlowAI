import { addDays, format, parseISO } from "date-fns";

import type { Database } from "@/features/supabase/database.types";

import type { EventWithRelations } from "./expand";

import { allOccurrences, nextOccurrenceAfter } from "./rrule";
import { ruleOf, sameRule } from "./rule";
import {
  floatingToInstant,
  instantToFloating,
  mergeDateAndTimeOfDay,
  zonedDateKey,
  zonedDayBounds,
  zonedIsoWeekday,
} from "./timezone";

type EventRow = Database["public"]["Tables"]["events"]["Row"];

export type EditScope = "this" | "forward" | "all";

export interface EventChanges {
  title: string;
  start_at: string;
  end_at: string;
  location: string | null;
  description: string | null;
  /**
   * Eine Einheit mit `start_at`/`end_at`: Wer die Zeiten von einer Seite nimmt
   * (Formular, Serie, fremde Fassung), nimmt auch diesen Wert von dort.
   */
  all_day: boolean;
}

/**
 * A series-level rule change. Separate from `EventChanges` because the latter
 * doubles as the per-occurrence override JSON, where rrule columns have no
 * meaning — a single occurrence cannot carry a recurrence rule.
 *
 * All five columns travel together so the write is total: partial updates could
 * leave a count and an until set at once, which the DB rejects
 * (`events_rrule_count_xor_until`).
 */
export interface RecurrenceChanges {
  rrule_freq: EventRow["rrule_freq"];
  rrule_interval: number;
  rrule_byweekday: number[] | null;
  rrule_count: number | null;
  rrule_until: string | null;
}

/**
 * Die Schreib-Operationen, aus denen `applyEditScope`/`applyDeleteScope` einen
 * Scope zusammensetzen. Seit Block 7 gibt es genau eine Implementierung, den
 * aufzeichnenden `createRecordingEventOps` (`eventChange.ts`): Die Ops
 * schreiben nichts mehr selbst, sondern werden zu Schritten für
 * `apply_event_change`, die alle in einer Transaktion laufen (Spec §5.4).
 */
export interface EventOps {
  /** `occurrenceKey` ist die Zeile in `event_exceptions.occurrence_date` (ADR-034). */
  cancelOccurrence: (eventId: string, occurrenceKey: string) => Promise<void>;
  modifyOccurrence: (
    eventId: string,
    occurrenceKey: string,
    override: Partial<EventChanges>,
  ) => Promise<void>;
  deleteMaster: (eventId: string) => Promise<void>;
  /**
   * Ohne eigenen Versions-Stempel: Das Compare-and-Swap, für das er da war
   * (ADR-031, ADR-037), prüft seit Block 7 `apply_event_change` gegen die
   * `baseVersion` des Formulars — in derselben Transaktion wie das Schreiben,
   * das Fenster zwischen Lesen und Schreiben gibt es also nicht mehr.
   */
  updateMaster: (
    eventId: string,
    changes: EventChanges,
    recurrence?: RecurrenceChanges,
  ) => Promise<void>;
  deleteAllExceptions: (eventId: string) => Promise<void>;
  /** `untilIso` ist ein **Instant**, kein Datumsstring — siehe `endOfDayInstant`. */
  setRruleUntil: (eventId: string, untilIso: string) => Promise<void>;
  setRruleCount: (eventId: string, count: number) => Promise<void>;
  deleteExceptionsFromDate: (eventId: string, fromDateInclusive: string) => Promise<void>;
  /** Ohne `byweekday` behält die neue Serie die Wochentage von `master`. */
  insertSplitEvent: (
    master: EventRow,
    changes: EventChanges,
    rruleCount: number | null,
    byweekday?: number[],
  ) => Promise<void>;
}

export interface ApplyDeleteScopeArgs {
  ops: EventOps;
  scope: EditScope;
  eventId: string;
  /** Der Schlüssel der Occurrence, von der aus gelöscht wird (ADR-034). */
  occurrenceKey: string;
  isRecurring: boolean;
  master: EventRow;
}

export interface ApplyEditScopeArgs {
  ops: EventOps;
  scope: EditScope;
  eventId: string;
  /** Der Schlüssel der bearbeiteten Occurrence (ADR-034). */
  occurrenceKey: string;
  isRecurring: boolean;
  /** Mit Exceptions: Ein neuer Starttag kann sie kosten (`applyEditScope`). */
  master: EventRow & Pick<EventWithRelations, "event_exceptions">;
  changes: EventChanges;
  /**
   * Set only when the user edited the series rule. A rule change redefines the
   * whole series, so it is applied on the "all" path — the edit form forces
   * that scope whenever this is present.
   */
  recurrence?: RecurrenceChanges | null;
  /**
   * Die Werte der neuen Serie bei „dieser und folgende" auf einer Occurrence
   * **mit Override** (Spec 2026-12-08, Nr. 7), verankert am Regel-Tag von
   * `occurrenceKey` (so liefert sie `seriesChanges`). `changes` trägt dort den
   * Override der Occurrence; ohne `tailChanges` startete die neue Serie bei
   * dessen Datum und Uhrzeit statt bei der Regel. `applyEditScope` schiebt
   * sie selbst auf den nächsten Regel-Termin; an welchen Tagen der liegt, sagt
   * `tailFollowsDay`. Nie zusammen mit `recurrence`.
   */
  tailChanges?: EventChanges | null;
  /**
   * Nur mit `tailChanges`: Der Nutzer hat in diesem Formular den Starttag
   * geändert, die Folgetermine machen den Schritt mit wie ohne Override. Aus den
   * Daten lässt sich das nicht ablesen: Lag der Override schon vorher auf einem
   * anderen Tag, weicht `changes.start_at` genauso vom Schlüssel ab.
   */
  tailFollowsDay?: boolean;
}

function dayBefore(occurrenceKey: string): string {
  return format(addDays(parseISO(occurrenceKey), -1), "yyyy-MM-dd");
}

/**
 * Das Ende des Tages `isoDate` **in der Zone des Termins**, als ISO-Instant.
 *
 * `setRruleUntil` schrieb früher den nackten Datumsstring in eine
 * `timestamptz`-Spalte; Postgres castet ihn in der Session-Zone (UTC) zu
 * Mitternacht. Seit die Regel in Wandzeit ausgewertet wird (ADR-033), schnitte
 * das die Serie um 02:00 Ortszeit statt am Tagesende — bei einer täglichen
 * Serie verschwände das Vorkommen des Cutoff-Tages.
 */
function endOfDayInstant(isoDate: string, timeZone: string): string {
  const bounds = zonedDayBounds(isoDate, timeZone);
  // Hier wird bewusst geworfen statt zurückgefallen — anders als in
  // `eventLookupWindow`, das denselben Schlüssel bei ungültiger Eingabe (falsch
  // geformt oder ein Kalenderüberlauf, PR #122) auf sein Standardfenster
  // abbildet: Ein aus Müll abgeleitetes `until` kürzte
  // eine Serie still am falschen Datum, und das ist die Schadensklasse, gegen
  // die dieser ganze Block antritt. Vor ADR-035 warf die Rechnung an dieser
  // Stelle ebenfalls, nur mit einer nichtssagenden Meldung aus `Intl`.
  if (!bounds) throw new RangeError(`endOfDayInstant: kein Datumsschlüssel — "${isoDate}"`);
  return bounds.end.toISOString();
}

/**
 * How many occurrences of a series fall strictly before `occurrenceKey`.
 *
 * iCal COUNT is relative to dtstart, so a bounded series cannot be truncated by
 * writing an UNTIL (the DB even forbids it — `events_rrule_count_xor_until`).
 * Splitting one means re-deriving both halves: the head keeps what it has
 * already consumed, the tail gets `count - consumed`.
 *
 * Occurrences are compared as `yyyy-MM-dd` keys **in the event's own zone**
 * (`zonedDateKey(d, master.timezone)`), not the caller's local zone — that is
 * exactly how `expand.ts` derives the `occurrenceKey` this function receives
 * (`zonedDateKey(occurrenceStart, row.timezone)`, ADR-034). A local-getter
 * comparison compares two different date spaces the moment the reader's
 * device zone differs from the event's: an occurrence near local midnight in
 * one of the two zones could be counted as consumed on one device and not on
 * another, purely because of where the phone is set.
 */
function consumedBefore(master: EventRow, occurrenceKey: string): number {
  if (!master.rrule_freq) return 0;
  // `allOccurrences` ist hier sicher: nur für begrenzte Serien aufgerufen.
  return allOccurrences(master).filter((d) => zonedDateKey(d, master.timezone) < occurrenceKey)
    .length;
}

export async function applyDeleteScope(args: ApplyDeleteScopeArgs): Promise<void> {
  const { ops, scope, eventId, occurrenceKey, isRecurring, master } = args;

  if (scope === "this") {
    if (isRecurring) {
      await ops.cancelOccurrence(eventId, occurrenceKey);
      return;
    }
    await ops.deleteMaster(eventId);
    return;
  }

  if (scope === "forward" && isRecurring) {
    if (master.rrule_count != null) {
      const consumed = consumedBefore(master, occurrenceKey);
      if (consumed === 0) {
        await ops.deleteMaster(eventId);
        return;
      }
      await ops.setRruleCount(eventId, consumed);
      await ops.deleteExceptionsFromDate(eventId, occurrenceKey);
      return;
    }
    const cutoff = dayBefore(occurrenceKey);
    if (cutoff < zonedDateKey(new Date(master.start_at), master.timezone)) {
      await ops.deleteMaster(eventId);
      return;
    }
    await ops.setRruleUntil(eventId, endOfDayInstant(cutoff, master.timezone));
    await ops.deleteExceptionsFromDate(eventId, occurrenceKey);
    return;
  }

  // scope === "all" (or "forward" on a non-recurring event — same outcome)
  await ops.deleteMaster(eventId);
}

/**
 * Ob das Speichern die Regel wirklich ändert — ein unverändert zurückgeschickter
 * Rhythmus soll die Exceptions der Serie nicht löschen. Der Vergleich selbst
 * liegt in `rule.ts`: derselbe, mit dem der Konflikt-Dialog eine fremde
 * Regeländerung erkennt (ADR-038).
 */
function ruleDiffers(master: EventRow, next: RecurrenceChanges): boolean {
  return !sameRule(ruleOf(master), ruleOf(next));
}

/**
 * `changes`, so umgeschrieben, dass der **Serienanker stehen bleibt**.
 *
 * `events.start_at` ist doppelt belegt: Startzeit des Termins *und* `dtstart`
 * der Serie (`buildFloatingRule` in `rrule.ts`). Das Bearbeiten-Formular hydriert aus
 * der angetippten Occurrence, `changes.start_at` trägt also deren Datum.
 * Unbedingt geschrieben, wandert `dtstart` dorthin, und jedes Vorkommen davor
 * fällt aus `rule.between()` — serverseitig, ohne Fehler oder Meldung.
 * Nachgemessen: eine Serie ab 01.06., bearbeitet am 03.08., verliert 9 von 14
 * Vorkommen. Trägt sie ein `rrule_count`, verschiebt sich zusätzlich das ganze
 * Zählfenster, weil COUNT relativ zu `dtstart` läuft.
 *
 * Übernommen wird deshalb nur die **Tageszeit**; das Datum bleibt das des
 * Masters, die Dauer kommt aus der Eingabe. Das ist Zeile für Zeile, was
 * `applyOptimisticChanges` (`optimisticEvents.ts`) für die Anzeige längst tut —
 * Anzeige und Schreibpfad sagen damit dasselbe, was sie vorher nicht taten.
 *
 * Zwei bewusste Grenzen (ADR-032):
 *
 * - Eine **Datumsänderung** unter Scope „alle" wird verworfen. Eine Angabe
 *   stumm fallen zu lassen ist ungleich billiger als stumm neun Vorkommen zu
 *   löschen, und die Anzeige verspricht das Verworfene ohnehin schon. Das
 *   Bearbeiten-Formular sagt es vor dem Speichern (`cal.edit.dateStaysForAll`).
 * - Wird eine Serie zum **Einzeltermin** (`recurrence.rrule_freq === null`),
 *   wendet der `recurrence`-Zweig in `applyEditScope` diese Funktion gar nicht
 *   erst an — die Eingabe gilt literal, landet also auf dem Datum der
 *   bearbeiteten Occurrence. Ohne Regel gibt es kein `dtstart` mehr zu
 *   schützen, verloren gehen kann also nichts; `isRecurring` allein reicht
 *   dafür nicht, weil es den Master *vor* dem Schreiben beschreibt und bei
 *   „Keine Wiederholung" noch `true` ist.
 *
 * `events` trägt eine eigene Zone (`events.timezone`, ADR-033), und seit
 * ADR-034 rechnet auch dieser Schreibpfad darin statt mit lokalen Gettern
 * (der Zone des **Lesers**): `mergeDateAndTimeOfDay` ([timezone.ts](./timezone.ts))
 * übernimmt Datum und Tageszeit im Floating-Raum von `master.timezone`. Ohne
 * das verschöbe ein reines Öffnen-und-Speichern mit Scope „alle" von einem
 * Gerät, dessen Zone von `events.timezone` abweicht, die ganze Serie
 * dauerhaft um eine Stunde — genau der Fehler, den derselbe Helfer für
 * `applyOptimisticChanges` (`optimisticEvents.ts`) auf der Anzeigeseite und
 * `recurrenceToRrule` (`createMutation.ts`) für den Wochentag behebt.
 *
 * Die **Dauer** zwischen `changes.start_at` und `changes.end_at` muss aus
 * demselben Grund in Wandzeit gerechnet werden, nicht absolut (Befund D,
 * PR #121): Der Start wird über `mergeDateAndTimeOfDay` korrekt in
 * `master.timezone` verankert, eine absolute Millisekunden-Differenz kennt
 * diese Zone aber nicht. Überquert die **bearbeitete** Spanne eine
 * Zeitumstellung, die verankerte Spanne (an einem meist ganz anderen Datum)
 * aber nicht — oder umgekehrt —, weichen Wandzeit- und absolute Dauer um den
 * DST-Offset voneinander ab, und eine absolute Addition auf den Anker
 * verschiebt die vom Nutzer gewählte End-Uhrzeit. Dasselbe Muster wie
 * `floatingDurationMs` in [expand.ts](./expand.ts) (ADR-033), dort für die
 * Occurrence-Dauer bereits gelöst.
 */
function anchoredChanges(master: EventRow, changes: EventChanges): EventChanges {
  return anchorChangesToDate(new Date(master.start_at), changes, master.timezone);
}

/**
 * Der Körper von `anchoredChanges` mit frei wählbarem Datum: Tageszeit und
 * Wandzeit-Dauer aus `changes`, das Datum aus `dateSource`, beides in
 * `timeZone`. Warum in Wandzeit und nicht absolut, steht an `anchoredChanges`.
 * `seriesChanges` (`app-sections/event/seriesChanges.ts`) verankert damit eine
 * geänderte Uhrzeit am Tag der Regel-Occurrence statt am Master (Spec
 * 2026-11-19, B5). `applyOptimisticChanges` rechnet die Anzeige damit, damit
 * sie dem Gespeicherten auch über eine Zeitumstellung hinweg gleicht.
 */
export function anchorChangesToDate(
  dateSource: Date,
  changes: EventChanges,
  timeZone: string,
): EventChanges {
  const newStart = new Date(changes.start_at);
  const newEnd = new Date(changes.end_at);
  const start = mergeDateAndTimeOfDay(dateSource, newStart, timeZone);
  const floatingDurationMs =
    instantToFloating(newEnd, timeZone).getTime() - instantToFloating(newStart, timeZone).getTime();
  const end = floatingToInstant(
    new Date(instantToFloating(start, timeZone).getTime() + floatingDurationMs),
    timeZone,
  );
  return {
    ...changes,
    start_at: start.toISOString(),
    end_at: end.toISOString(),
  };
}

/**
 * Die Regel der Serie ab der bearbeiteten Occurrence, wenn sie deren Starttag
 * `start` mitmacht. `dtstart` allein genügt dafür nicht:
 *
 * - **Der Wochentag wandert mit**, wenn die Regel genau einen hat. `rrule`
 *   überspränge sonst den Start, der nicht zu `rrule_byweekday` passt, und der
 *   bearbeitete Termin verschwände.
 * - **Aus `rrule_until` wird eine Anzahl**, wenn der neue Tag kein Tag der alten
 *   Serie ist: so viele Termine, wie die alte Regel ab hier noch hatte. Das Ende
 *   passt nur zu den alten Tagen; geerbt ließe es hinten einen Termin wegfallen
 *   oder dazukommen, und ein Termin hinter dem Ende verschwände ganz. Liegt der
 *   neue Tag schon in der Serie, passt das Ende weiter und bleibt: Dahinter
 *   liegt, was mit „ab hier löschen“ weg ist oder einer Folgeserie gehört, und
 *   eine Anzahl liefe dort hinein.
 *
 * `byweekday` fehlt, solange der Wochentag des Masters gilt; `untilAsCount` ist
 * null, solange sein Ende gilt, und zählt die bearbeitete Occurrence mit.
 */
function ruleOnNewDay(
  master: EventRow,
  occurrenceKey: string,
  start: Date,
): { byweekday: number[] | undefined; untilAsCount: number | null } {
  const newDay = zonedDateKey(start, master.timezone);
  const weekday = zonedIsoWeekday(start, master.timezone);
  const byweekday =
    master.rrule_byweekday?.length === 1 && master.rrule_byweekday[0] !== weekday
      ? [weekday]
      : undefined;
  const daysUntilEnd =
    newDay !== occurrenceKey && master.rrule_until !== null
      ? allOccurrences(master).map((d) => zonedDateKey(d, master.timezone))
      : null;
  const untilAsCount =
    daysUntilEnd && !daysUntilEnd.includes(newDay)
      ? daysUntilEnd.filter((day) => day >= occurrenceKey).length
      : null;
  return { byweekday, untilAsCount };
}

/** Ob die Regel von `row` am Tag `day` (Zone des Termins) einen Termin erzeugt. */
function occursOn(row: EventRow, day: string): boolean {
  const next = nextOccurrenceAfter(row, dayBefore(day));
  return next !== null && zonedDateKey(next, row.timezone) === day;
}

/**
 * Wendet eine Bearbeitung im gewählten Umfang an. „dieser und folgende"
 * schneidet die Serie an `occurrenceKey`, und die neue beginnt mit der
 * bearbeiteten Occurrence. Ist deren Starttag geändert, macht die neue Serie ihn
 * mit (`ruleOnNewDay`). Ab der ersten Occurrence schreibt das die Regel der
 * ganzen Serie um, und ihre Exceptions fallen, weil sie an den alten Tagen
 * hängen. Bleibt die Regel, bleiben auch sie, solange die verschobene Serie
 * jeden ihrer späteren Tage noch erzeugt (täglich ja, monatlich vom 1. auf den
 * 3. nicht) und keine am neuen Tag liegt, wo sie den bearbeiteten Termin selbst
 * träfe. Sonst fallen alle: Eine einzelne löschen kann `apply_event_change`
 * nicht. Bleibt auch der Tag und die erste Occurrence trägt selbst eine
 * Exception, bekommt sie die Formularwerte zusätzlich per `modifyOccurrence`.
 *
 * Trägt die Occurrence einen Override (`tailChanges` gesetzt, Spec 2026-12-08,
 * Nr. 7), endet die alte Serie *mit* ihr, die neue beginnt am nächsten
 * Regel-Termin (`nextOccurrenceAfter`), falls es noch einen gibt, und die
 * Occurrence behält die Formularwerte per `modifyOccurrence`. Mit
 * `tailFollowsDay` ist das der nächste Termin nach dem neuen Tag in der
 * mitgewanderten Regel.
 *
 * Denselben Weg geht eine Occurrence ohne Override, wenn ihr Tag geändert ist
 * und die Regel **mehrere Wochentage** hat: Ein verschobener Termin sagt nichts
 * über die anderen Tage, deshalb wandert hier nie etwas mit. Das gilt auch, wenn
 * der neue Tag zur Regel passt — Freitag auf Donnerstag brächte als `dtstart`
 * den alten Freitag gleich wieder mit. Das sind höchstens vier Schritte, und es
 * gibt keine `updateMaster`-Abkürzung für die erste Occurrence: Ihr Override
 * oder ihr Tag flösse sonst in die ganze Serie.
 */
export async function applyEditScope(args: ApplyEditScopeArgs): Promise<void> {
  const { ops, scope, eventId, occurrenceKey, isRecurring, master, changes, recurrence } = args;
  const newStart = new Date(changes.start_at);
  const newDay = zonedDateKey(newStart, master.timezone);
  const manyWeekdays = (master.rrule_byweekday?.length ?? 0) > 1;
  const tailChanges =
    args.tailChanges ?? (newDay !== occurrenceKey && manyWeekdays ? changes : null);

  if (recurrence) {
    // Exceptions are keyed by the occurrence dates the *old* rule produced, so a
    // real rule change clears them — before the rule moves, not after. Die
    // Reihenfolge stammt aus der Zeit getrennter Aufrufe, als ein Abbruch
    // dazwischen sonst eine neue Regel mit alten Exceptions hinterlassen hätte.
    // Seit Block 7 laufen beide Schritte in einer Transaktion
    // (`apply_event_change`), halb geschrieben bleibt also nichts mehr; die
    // Reihenfolge bleibt, weil sie die Absicht lesbar macht.
    if (ruleDiffers(master, recurrence)) {
      await ops.deleteAllExceptions(eventId);
    }
    // Derselbe Anker wie unten: Dass die Serie ohnehin neu definiert wird,
    // rettet die Vorkommen vor der bearbeiteten Occurrence nicht — sie
    // verschwinden mit dem wandernden `dtstart` genauso. Ausnahme: `isRecurring`
    // beschreibt den Master *vor* diesem Schreiben und ist bei „Keine
    // Wiederholung" noch true, obwohl `recurrence.rrule_freq` bereits null ist.
    // Ohne Regel gibt es kein `dtstart` mehr zu schützen, also gilt die
    // Eingabe literal (ADR-032 Decision 3).
    await ops.updateMaster(
      eventId,
      isRecurring && recurrence.rrule_freq !== null ? anchoredChanges(master, changes) : changes,
      recurrence,
    );
    return;
  }

  if (scope === "this") {
    if (isRecurring) {
      await ops.modifyOccurrence(eventId, occurrenceKey, changes);
      return;
    }
    await ops.updateMaster(eventId, changes);
    return;
  }

  if (scope === "forward" && isRecurring && tailChanges) {
    const consumed = master.rrule_count != null ? consumedBefore(master, occurrenceKey) : 0;
    const moved =
      args.tailFollowsDay && !manyWeekdays ? ruleOnNewDay(master, occurrenceKey, newStart) : null;
    // Wie viele Termine die Serie ab hier noch hat, die Occurrence mitgezählt.
    const remaining =
      master.rrule_count != null ? master.rrule_count - consumed : (moved?.untilAsCount ?? null);
    const next = moved
      ? nextOccurrenceAfter(
          {
            ...master,
            start_at: changes.start_at,
            rrule_byweekday: moved.byweekday ?? master.rrule_byweekday,
            rrule_count: remaining,
            rrule_until: remaining === null ? master.rrule_until : null,
          },
          newDay,
        )
      : nextOccurrenceAfter(master, occurrenceKey);
    if (next) {
      const tail = anchorChangesToDate(next, tailChanges, master.timezone);
      const tailCount = remaining === null ? null : remaining - 1;
      await ops.insertSplitEvent(master, tail, tailCount, moved?.byweekday);
    }
    if (master.rrule_count != null) await ops.setRruleCount(eventId, consumed + 1);
    else await ops.setRruleUntil(eventId, endOfDayInstant(occurrenceKey, master.timezone));
    await ops.deleteExceptionsFromDate(eventId, occurrenceKey);
    await ops.modifyOccurrence(eventId, occurrenceKey, changes);
    return;
  }

  if (scope === "forward" && isRecurring) {
    const { byweekday, untilAsCount } = ruleOnNewDay(master, occurrenceKey, newStart);
    const updateWholeSeries = async () => {
      if (!byweekday && untilAsCount === null) {
        const exceptionDays = (master.event_exceptions ?? []).map((ex) => ex.occurrence_date);
        const onNewDay = exceptionDays.includes(newDay);
        const moved = { ...master, start_at: changes.start_at };
        if (
          newDay !== occurrenceKey &&
          (onNewDay || exceptionDays.some((day) => day > newDay && !occursOn(moved, day)))
        ) {
          await ops.deleteAllExceptions(eventId);
        }
        await ops.updateMaster(eventId, changes);
        // Ein fremder Override aus der Zeit, in der das Formular offen war,
        // verdeckte hier sonst die eigene Fassung.
        if (newDay === occurrenceKey && onNewDay) {
          await ops.modifyOccurrence(eventId, occurrenceKey, changes);
        }
        return;
      }
      await ops.deleteAllExceptions(eventId);
      await ops.updateMaster(eventId, changes, {
        rrule_freq: master.rrule_freq,
        rrule_interval: master.rrule_interval,
        rrule_byweekday: byweekday ?? master.rrule_byweekday,
        rrule_count: untilAsCount ?? master.rrule_count,
        // Hatte die Serie ein Enddatum, steht es jetzt in `untilAsCount`.
        rrule_until: null,
      });
    };
    if (master.rrule_count != null) {
      const consumed = consumedBefore(master, occurrenceKey);
      if (consumed === 0) {
        await updateWholeSeries();
        return;
      }
      const remaining = master.rrule_count - consumed;
      // Create the tail before shortening the head. Das war Schadensbegrenzung,
      // solange die Schritte getrennte Aufrufe waren: Scheiterte der Insert nach
      // dem Kürzen, waren die Vorkommen ab dem Schnitt verloren. Seit Block 7
      // läuft alles in einer Transaktion, und `insert_split_event` liest den
      // Master, wie der Server ihn vor allen Schritten gesperrt hat — die
      // Reihenfolge ändert am Ergebnis nichts mehr und bleibt der Lesbarkeit
      // wegen.
      // remaining === 0 → the cutoff sits past the end of the series, so there
      // is nothing left to carry over into a split event.
      if (remaining > 0) {
        await ops.insertSplitEvent(master, changes, remaining, byweekday);
      }
      await ops.setRruleCount(eventId, consumed);
      await ops.deleteExceptionsFromDate(eventId, occurrenceKey);
      return;
    }
    const cutoff = dayBefore(occurrenceKey);
    if (cutoff < zonedDateKey(new Date(master.start_at), master.timezone)) {
      await updateWholeSeries();
      return;
    }
    // Tail first — wie im Zählpfad oben.
    await ops.insertSplitEvent(master, changes, untilAsCount, byweekday);
    await ops.setRruleUntil(eventId, endOfDayInstant(cutoff, master.timezone));
    await ops.deleteExceptionsFromDate(eventId, occurrenceKey);
    return;
  }

  // scope === "all" (or "forward" on a non-recurring event — same outcome).
  // Der Anker greift nur bei einer Serie; beim Einzeltermin verschiebt eine
  // Datumsänderung den Termin tatsächlich (siehe `anchoredChanges`). Auf
  // `isRecurring` allein zu prüfen genügt: „forward" auf einer Serie kehrt in
  // jedem seiner Zweige oben zurück und erreicht diese Zeile nie.
  await ops.updateMaster(eventId, isRecurring ? anchoredChanges(master, changes) : changes);
}
