import { format, isSameDay } from "date-fns";
import { de as deLocale, enUS as enLocale } from "date-fns/locale";
import { router, Stack, useLocalSearchParams, useNavigation } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type { EventChanges } from "@/features/calendar/recurrence";

import {
  DateTimePickerSheet,
  createSubmitLock,
  Field,
  MAX_CONFLICT_AUTO_RETRIES,
  newRequestId,
  useConflict,
  useDiscardGuard,
  useToast,
  type ConflictRow,
} from "@/app-sections/shared";
import { touchTarget } from "@/design-system";
import { useTheme } from "@/design-system/ThemeProvider";
import { Button, Text } from "@/design-system/ui";
import {
  applyRangePick,
  differingEventFields,
  EventConflictError,
  eventLookupWindow,
  expandEvents,
  isDateRangeInvalid,
  isTimeRangeInvalid,
  lostExceptions,
  mapEventError,
  occurrenceVersion,
  parseOccurrenceVersion,
  parseRecurrenceCount,
  pickOccurrence,
  pickRuleOccurrence,
  previewSeries,
  rangeFieldLabelKey,
  seriesCheckEnd,
  toAllDayRange,
  toTimedRange,
  recurrenceToRrule,
  rruleToRecurrence,
  useEvent,
  useFamilyEvents,
  useUpdateEvent,
  type CalendarOccurrence,
  type DateRange,
  type EditScope,
  type EventConflictField,
  type RangeField,
  type RecurrenceChanges,
  type RecurrenceOption,
} from "@/features/calendar";
import { zonedDateKey, zonedDayBounds, zonedIsoWeekday } from "@/features/calendar/timezone";
import { useToday } from "@/features/shared";

import { AllDaySwitch } from "./AllDaySwitch";
import { ConflictNotice } from "./ConflictNotice";
import { findConflicts, findSeriesConflicts, seriesClashStarts } from "./eventConflicts";
import { eventFormChanged } from "./eventFormChanged";
import { formatFieldDate } from "./formatFieldDate";
import { HomeTimeNotice } from "./HomeTimeNotice";
import {
  recurrenceConflictRows,
  recurrenceRowsWithoutOccurrence,
  ruleAnchor,
} from "./recurrenceConflictRows";
import { RecurrenceCountField } from "./RecurrenceCountField";
import { RecurrenceRadio } from "./RecurrenceRadio";
import { pickScope } from "./scopeDialog";
import { seriesChanges } from "./seriesChanges";

/**
 * Welcher Copy-Key welches Feld benennt — die Beschriftungen des Formulars.
 * Ohne `recurrence`: Die Regel bekommt bis zu zwei Zeilen mit eigenen
 * Beschriftungen, die `recurrenceConflictRows` baut (ADR-038).
 */
const FIELD_LABEL_KEY: Record<Exclude<EventConflictField, "recurrence">, string> = {
  title: "cal.edit.fieldTitle",
  start_at: "cal.edit.fieldStart",
  end_at: "cal.edit.fieldEnd",
  location: "cal.edit.fieldLocation",
  description: "cal.edit.fieldNotes",
};

export function EventEditScreen() {
  const { id, occ } = useLocalSearchParams<{ id?: string; occ?: string }>();
  const { t, i18n } = useTranslation();
  const { theme, nativeVars } = useTheme();
  const lang = i18n.language.startsWith("de") ? "de" : "en";
  const dateLocale = lang === "de" ? deLocale : enLocale;
  const today = useToday();

  const { data: occurrence, ruleOccurrence, row, isLoading, error } = useEvent(id ?? "", occ);
  const navigation = useNavigation();
  const { show } = useToast();
  const conflict = useConflict();
  const updateMutation = useUpdateEvent();
  // Siehe `submitLock.ts`: sperrt einen zweiten Tap auf „Speichern" während
  // der Schließanimation nach `router.back()`, in der der Button noch
  // bedienbar bleibt. `useRef` statt `useState`, damit die Sperre synchron
  // beim ersten Tap greift statt erst mit dem nächsten Render.
  const submitLock = useRef(createSubmitLock()).current;

  const [title, setTitle] = useState("");
  const [range, setRange] = useState<DateRange>(() => ({ startAt: new Date(), endAt: new Date() }));
  const [allDay, setAllDay] = useState(false);
  // Wahr, solange `range` noch die 00:00–23:59 eines ganztägig geladenen Termins
  // trägt: Dann braucht das erste Ausschalten Uhrzeiten (`onAllDayChange`).
  const [timesMissing, setTimesMissing] = useState(false);
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [recurrence, setRecurrence] = useState<RecurrenceOption>("none");
  const [countText, setCountText] = useState("");
  const [picker, setPicker] = useState<RangeField | null>(null);
  const [hydrated, setHydrated] = useState(false);
  // Invariante: `baseVersion` ist die Version, aus der der Formular-State
  // entstanden ist — nicht die neueste, die `useEvent` gerade führt. Nicht
  // offensichtlich, weil die Query weiterlebt (30s `staleTime`,
  // Default-`refetchOnMount`/`-WindowFocus`/`-Reconnect` auf Web), das
  // Formular aber nur einmal hydriert (`if (initial && !hydrated)` unten):
  // Ein Refetch, der Millisekunden nach der Hydration landet — der übliche
  // Fall, nicht der seltene —, schiebt `occurrence.version` weiter, ohne
  // dass Titel/Zeiten/Ort/Notizen mitziehen. Läse `onSave` die Version
  // direkt aus der lebenden Query statt aus diesem eingefrorenen Wert,
  // träfe das CAS beim Speichern anstandslos, obwohl das Formular noch die
  // alten Eingaben trägt — der Guard erkennte dann exakt die
  // Fremdänderung nicht, gegen die er gebaut ist. Der Wiederholungsversuch
  // aus dem Dialog (`showConflict`) ist davon ausgenommen: der berechnet
  // bewusst die frische Version aus `theirs`/`err.row`.
  const [baseVersion, setBaseVersion] = useState<string | null>(null);
  // Dieselbe Invariante, derselbe Moment: `baseOccurrence` ist die Occurrence,
  // aus der der Formular-State entstanden ist — nicht die, die `useEvent`
  // gerade führt. Sie gehört neben `baseVersion`, weil beide denselben Stand
  // beschreiben und nicht auseinanderlaufen dürfen. `differingEventFields`
  // braucht sie als `base`, um eigene Änderungen (mein Formular weicht von
  // `theirs` ab, weil *ich* etwas geändert habe) von echten Konflikten
  // (`theirs` weicht von *dieser* Basis ab) zu unterscheiden — siehe
  // `conflict.ts`.
  const [baseOccurrence, setBaseOccurrence] = useState<CalendarOccurrence | null>(null);
  // Die Regel-Fassung derselben Occurrence (`useEvent().ruleOccurrence`),
  // eingefroren im selben Moment wie `baseOccurrence` — sonst läse der Anker
  // der Regel nach einem fremden Refetch einen anderen Stand als der Rest des
  // Formulars.
  const [baseRuleOccurrence, setBaseRuleOccurrence] = useState<CalendarOccurrence | null>(null);
  const { startAt, endAt } = range;

  /**
   * Der Stand, aus dem der Formular-State entstand: nach der Hydration die
   * eingefrorene `baseOccurrence`, davor — beim Laden und im
   * „nicht gefunden"-Zweig — die lebende Query, weil es dann noch nichts
   * Eingefrorenes gibt.
   *
   * Warum der **ganze** Schreibpfad hieraus liest und nicht nur `baseVersion`:
   * ADR-030 invalidiert bei *jeder* fremden Änderung an `events`/
   * `event_exceptions` genau `calendarKeys.one(id)` — die Query, an der dieses
   * offene Sheet hängt. Ein Refetch schiebt `occurrence` also unter der Hand
   * weiter, während das Formular nur einmal hydriert. Läse hier irgendetwas
   * weiterhin live mit, verschöbe sich das Formular unbemerkt, und zwar
   * folgenschwer:
   *
   * - Ändert jemand anderes die Regel (auch „ab hier löschen" tut das —
   *   `applyDeleteScope` → `setRruleCount`), spränge `initial.recurrence`
   *   bzw. `initial.countText`. `recurrenceDirty` würde von allein `true`,
   *   obwohl niemand das Wiederholungs-Feld angefasst hat: `onSave` überspränge
   *   den Scope-Dialog (`isRecurring && !recurrenceChanges` wäre falsch),
   *   schickte `vars.recurrence` mit, und `deleteAllExceptions`
   *   (`features/calendar/recurrence.ts`) löschte beim Speichern **sämtliche**
   *   Ausnahmen der Serie, um die alte Regel zurückzuschreiben.
   * - Macht eine fremde Regeländerung aus der Serie einen Einzeltermin,
   *   liefert `useEvent` dessen einzige Occurrence, denn `pickOccurrence`
   *   (`features/calendar/eventWindow.ts`) übergeht bei einem Einzeltermin den
   *   Schlüssel — eine **andere** Occurrence als die angeforderte. Ein live
   *   gelesenes `occurrenceKey` schriebe die Exception bei Scope „Nur diesen"
   *   dann auf eine fremde Zeile.
   * - Sagt jemand anderes die Occurrence ab oder löscht den Termin, liefert
   *   `useEvent` `null`. Das Formular bleibt trotzdem stehen, sonst wären die
   *   Eingaben weg; was fehlt, meldet erst das Speichern. Der `!source`-Zweig
   *   unten gilt deshalb nur, wenn schon beim Öffnen nichts da war.
   *
   * ADR-031 Decision 6 fasst die Invariante zusammen: `baseVersion` ist die
   * Version, aus der der Formular-State entstand — und der Formular-State ist
   * alles, was hier hängt, nicht nur die Version.
   */
  const source = baseOccurrence ?? occurrence;
  // Kein `??`: Nach der Hydration gilt die eingefrorene Regel-Fassung, auch
  // wenn sie `null` ist — ein Rückfall auf die lebende Query liefe genau dem
  // Refetch hinterher, gegen den `source` eingefroren wird.
  const ruleSource = baseOccurrence ? baseRuleOccurrence : ruleOccurrence;

  const initial = useMemo(() => {
    if (!source) return null;
    // `ruleAnchor` is this occurrence's start as the rule generates it
    // (`pickRuleOccurrence`, expanded without exceptions), not `source.startAt`.
    // The latter is override-resolved: an occurrence moved to another weekday
    // via "Nur diesen" no longer lies on the rule's day, and the weekday check
    // in `rruleToRecurrence` would return `null` for a single-weekday rule and
    // hide the editor although the rule is representable (Spec 2026-11-19,
    // B). The master's dtstart is no substitute either: it stays put when the
    // rule changes (ADR-032) and can sit on a different weekday than the rule.
    // The `?? source.startAt` is a type-level guard only: `useEvent` keys the
    // rule occurrence on the resolved one, every resolved key is a date the
    // rule produces (a single event yields itself), and both are frozen
    // together at hydration. `ruleAnchor()` in `recurrenceConflictRows.ts`
    // solves the same anchor problem for the other side of the conflict dialog.
    //
    // The check also needs this occurrence's zone (`source.timezone`), not the
    // device's — `recurrenceToRrule` wrote `rrule_byweekday` there, and reading
    // it back in a different zone can land on the wrong weekday for a start
    // near midnight (ADR-034 follow-up, Befund 1 of the final review).
    const anchor = ruleSource?.startAt ?? source.startAt;
    const rrule = source.rrule;
    return {
      // Mitgeführt, damit die Hydration unten genau die Occurrence einfriert,
      // aus der diese Felder stammen — die beiden können so nicht
      // auseinanderlaufen.
      occurrence: source,
      ruleOccurrence: ruleSource,
      ruleAnchor: anchor,
      eventId: source.eventId,
      occurrenceKey: source.occurrenceKey,
      isRecurring: source.isRecurring,
      allDay: source.allDay,
      title: source.title,
      startAt: source.startAt,
      endAt: source.endAt,
      // Normalisiert wie `finalRange` unten: der Stand, gegen den „geändert?"
      // und `seriesChanges` vergleichen.
      openedRange: source.allDay
        ? toAllDayRange(source, source.timezone)
        : { startAt: source.startAt, endAt: source.endAt },
      location: source.location ?? "",
      notes: source.description ?? "",
      recurrence: rruleToRecurrence(
        {
          rrule_freq: rrule.freq,
          rrule_interval: rrule.interval,
          rrule_byweekday: rrule.byweekday,
        },
        anchor,
        source.timezone,
      ),
      countText: rrule.count == null ? "" : String(rrule.count),
      rruleUntil: rrule.until,
      // Mitgeführt, damit sie zusammen mit dem Rest bei der Hydration
      // eingefroren werden kann — siehe `baseVersion` oben.
      version: source.version,
    };
  }, [source, ruleSource]);

  if (initial && !hydrated) {
    setTitle(initial.title);
    setRange({ startAt: initial.startAt, endAt: initial.endAt });
    setAllDay(initial.allDay);
    setTimesMissing(initial.allDay);
    setLocation(initial.location);
    setNotes(initial.notes);
    setRecurrence(initial.recurrence ?? "none");
    setCountText(initial.countText);
    setBaseVersion(initial.version);
    setBaseOccurrence(initial.occurrence);
    setBaseRuleOccurrence(initial.ruleOccurrence);
    setHydrated(true);
  }

  // `null` means the stored rule is outside the five V1 options (yearly, every
  // n-th week, an arbitrary weekday set). Showing the radio would rewrite it on
  // save, so the editor stays hidden and the rule is left alone.
  const recurrenceEditable = initial?.recurrence != null;
  const recurrenceDirty =
    recurrenceEditable &&
    (recurrence !== initial.recurrence ||
      (recurrence !== "none" && countText.trim() !== initial.countText));

  // Einschalten lässt `range` stehen, damit Ausschalten die alten Uhrzeiten
  // zurückbringt; auf ganze Tage schnappt erst `finalRange`.
  function onAllDayChange(next: boolean) {
    setAllDay(next);
    if (!next && timesMissing && initial) {
      setRange(toTimedRange(range, initial.occurrence.timezone));
      setTimesMissing(false);
    }
  }

  // Re-snap rather than trust the state: the date pickers can move an all-day
  // event across days, and its times must stay 00:00 → 23:59 in the event's
  // zone (ADR-049). That snap can invert a range the local-day check accepts:
  // read from another zone, an end on the start's local day may fall on the day
  // before in the event's zone — so `dateError` checks the snapped range too.
  const finalRange = allDay && initial ? toAllDayRange(range, initial.occurrence.timezone) : range;

  // Dasselbe Ladefenster wie beim Anlegen: eines der vorhandenen `Date`-Objekte,
  // kein neues, weil das Memo in `useFamilyEvents` an der Referenz hängt. Der
  // Aufruf steht vor jedem frühen Return und ist vom Laden unabhängig (Regeln
  // der Hooks); bis `initial` da ist, bleibt die Liste leer.
  const occurrences = useFamilyEvents(startAt, endAt > startAt ? endAt : startAt).data;
  const conflicts = useMemo(
    () =>
      initial
        ? findConflicts(
            occurrences,
            finalRange,
            { childId: initial.occurrence.childId, parentId: initial.occurrence.parentId },
            { eventId: initial.eventId, occurrenceKey: initial.occurrenceKey },
          )
        : [],
    // `finalRange` entsteht je Render neu; seine Quellen stehen in der Liste.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [occurrences, initial, range, allDay],
  );

  const titleError = !title.trim() ? t("cal.edit.error.titleRequired") : "";
  const dateError =
    isDateRangeInvalid(range) || (allDay && finalRange.endAt < finalRange.startAt)
      ? t("cal.edit.error.invalidDateRange")
      : "";
  const timeError =
    !dateError && isTimeRangeInvalid(range, allDay) ? t("cal.edit.error.invalidTimeRange") : "";
  const parsedCount = recurrence === "none" ? null : parseRecurrenceCount(countText);
  const countError = parsedCount === "invalid" ? t("cal.create.error.invalidCount") : "";
  const canSave = hydrated && !titleError && !dateError && !timeError && !countError;

  // Der Ausgangsstand ist `initial` (eingefroren, siehe `source`): Weder die
  // Hydration noch ein Refetch danach zählt als Änderung. Verglichen wird, was
  // gespeichert würde (`finalRange`): „Ganztägig" aus und wieder an ist keine
  // Änderung, obwohl `range` danach andere Uhrzeiten trägt. Typ und Person
  // ändert dieses Formular nicht, sie stehen auf beiden Seiten gleich.
  const allowLeave = useDiscardGuard(
    hydrated &&
      initial != null &&
      eventFormChanged(
        {
          title,
          startAt: finalRange.startAt,
          endAt: finalRange.endAt,
          allDay,
          location,
          notes,
          typeId: null,
          memberId: null,
          recurrence,
          countText,
        },
        {
          title: initial.title,
          startAt: initial.openedRange.startAt,
          endAt: initial.openedRange.endAt,
          allDay: initial.allDay,
          location: initial.location,
          notes: initial.notes,
          typeId: null,
          memberId: null,
          recurrence: initial.recurrence ?? "none",
          countText: initial.countText,
        },
      ),
  );

  // Der Tag, von dem eine neu gebaute Regel ihren Wochentag nimmt. Solange das
  // Startdatum auf dem geladenen Tag steht, ist es der Regel-Tag
  // (`initial.ruleAnchor`): Bei einer per „Nur diesen" verschobenen Occurrence
  // schriebe der Override-Start sonst seinen Wochentag in die ganze Serie, nur
  // weil jemand die Anzahl geändert hat. Wählt der Nutzer ein anderes Datum,
  // gilt das Formular. Verglichen wird der Kalendertag in der Zone des Termins,
  // nicht der Zeitpunkt — eine neue Uhrzeit am selben Tag lässt den Anker stehen.
  const startDayChanged =
    initial != null &&
    zonedDateKey(startAt, initial.occurrence.timezone) !==
      zonedDateKey(initial.startAt, initial.occurrence.timezone);
  const recurrenceAnchor = initial && !startDayChanged ? initial.ruleAnchor : startAt;

  // Unter „Alle Termine“ verfällt ein neues Datum (ADR-032). Außer die
  // Änderung der Wiederholung bringt es mit: Bei „Keine“ gilt das Datum
  // wörtlich, bei „Wöchentlich“ wandert der Wochentag der Serie mit — aber nur,
  // wenn das neue Datum auf einem anderen liegt als ihr Regel-Tag.
  const showDateHint =
    initial?.isRecurring === true &&
    startDayChanged &&
    !(
      recurrenceDirty &&
      (recurrence === "none" ||
        (recurrence === "weekly" &&
          zonedIsoWeekday(startAt, initial.occurrence.timezone) !==
            zonedIsoWeekday(initial.ruleAnchor, initial.occurrence.timezone)))
    );

  /**
   * The series rule, rebuilt from the radio. `null` when the user left the
   * recurrence untouched — the update then keeps the stored rule verbatim.
   *
   * The weekday comes from `recurrenceAnchor`, not from the form's `startAt`:
   * on an occurrence moved via "Nur diesen" the form shows the override's
   * day, but an untouched date keeps the rule's weekday (Spec 2026-11-19, B).
   *
   * `recurrenceToRrule` needs the **event's** zone (`source.timezone`), not the
   * device's, to place `rrule_byweekday` on the day the rule is evaluated in
   * (ADR-034). `source` cannot be null here: `recurrenceDirty` is only true once
   * `initial` — derived from the same `source` — has hydrated the form.
   */
  function buildRecurrenceChanges(): RecurrenceChanges | null {
    if (!recurrenceDirty || parsedCount === "invalid" || !source) return null;
    if (recurrence === "none") {
      return {
        rrule_freq: null,
        rrule_interval: 1,
        rrule_byweekday: null,
        rrule_count: null,
        rrule_until: null,
      };
    }
    const rule = recurrenceToRrule(recurrence, recurrenceAnchor, source.timezone);
    return {
      ...rule,
      rrule_count: parsedCount,
      // COUNT and UNTIL are mutually exclusive (`events_rrule_count_xor_until`).
      // A stored UNTIL — e.g. from an earlier forward-delete — survives only as
      // long as no count replaces it.
      rrule_until: parsedCount == null ? (initial.rruleUntil ?? null) : null,
    };
  }

  /**
   * Was unter „Alle Termine“ geschrieben würde (`seriesChanges`): für `onSave`
   * und für die Kollisionsprüfung der Serie, damit sie dasselbe prüft. Ein
   * Einzeltermin übernimmt das Formular wörtlich.
   */
  function changesForAll(
    form: EventChanges,
    recurrenceChanges: RecurrenceChanges | null,
  ): EventChanges {
    const rule = initial?.ruleOccurrence;
    if (!initial?.isRecurring || !rule) return form;
    return seriesChanges({
      form,
      // `openedRange` ist normalisiert wie `finalRange`, sonst zählte schon das
      // Schnappen eines ganztägigen Termins als Änderung.
      opened: {
        title: initial.title.trim(),
        start_at: initial.openedRange.startAt.toISOString(),
        end_at: initial.openedRange.endAt.toISOString(),
        location: initial.location.trim() || null,
        description: initial.notes.trim() || null,
        all_day: initial.allDay,
      },
      rule: {
        title: rule.title,
        start_at: rule.startAt.toISOString(),
        end_at: rule.endAt.toISOString(),
        location: rule.location,
        description: rule.description,
        all_day: rule.allDay,
      },
      timeZone: initial.occurrence.timezone,
      literal: recurrenceChanges?.rrule_freq === null,
    });
  }

  // Die Serie wird geprüft, wie „Alle Termine“ sie schriebe, weil der Umfang erst
  // beim Speichern gewählt wird. Sie beginnt am Regel-Tag des bearbeiteten
  // Termins; am neuen Datum nur, wenn es auch unter „Alle Termine“ gilt.
  const staysSeries = recurrenceDirty ? recurrence !== "none" : initial?.isRecurring === true;
  const seriesStart = initial && (!startDayChanged || showDateHint) ? initial.ruleAnchor : startAt;
  const timeZone = initial?.occurrence.timezone;
  const seriesEnd = useMemo(
    () => (timeZone ? seriesCheckEnd(seriesStart, timeZone) : seriesStart),
    [seriesStart, timeZone],
  );
  // Ein eigenes, längeres Fenster statt `occurrences`: Solange es lädt, bleibt die
  // Warnung zum bearbeiteten Termin stehen. Ohne Serie ist es dasselbe Fenster
  // und lädt nichts dazu.
  const seriesOccurrences = useFamilyEvents(
    staysSeries ? seriesStart : startAt,
    staysSeries ? seriesEnd : endAt > startAt ? endAt : startAt,
  ).data;
  const seriesClashes = useMemo(
    () => {
      if (!initial || !row || !staysSeries || parsedCount === "invalid") return [];
      const recurrenceChanges = buildRecurrenceChanges();
      const form = {
        // Die Texte vom Öffnen, nicht aus dem Formular: Sie ändern keine
        // Kollision, und so rechnet die Prüfung nicht bei jedem Buchstaben neu.
        title: initial.title,
        location: initial.location,
        description: initial.notes,
        start_at: finalRange.startAt.toISOString(),
        end_at: finalRange.endAt.toISOString(),
        all_day: allDay,
      };
      // `row` lebt, anders als `initial`: Sie wird nur gelesen, und was dieses
      // Formular nicht schreibt (fremde Absagen, eine fremde Regel), gilt auch
      // nach dem Speichern so, wie es jetzt auf dem Server steht.
      const firstKey = zonedDateKey(seriesStart, initial.occurrence.timezone);
      const series = previewSeries(
        row,
        changesForAll(form, recurrenceChanges),
        recurrenceChanges,
        // Ab Tagesbeginn: Mit einer früheren Uhrzeit läge der bearbeitete Termin
        // sonst vor dem Fenster. `zonedDateKey` liefert immer einen gültigen Tag.
        zonedDayBounds(firstKey, initial.occurrence.timezone)!.start,
        seriesEnd,
        theme,
      );
      return seriesClashStarts({
        series,
        followers: findSeriesConflicts(
          series,
          seriesOccurrences,
          { childId: initial.occurrence.childId, parentId: initial.occurrence.parentId },
          firstKey,
        ),
        conflicts,
        startAt,
        ruleKept: initial.isRecurring && !recurrenceChanges,
        dayKept: !startDayChanged,
      });
    },
    // `finalRange` und die beiden Funktionen entstehen je Render neu; ihre Quellen
    // stehen in der Liste.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [row, initial, conflicts, seriesOccurrences, range, allDay, recurrence, countText, theme],
  );

  /**
   * Ein Feldwert, wie er im Vergleich lesbar ist. `—` für „nicht gesetzt".
   *
   * `source` deckt sowohl eine fremde `CalendarOccurrence` als auch das aus
   * `vars.changes` gebaute Objekt der eigenen Eingabe ab — beide tragen
   * dieselben sechs Felder, nur unter anderen Typen (`Date` vs. ISO-String für
   * die Zeiten kommt hier schon aufgelöst als `Date` an). `allDay` hat keine
   * eigene Zeile: „Von" und „Bis" zeigen dann „Ganztägig" statt der Uhrzeit.
   * `timeOnly` lässt bei beiden den Tag weg.
   */
  function formatField(
    field: Exclude<EventConflictField, "recurrence">,
    source: {
      title: string;
      startAt: Date;
      endAt: Date;
      allDay: boolean;
      location: string | null;
      description: string | null;
    },
    timeOnly = false,
  ): string {
    const datePattern = lang === "de" ? "E, d. MMM yyyy" : "E, MMM d, yyyy";
    const dateTime = (at: Date) => {
      const time = source.allDay ? t("cal.span.allDay") : format(at, "HH:mm");
      return timeOnly ? time : `${format(at, datePattern, { locale: dateLocale })}, ${time}`;
    };
    switch (field) {
      case "title":
        return source.title || "—";
      case "start_at":
        return dateTime(source.startAt);
      case "end_at":
        return dateTime(source.endAt);
      case "location":
        return source.location?.trim() || "—";
      case "description":
        return source.description?.trim() || "—";
    }
  }

  /**
   * Schickt die Mutation und meldet einen Fehlschlag selbst.
   *
   * Bewusst `mutateAsync` mit eigenem `catch` statt eines Per-Call-`onError`:
   * Das Sheet ist unmontiert, bevor der Server antwortet, und TanStack Query
   * ruft Per-Call-Callbacks dann nicht mehr — festgehalten in
   * `features/tasks/mutateAsyncSurvivesUnmount.test.ts`. Genau deshalb geht der
   * Konflikt-Fall in den Store und nicht in lokalen State: Dieser `catch` ist
   * eine Closure und überlebt den Unmount, ein `useState` nicht (ADR-031).
   *
   * Die Retry-Aktion schickt dieselben `vars` erneut, damit der Rollback dem
   * Nutzer nicht die Eingaben nimmt.
   *
   * Eine Funktionsdeklaration statt `useCallback`, damit sie sich in der
   * Retry-Aktion selbst aufrufen kann — und weil der Screen seine übrigen
   * Handler (`onSave`) genauso deklariert.
   */
  function save(vars: Parameters<typeof updateMutation.mutateAsync>[0], autoRetries = 0) {
    updateMutation.mutateAsync(vars).catch((err: unknown) => {
      if (err instanceof EventConflictError) {
        void showConflict(err, vars, autoRetries);
        return;
      }
      show({
        title: t("cal.edit.error.saveFailed"),
        message: t(mapEventError(err)),
        variant: "error",
        position: "bottom",
        action: {
          label: t("action.retry"),
          onPress: () => {
            save(vars);
          },
        },
      });
    });
  }

  /**
   * Öffnet den Vergleich — oder speichert stillschweigend durch.
   *
   * Weicht inhaltlich nichts ab, gibt es nichts zu entscheiden: Jemand hat
   * dasselbe geändert, oder etwas, das dieser Nutzer gar nicht angefasst hat.
   * Ein Dialog wäre dann nur im Weg (ADR-031). Der Wiederholungsversuch nimmt
   * die **frische** Version als Basis — kein `force`-Flag, kein Bypass: Er kann
   * erneut kollidieren, wenn ein Dritter dazwischenschreibt. Ausnahme: Löschte
   * dieses Speichern eine fremde Einzeländerung am bearbeiteten Termin, bleibt
   * der Dialog und nennt den Verlust, auch ohne abweichendes Feld.
   *
   * Fehlt die bearbeitete Occurrence in der fremden Fassung, endet das unter
   * „Nur diesen“ und „Dieser und folgende“ im Fehler-Toast „Der Termin existiert
   * nicht mehr.“ (Spec Nr. 1, Entscheidung A). Der Toast hat bewusst kein „Erneut
   * versuchen“: Ein zweiter Versuch scheitert genauso, die Occurrence gibt es
   * nicht mehr. Unter „Alle“ gilt die Änderung der Serie: Der Dialog bleibt und
   * nennt den fehlenden Termin in der ersten Zeile.
   *
   * Läuft im `.catch()` von `save()`, und niemand wartet darauf — ein Wurf hier
   * (z. B. `expandEvents` an einer kaputten RRULE-Zeile, oder `format` an einem
   * ungültigen `Date`) ließe die daraus entstehende Promise unbehandelt: Es
   * gibt weder einen `unhandledrejection`-Handler noch eine ErrorBoundary,
   * und das Sheet ist längst zu. Der Nutzer sähe dann **weder Dialog noch
   * Toast** — schlimmer als jeder andere Fehlerfall in diesem Screen, weil
   * selbst der Retry-Toast ausbliebe. Der `try`/`catch` umschließt darum auch
   * das `await` und zeigt denselben Fehler-Toast wie `save()` sonst.
   */
  async function showConflict(
    err: EventConflictError,
    vars: Parameters<typeof updateMutation.mutateAsync>[0],
    autoRetries: number,
  ) {
    try {
      // Fenster wie `useEvent` (`features/calendar/hooks.ts`): an der Zeile
      // selbst verankert und um das angeforderte Datum geweitet — nicht an
      // den geänderten Eingabewerten aus `vars.changes`. Sonst fiele jede
      // Verschiebung des Termins um mehr als seine eigene Dauer (ein
      // anderer Tag, mehrere Stunden) aus dem Fenster, und `theirs` würde
      // `null`, obwohl die fremde Fassung bekannt ist — ausgerechnet beim
      // häufigsten echten Konfliktfall („wir haben beide verschoben").
      // Dieselbe Begründung wie dort: eine weit in der Zukunft liegende
      // Occurrence (>1 Jahr) würde sonst abgeschnitten. Die Zonenbehandlung
      // muss dabei zonen-genau sein: `eventLookupWindow` bildet Tagesanfang
      // und -ende des angeforderten Regel-Tags in `row.timezone`, nicht in
      // der Zone des Lesers — ein lokal gebildetes Fenster kann eine
      // Occurrence nahe Mitternacht in `row.timezone` verfehlen, `theirs`
      // würde `null`, obwohl die fremde Fassung bekannt ist (Befund B,
      // PR #121). Seit ADR-035 deckt das Fenster außerdem das
      // Override-Intervall der angeforderten Occurrence ab.
      const row = err.row;
      const { start: windowStart, end: windowEnd } = eventLookupWindow(row, vars.occurrenceKey);
      // Einmal expandiert, zweimal gelesen: für `theirs` und als
      // Wochentag-Anker der fremden Regel (`ruleAnchor`, in beiden Zweigen
      // unten).
      const expanded = expandEvents([row], windowStart, windowEnd, theme);
      // Dieselbe Auswahl wie beim Öffnen (`useEvent`): In einer Serie zählt
      // nur der Treffer auf `occurrenceKey`, weil eine Verschiebung ihn vom
      // aufgelösten Anzeigedatum hat auseinanderlaufen lassen (ADR-034). Ein
      // Einzeltermin hat genau eine Occurrence; verschiebt die andere Seite
      // ihn auf einen anderen Tag, wandert sein Schlüssel mit, und ein
      // Schlüsselvergleich hielte ihn für abgesagt.
      const theirs: CalendarOccurrence | null = pickOccurrence(expanded, vars.occurrenceKey);
      // Unter „Alle" schreibt `vars.changes` die Werte des Masters
      // (`seriesChanges`), nicht die der geöffneten Occurrence. Verglichen wird
      // dann auf derselben Seite: die eingefrorene Regel-Occurrence gegen die
      // frische. Gegen den Override einer per „Nur diesen" geänderten
      // Occurrence sähe der Vergleich eine fremde Änderung am Master nicht, und
      // das stille Nachspeichern überschriebe sie. Eine fremde Absage lässt die
      // Serie stehen, verglichen wird darum auch ohne `theirs`. Die Version bleibt
      // die von `theirs`, die Regel-Occurrence trägt keine (`pickRuleOccurrence`).
      // „Dieser und folgende" schreibt beide Seiten: die Occurrence wörtlich
      // (`vars.changes`, darum bleibt `seriesWrite` hier falsch) und die neue
      // Serie (`tail`: auf einem Override `vars.tailChanges`, sonst dieselben
      // Werte). Verglichen wird darum auch auf beiden Seiten, die Regel-Seite aus
      // demselben Grund wie unter „Alle": Ein Override, auch ein eben erst fremd
      // angelegter, verdeckt eine fremde Änderung am Master, und das stille
      // Nachspeichern trüge die veralteten Werte in die neue Serie.
      const seriesWrite = vars.scope === "all" && vars.isRecurring && baseRuleOccurrence !== null;
      const theirsSide = seriesWrite
        ? pickRuleOccurrence(row, theirs?.occurrenceKey ?? vars.occurrenceKey, theme)
        : theirs;
      const baseSide = seriesWrite ? baseRuleOccurrence : baseOccurrence;
      const tail =
        vars.scope === "forward" && vars.isRecurring ? (vars.tailChanges ?? vars.changes) : null;
      const theirsRule =
        tail && theirs ? pickRuleOccurrence(row, theirs.occurrenceKey, theme) : null;

      // Fehlt die Basis (theoretisch: der Konflikt trifft vor der
      // Hydration ein), bleibt `fields` leer — aber der Guard darunter prüft
      // `baseSide` zusätzlich zu `fields.length === 0`, damit eine
      // fehlende Basis nicht denselben Weg nimmt wie ein echtes „niemand hat
      // etwas geändert". Ohne Basis lässt sich das gar nicht feststellen, also
      // muss der Dialog erscheinen — ohne Zeilen, aber sichtbar. Auch ohne
      // `theirs` wird nie still gespeichert: Weicht unter „Alle“ kein Feld der
      // Serie ab, bleibt immer noch der fehlende Termin zu melden.
      // Für die Regel-Seite von `tail` gilt dasselbe: `ruleFields` ist `null`,
      // wenn sie sich nicht feststellen lässt (keine fremde Regel-Occurrence
      // oder keine eingefrorene Basis), und `null` speichert nicht still
      // durch. Ist dann auch `fields` leer, erscheint der Dialog ohne Zeilen.
      const fields =
        theirsSide && baseSide
          ? differingEventFields(theirsSide, vars.changes, baseSide, vars.recurrence)
          : [];
      const ruleFields =
        tail && theirsRule && baseRuleOccurrence
          ? differingEventFields(theirsRule, tail, baseRuleOccurrence)
          : null;
      // Gegen die fremde Fassung gezählt, auf die das nächste Speichern trifft.
      const lost = await lostExceptions(row, vars);
      // Ein Regelwechsel löscht auch die Exception des bearbeiteten Termins, und
      // der Vergleich auf der Serien-Seite sieht sie nicht. Ist sie neu, weiß der
      // Nutzer womöglich nichts von ihr. Nur die dieses Termins: Eine neue an einem
      // anderen Tag bleibt hier unbemerkt (docs/TODO.md).
      const losesForeignChange =
        lost > 0 &&
        theirs !== null &&
        parseOccurrenceVersion(theirs.version).exceptionUpdatedAt !==
          parseOccurrenceVersion(vars.baseVersion).exceptionUpdatedAt;
      // Der Zähler begrenzt **nur** diese stille Wiederholung, nicht den Tap
      // auf „Deine Fassung speichern": Ohne ihn liefe `speichern → Konflikt →
      // kein Feld weicht ab → speichern` beliebig oft, solange ein zweiter
      // Client die Zeile fortlaufend schreibt — jedes Mal ein voller
      // Roundtrip, ohne dass der Nutzer je etwas sähe. Nach dem Limit fällt
      // der Ablauf in den Dialog darunter, der dann ohne Vergleichszeilen
      // erscheint (es weicht ja nichts ab) — sichtbar statt endlos.
      if (
        theirs &&
        theirsSide &&
        baseSide &&
        !losesForeignChange &&
        fields.length === 0 &&
        (!tail || ruleFields?.length === 0)
      ) {
        if (autoRetries < MAX_CONFLICT_AUTO_RETRIES) {
          save({ ...vars, baseVersion: theirs.version }, autoRetries + 1);
          return;
        }
      }

      const sourceOf = (changes: EventChanges) => ({
        title: changes.title,
        startAt: new Date(changes.start_at),
        endAt: new Date(changes.end_at),
        allDay: changes.all_day,
        location: changes.location,
        description: changes.description,
      });
      const mineSource = sourceOf(vars.changes);
      type FieldArgs = Parameters<typeof formatField>;
      const sides = (
        field: FieldArgs[0],
        theirsOf: FieldArgs[1],
        mineOf: FieldArgs[1],
        timeOnly = false,
      ) => ({
        theirs: `${t("conflict.theirs")}: ${formatField(field, theirsOf, timeOnly)}`,
        mine: `${t("conflict.mine")}: ${formatField(field, mineOf, timeOnly)}`,
      });

      // Die Zeilen der Folgetermine: fremde Serie gegen `tail`. Stünden auf der
      // Occurrence-Seite dieselben Texte, entfällt die Zeile. Der Tag ist der der
      // Regel, nicht der eines Folgetermins, und zählt nur, wenn die Seiten darin
      // abweichen. `tail` führt keine Regel mit, `recurrence` kommt hier also nicht vor.
      const tailSource = tail ? sourceOf(tail) : null;
      const ruleRows =
        theirsRule && tailSource && ruleFields
          ? ruleFields.flatMap((field) => {
              if (field === "recurrence") return [];
              if (theirsSide && fields.includes(field)) {
                const own = sides(field, theirsSide, mineSource);
                const series = sides(field, theirsRule, tailSource);
                if (own.theirs === series.theirs && own.mine === series.mine) return [];
              }
              const at = field === "end_at" ? "endAt" : "startAt";
              const timeOnly = isSameDay(theirsRule[at], tailSource[at]);
              return [
                {
                  label: t("conflict.followingField", { field: t(FIELD_LABEL_KEY[field]) }),
                  ...sides(field, theirsRule, tailSource, timeOnly),
                },
              ];
            })
          : [];

      // Die eigene Regel-Seite, gelesen von beiden Zweigen unten. `startAt`
      // ist `recurrenceAnchor` (oben im Screen), nicht `vars.changes.start_at`:
      // `buildRecurrenceChanges` hat die Regel mit genau diesem Wert gebaut.
      // Auf einer verschobenen Occurrence mit unverändertem Datum ist das der
      // Regel-Tag, nicht der Override-Start in `vars.changes`; bei einem
      // ganztägigen Termin ist `vars.changes.start_at` außerdem der auf
      // Mitternacht geschnappte Start (`toAllDayRange`).
      const mineRuleSide = vars.recurrence
        ? { recurrence: vars.recurrence, startAt: recurrenceAnchor, timezone: vars.timezone }
        : null;

      // Auf der fremden Seite gibt es nichts, womit sich Felder vergleichen
      // ließen. `err.row` kennt die fremde Regel trotzdem; Zeilen entstehen nur
      // bei einer Regel-Kollision (ADR-038).
      const rowsWithoutOccurrence =
        theirsSide === null
          ? recurrenceRowsWithoutOccurrence(
              row,
              expanded,
              baseOccurrence?.rrule ?? null,
              mineRuleSide,
              t,
              lang,
            )
          : [];
      if (theirsSide === null && vars.scope !== "all" && rowsWithoutOccurrence.length === 0) {
        show({
          title: t("cal.edit.error.saveFailed"),
          message: t("cal.error.eventGone"),
          variant: "error",
          position: "bottom",
        });
        return;
      }

      // Was mit dem Termin selbst ist, nur unter „Alle“ (ohne `theirs` kam sonst
      // oben der Toast). Ohne eigene Seite, weil dort die Serie geschrieben wird
      // und nicht dieser Termin. `isException`, weil der Stempel auch abweicht,
      // wenn die andere Seite die Einzeländerung aufgehoben hat.
      const cancelled = row.event_exceptions?.some(
        (ex) => ex.occurrence_date === vars.occurrenceKey && ex.action === "cancelled",
      );
      let eventState: string | null = null;
      if (!theirs) eventState = cancelled ? "conflict.cancelled" : "conflict.notInSeries";
      else if (vars.scope === "all" && losesForeignChange && theirs.isException) {
        eventState = "conflict.changedAlone";
      }
      const eventRows: ConflictRow[] = eventState
        ? [
            {
              label: t("conflict.thisEvent"),
              theirs: `${t("conflict.theirs")}: ${t(eventState)}`,
            },
          ]
        : [];

      conflict.show({
        title: t("conflict.title"),
        body: t("conflict.body.event"),
        warning: lost > 0 ? t("conflict.losesChanges", { count: lost }) : undefined,
        rows: eventRows.concat(
          theirsSide === null
            ? rowsWithoutOccurrence
            : fields
                .flatMap((field) => {
                  if (field !== "recurrence") {
                    return [
                      {
                        label: t(FIELD_LABEL_KEY[field]),
                        ...sides(field, theirsSide, mineSource),
                      },
                    ];
                  }
                  // `differingEventFields` meldet die Regel nur, wenn dieser
                  // Schreibvorgang eine mitführt — der leere Zweig ist für den
                  // Compiler da, nicht für einen Laufzeitfall.
                  if (!mineRuleSide) return [];
                  // Anker wie bei `rowsWithoutOccurrence`, nicht `theirs.startAt`:
                  // Das ist der per Override aufgelöste Start und läge bei einer
                  // verschobenen Occurrence neben dem Wochentag der Regel.
                  return recurrenceConflictRows(
                    {
                      rrule: theirsSide.rrule,
                      startAt: ruleAnchor(row, expanded),
                      timezone: theirsSide.timezone,
                    },
                    mineRuleSide,
                    t,
                    lang,
                  );
                })
                .concat(ruleRows),
        ),
        keepMineLabel: t("conflict.keepMine"),
        keepTheirsLabel: t("conflict.keepTheirs"),
        onKeepMine: () => {
          save({
            ...vars,
            // `theirs` fehlt, wenn die fremde Fassung die Occurrence nicht mehr
            // enthält — in der Praxis, weil die andere Seite sie abgesagt hat
            // oder ihre Regel sie nicht mehr erzeugt. In jedem Fall ist `row` seit
            // ADR-037 da, die frische Version also immer berechenbar — ohne
            // erneut zu expandieren. Der tote Rückfall auf `vars.baseVersion`,
            // der diesen Versuch zwangsläufig erneut kollidieren ließ, ist damit
            // weg.
            baseVersion: theirs?.version ?? occurrenceVersion(row, vars.occurrenceKey),
          });
        },
      });
    } catch (renderErr) {
      show({
        title: t("cal.edit.error.saveFailed"),
        message: t(mapEventError(renderErr)),
        variant: "error",
        position: "bottom",
        action: {
          label: t("action.retry"),
          onPress: () => {
            save(vars);
          },
        },
      });
    }
  }

  // Kein Verlauf bei einem Kaltstart-Deep-Link direkt auf `/event/edit/[id]` —
  // `router.back()` allein täte dann nichts und das Sheet bliebe hängen.
  // Dasselbe Muster wie `goBackOrToTasks` in `TaskEditScreen.tsx`, mit dem
  // Kalender-Tab statt dem Aufgaben-Tab als Ziel.
  function goBackOrToKalender() {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/kalender");
  }

  // Nach „Diesen und folgende" oder „Alle" (dazu zählt jede Regeländerung, auch die
  // eines Einzeltermins, der damit zur Serie wird)
  // gehört die Occurrence im Detail-Sheet darunter oft nicht mehr zu diesem
  // Termin: Nach dem Split liegt sie im neuen Termin, `useEvent` findet sie
  // unter der alten Id nicht mehr, und das Sheet bliebe verwaist. Darum
  // schließt es mit — nur wenn direkt darunter das Detail **dieses** Termins
  // liegt. Ein anderes Sheet darunter bleibt stehen; liegt das Bearbeiten-Sheet
  // allein im Stack (Kaltstart-Deep-Link), greift `goBackOrToKalender`.
  // `dismiss(2)` statt eines festen Ziels, damit der Nutzer auf dem Tab landet,
  // von dem aus er das Detail geöffnet hat (Kalender oder Dashboard). Ist das
  // Detail selbst die unterste Route (Kaltstart, Neuladen auf Web), ließe
  // `dismiss(2)` es stehen, weil `POP` immer eine Route übrig lässt: Dann bis
  // aufs Detail schließen und es durch den Kalender ersetzen. Optimistisch wie
  // das Schließen selbst, vor der Server-Antwort (ADR-027).
  function closeAfterSave(closesSeries: boolean) {
    // Als Erstes, vor jedem Navigationsaufruf unten — auch vor `dismiss(2)`.
    // Hier und nicht am Anfang von `onSave`: Bricht jemand die Scope-Auswahl
    // ab, bleibt das Formular offen und geändert, die Sperre muss stehen.
    allowLeave();
    const state = navigation.getState();
    const index = state?.index ?? 0;
    const below = state?.routes[index - 1];
    const params = below?.params;
    const detailBelow =
      below?.name === "event/[id]" &&
      params !== undefined &&
      "id" in params &&
      params.id === initial?.eventId;
    if (!closesSeries || !detailBelow) goBackOrToKalender();
    else if (index > 1) router.dismiss(2);
    else {
      router.dismissAll();
      router.replace("/(tabs)/kalender");
    }
  }

  async function onSave() {
    // `initial` statt `occurrence`: nach der Hydration ist das der eingefrorene
    // Stand (siehe `source` oben), und `canSave` verlangt `hydrated`.
    if (!initial || !canSave || baseVersion == null) return;
    // `updateMutation.isPending` kommt hier zu spät (siehe `submitLock.ts`):
    // Ein zweiter Tap während der Schließanimation hat real einen zweiten,
    // identischen Termin angelegt (dort beim Anlegen — hier dasselbe Loch
    // beim Bearbeiten). `tryLock()` prüft synchron, ob bereits ein Speichern
    // läuft, und bricht in diesem Fall folgenlos ab.
    if (!submitLock.tryLock()) return;
    const isRecurring = initial.isRecurring;
    const recurrenceChanges = buildRecurrenceChanges();
    let scope: EditScope = "all";
    // A rule change redefines the series, so there is nothing to scope: asking
    // "just this one?" about a new repeat pattern has no coherent answer.
    if (isRecurring && !recurrenceChanges) {
      const labels = {
        title: t("cal.scope.title"),
        this: t("cal.scope.this"),
        forward: t("cal.scope.forward"),
        all: t("cal.scope.all"),
        cancel: t("action.cancel"),
      };
      const chosen = await pickScope(labels);
      if (!chosen) {
        // Abbruch **vor** dem eigentlichen Speichern: anders als beim
        // Fehler-Retry im Toast (der das Sheet nie wieder erreicht) kann der
        // Nutzer hier sofort erneut auf „Speichern" tippen, die Sperre muss
        // also wieder frei sein.
        submitLock.unlock();
        return;
      }
      scope = chosen;
    }
    const formChanges = {
      title: title.trim(),
      start_at: finalRange.startAt.toISOString(),
      end_at: finalRange.endAt.toISOString(),
      location: location.trim() || null,
      description: notes.trim() || null,
      all_day: allDay,
    };
    // Unter „Alle" geht in die Serie nur, was gegenüber dem geöffneten Stand
    // geändert ist, auch wenn eine Regeländerung „Alle" erzwungen hat
    // (`changesForAll`). Hier und nicht später: Retry, stilles Nachspeichern und
    // „Deine Fassung speichern" schicken `{ ...vars }` weiter.
    // „Dieser und folgende" auf einem Override (Spec 2026-12-08, Nr. 7): Die
    // Occurrence bleibt wörtlich das Formular (`changes`, sie behält ihren
    // Override samt Änderungen), die neue Serie folgt derselben Regel wie unter
    // „Alle" (`tailChanges`): nur Geändertes gilt, der Rest kommt aus der Serie,
    // nicht aus dem Override. Ein neuer Starttag steht nicht in `tailChanges`,
    // sondern in `tailFollowsDay`.
    const forSeries = changesForAll(formChanges, recurrenceChanges);
    const changes = scope === "all" ? forSeries : formChanges;
    // Eine Exception-Occurrence hat immer `ruleOccurrence`: `movedExceptionOccurrences`
    // blendet Exceptions aus, deren Schlüssel die Regel nicht erzeugt. Fehlte sie
    // doch, fiele „dieser und folgende“ still auf den alten Vorwärtspfad zurück.
    const tailChanges =
      scope === "forward" && initial.occurrence.isException && initial.ruleOccurrence
        ? forSeries
        : undefined;
    const vars = {
      scope,
      eventId: initial.eventId,
      occurrenceKey: initial.occurrenceKey,
      isRecurring,
      // Für `canApplyOptimistically`s Datumsvergleich (Befund C, PR #121) --
      // aus `initial`, nicht aus dem ggf. inzwischen frischeren `source`: Der
      // Formular-State ist auf `initial` eingefroren, siehe die Begründung
      // dort oben.
      timezone: initial.occurrence.timezone,
      changes,
      ...(tailChanges && { tailChanges, ...(startDayChanged && { tailFollowsDay: true }) }),
      recurrence: recurrenceChanges,
      baseVersion,
      // Eine Kennung für diese Absicht. „Erneut versuchen", das stille
      // Nachspeichern und „Deine Fassung speichern" schicken `{ ...vars }` und
      // tragen sie unverändert weiter: Nach einem Konflikt hat der Server nichts
      // verbucht, und eine Antwort, die verloren ging, quittiert er beim
      // zweiten Senden mit `already_applied` statt doppelt zu schreiben.
      requestId: newRequestId(),
    };
    // Sofort schließen: Die Änderung steht dank `onMutate` schon im Kalender.
    // Bei einer Serie hat eine Regeländerung `scope` oben schon auf „all" gesetzt;
    // ein Einzeltermin zählt erst mit neuer Regel als Serie.
    closeAfterSave(isRecurring ? scope !== "this" : recurrenceChanges !== null);
    void save(vars);
  }

  // The sheet is range-agnostic now: which end of the range is being edited is
  // calendar knowledge and stays here.
  const pickerMode = picker === null ? null : picker.endsWith("Date") ? "date" : "time";
  const pickerValue = picker === "endDate" || picker === "endTime" ? endAt : startAt;

  // Eine neue Regel löscht sie alle (`applyEditScope`). Aus der lebenden Zeile:
  // Gelöscht wird, was beim Speichern auf dem Server steht.
  const exceptionCount = row?.event_exceptions?.length ?? 0;

  return (
    <SafeAreaView
      edges={["bottom"]}
      style={[{ flex: 1, backgroundColor: theme.card }, nativeVars]}
      className="flex-1 bg-card"
    >
      <Stack.Screen
        options={{
          contentStyle: { flex: 1, backgroundColor: theme.card },
        }}
      />

      {isLoading ? (
        <View className="flex-1 items-center justify-center px-6">
          <View className="h-24 w-full rounded-2xl" style={{ backgroundColor: theme.cardSubtle }} />
        </View>
      ) : !source ? (
        <View className="flex-1 items-center justify-center px-6">
          <Text variant="listTitle" tone="danger" className="mb-2">
            {t("cal.edit.title")}
          </Text>
          <Text variant="caption" tone="inkSecondary">
            {/* Nie die rohe Meldung, siehe `EventDetailScreen`. */}
            {t(error ? mapEventError(error) : "cal.error.eventGone")}
          </Text>
          <View className="mt-4">
            <Button label={t("cal.detail.close")} variant="soft" onPress={goBackOrToKalender} />
          </View>
        </View>
      ) : (
        <>
          <ScrollView
            style={{ flex: 1, backgroundColor: theme.card }}
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingTop: 4,
              paddingBottom: 24,
              gap: 14,
            }}
            keyboardShouldPersistTaps="handled"
          >
            <View className="flex-row items-center justify-between pb-3 pt-4">
              <Text variant="h2">{t("cal.edit.title")}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("action.cancel")}
                onPress={goBackOrToKalender}
                className="items-center justify-center px-2 py-1 active:opacity-70"
                // 44er-Box um den Text; -9 oben und unten lässt sie nur 26 hoch
                // zählen (Text 18 + py-1), so wächst der Kopf nicht.
                style={{
                  minWidth: touchTarget.min,
                  minHeight: touchTarget.min,
                  marginVertical: -9,
                }}
              >
                <Text variant="bodyEmph" tone="inkSecondary">
                  {t("action.cancel")}
                </Text>
              </Pressable>
            </View>

            <Field
              label={t("cal.edit.fieldTitle")}
              value={title}
              onChangeText={setTitle}
              error={titleError}
            />

            <View className="flex-row gap-3">
              <View className="flex-1">
                <Field
                  label={t("cal.edit.fieldStartDate")}
                  iconName="calendar"
                  value={formatFieldDate(startAt, today, lang)}
                  onPress={() => setPicker("startDate")}
                />
              </View>
              <View className="flex-1">
                <Field
                  label={t("cal.edit.fieldEndDate")}
                  iconName="calendar"
                  value={formatFieldDate(endAt, today, lang)}
                  onPress={() => setPicker("endDate")}
                  error={dateError}
                />
              </View>
            </View>

            {showDateHint ? (
              <View className="rounded-xl bg-warning-soft px-3 py-2">
                <Text variant="caption" tone="accentStrong">
                  {t("cal.edit.dateStaysForAll")}
                </Text>
              </View>
            ) : null}

            <AllDaySwitch value={allDay} onChange={onAllDayChange} />

            <View
              className="flex-row gap-3"
              pointerEvents={allDay ? "none" : "auto"}
              style={{ opacity: allDay ? 0.4 : 1 }}
            >
              <View className="flex-1">
                <Field
                  label={t("cal.edit.fieldStart")}
                  iconName="clock"
                  value={allDay ? "—" : format(startAt, "HH:mm")}
                  onPress={allDay ? undefined : () => setPicker("startTime")}
                />
              </View>
              <View className="flex-1">
                <Field
                  label={t("cal.edit.fieldEnd")}
                  iconName="clock"
                  value={allDay ? "—" : format(endAt, "HH:mm")}
                  onPress={allDay ? undefined : () => setPicker("endTime")}
                  error={allDay ? undefined : timeError}
                />
              </View>
            </View>

            {allDay ? null : <HomeTimeNotice startAt={startAt} reading="here" />}

            <ConflictNotice conflicts={conflicts} seriesClashes={seriesClashes} />

            <Field
              label={t("cal.edit.fieldLocation")}
              iconName="map-pin"
              value={location}
              onChangeText={setLocation}
              placeholder="—"
            />

            <Field
              label={t("cal.edit.fieldNotes")}
              value={notes}
              onChangeText={setNotes}
              type="multiline"
              placeholder="—"
            />

            {recurrenceEditable ? (
              <>
                <RecurrenceRadio
                  label={t("cal.create.fieldRecurrence")}
                  value={recurrence}
                  onChange={setRecurrence}
                />

                {recurrence !== "none" ? (
                  <RecurrenceCountField
                    value={countText}
                    onChangeText={setCountText}
                    error={countError}
                  />
                ) : null}

                {recurrenceDirty ? (
                  <View className="rounded-xl bg-warning-soft px-3 py-2">
                    <Text variant="caption" tone="accentStrong">
                      {t("cal.edit.recurrenceAppliesToAll")}
                      {exceptionCount > 0
                        ? ` ${t("cal.edit.recurrenceLosesChanges", { count: exceptionCount })}`
                        : null}
                    </Text>
                  </View>
                ) : null}
              </>
            ) : null}

            <View
              style={{
                marginTop: 12,
                paddingTop: 18,
                borderTopWidth: 1,
                borderTopColor: theme.line,
              }}
            >
              <Button
                block
                label={t("cal.edit.save")}
                tone="primary"
                disabled={!canSave}
                onPress={() => void onSave()}
              />
            </View>
          </ScrollView>

          <DateTimePickerSheet
            mode={pickerMode}
            value={pickerValue}
            accessibilityLabel={picker ? t(rangeFieldLabelKey(picker)) : ""}
            onPick={(selected) => {
              if (picker) setRange((prev) => applyRangePick(prev, picker, selected));
            }}
            onClose={() => setPicker(null)}
          />
        </>
      )}
    </SafeAreaView>
  );
}
