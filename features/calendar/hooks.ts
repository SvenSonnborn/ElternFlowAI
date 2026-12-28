import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { addDays, endOfMonth, startOfMonth } from "date-fns";
import { useMemo } from "react";

import type { Database } from "@/features/supabase/database.types";

import { useTheme } from "@/design-system/ThemeProvider";
import { useIsSignedIn } from "@/features/auth/session";
import { loadFailed } from "@/features/shared";

import type { EventWithRelations } from "./expand";
import type { DaySegment } from "./spans";
import type { CalendarOccurrence, MarkedDates } from "./types";

import { eventLookupWindow, pickOccurrence, pickRuleOccurrence } from "./eventWindow";
import { expandEvents } from "./expand";
import { useOptimisticEvents, visibleOccurrences } from "./optimisticEvents";
import { usePendingEventDeletes } from "./pendingDeletes";
import { calendarKeys, fetchEventById, fetchEventsInRange, fetchEventTypes } from "./queries";
import { toDayMarkings, toDaySegments } from "./spans";

type EventTypeRow = Database["public"]["Tables"]["event_types"]["Row"];

/** Referenzstabil, damit `data` nicht bei jedem Render ein neues Array ist. */
const NO_OCCURRENCES: CalendarOccurrence[] = [];

interface UseFamilyEventsResult {
  data: CalendarOccurrence[];
  /** One entry per covered calendar day, clipped to the same window as `data`. */
  segments: DaySegment[];
  /**
   * Ob die Query für diese Range je Serverdaten hatte (`query.data !== undefined`).
   * Das ist bewusst mehr als „nicht lädt, kein Fehler“: React Query behält die
   * letzten Daten, wenn ein Neuladen scheitert, und `error` ist dann gesetzt —
   * wer daran die Anzeige knüpft (Dashboard, vorher `isLoading`/`error`), blendet
   * einen belegten Stand aus. Ohne Daten kann auch ein Overlay-Eintrag in
   * `data` stehen; `hasData` bleibt dann `false`, denn über den Tag sagt er
   * nichts.
   */
  hasData: boolean;
  /** Nie Daten und ein Versuch gescheitert, siehe `loadFailed` in features/shared. */
  loadFailed: boolean;
  /** Ohne Daten wahr, solange ein Abruf läuft, also auch beim erneuten Versuch. */
  isLoading: boolean;
  /** Auf `() => void` verengt, wie bei `useFamilyTasks`. */
  refetch: () => void;
}

/**
 * Alle Termine vom Anfang von `firstMonth` bis zum Ende von `lastMonth`, mit
 * jeweils 7 Tagen Puffer. Kalender-Tab und Dashboard rufen mit einem Monat auf;
 * die Kollisionsprüfung im Termin-Formular reicht den Monat des Terminendes nach,
 * bei einer Serie den Monat, in dem ihr Prüffenster endet (`seriesCheckEnd`).
 *
 * Das Fenster hängt an den Referenzen der beiden `Date`s. Wer eines berechnet,
 * memoisiert es, sonst rechnet jeder Render das ganze Fenster neu.
 *
 * Das Fenster folgt Monatsgrenzen, nicht der geprüften Spanne: Endet ein Termin
 * im Monat seines Starts, ist der Key genau der des Kalender-Tabs und trifft
 * dessen Cache, und eine Uhrzeit-Änderung im Formular erzeugt keinen neuen Key.
 * Nur wer eine Monatsgrenze überquert, löst einen Fetch aus.
 *
 * Keine Obergrenze für die Spanne: Ein späteres Ende lädt nur die Termine bis
 * dorthin dazu, und die Expansion wächst linear mit dem Fenster. Ein Fenster über mehrere Monate ist eine weitere Range-Query
 * unter `calendarKeys.eventsRoot` und damit eine eigene Ansicht im Sinne von
 * [ADR-051](../../docs/decision-log.md); Realtime, Mutationen und
 * `visibleOccurrences` greifen ohne Sonderfall.
 *
 * Gibt die Menge **gefiltert nach Undo-Status** zurück: wenn ein Termin gerade
 * gelöscht wird, steht er im Filter und ist **nicht** in `data` — obwohl die
 * Query ihn nachgeladen hat. Das ist Absicht (Decision 1 der Spec): die Zeile
 * bleibt im Cache, wird nur ausgeblendet, solange die Undo-Aktion möglich ist.
 *
 * Die Menge enthält zusätzlich **optimistische Änderungen** — inklusive Termine,
 * deren Zeilen es serverseitig noch gar nicht gibt. Ein Eintrag bleibt auch nach
 * der Bestätigung durch den Server stehen, bis die Daten **dieser Ansicht**
 * neuer sind als das Speichern (siehe `visibleOccurrences`); scheitert das
 * Neuladen, bleibt die gespeicherte Änderung sichtbar.
 */
export function useFamilyEvents(
  firstMonth: Date,
  lastMonth: Date = firstMonth,
): UseFamilyEventsResult {
  const { theme } = useTheme();
  const signedIn = useIsSignedIn();

  const { rangeStart, rangeEnd } = useMemo(() => {
    const s = addDays(startOfMonth(firstMonth), -7);
    const e = addDays(endOfMonth(lastMonth), 7);
    return { rangeStart: s, rangeEnd: e };
  }, [firstMonth, lastMonth]);

  const query = useQuery({
    queryKey: calendarKeys.range(rangeStart.toISOString(), rangeEnd.toISOString()),
    queryFn: () => fetchEventsInRange(rangeStart, rangeEnd),
    enabled: signedIn,
  });

  const pending = usePendingEventDeletes();
  const optimistic = useOptimisticEvents();

  // Nur die Serverdaten expandieren, damit ein Refetch mit gleichen Daten
  // (gleiche `data`-Referenz dank Structural Sharing) nicht neu rechnet.
  // Fehlende Serverdaten sind eine leere Expansion, kein Abbruch: Ein früher
  // `return NO_OCCURRENCES` überspränge auch das optimistische Overlay —
  // legt der Nutzer einen Termin an und wischt sofort in einen Monat ohne
  // eigenen Query-Cache-Eintrag (neue Range-Query, Kaltstart), wäre der
  // gerade angelegte Termin bis zum Fetch unsichtbar. `NO_OCCURRENCES` statt
  // `[]`, damit die Referenz stabil bleibt, solange weder Serverdaten noch
  // ein gültiger Eintrag vorliegen — `visibleOccurrences` gibt seine Eingabe
  // unverändert zurück, solange in dieser Ansicht kein Eintrag gilt und keine
  // Löschung offen ist.
  const expanded = useMemo(
    () => (query.data ? expandEvents(query.data, rangeStart, rangeEnd, theme) : NO_OCCURRENCES),
    [query.data, rangeStart, rangeEnd, theme],
  );

  const data = useMemo(
    // `dataUpdatedAt` steht eigens in den Abhängigkeiten: Ein Refetch mit
    // gleichen Daten behält dank Structural Sharing dieselbe `data`-Referenz,
    // schiebt aber `dataUpdatedAt` vor — und das entscheidet, ob ein
    // gespeicherter Eintrag in dieser Ansicht noch gilt (`appliesToView`).
    () =>
      visibleOccurrences({
        expanded,
        view: { dataUpdatedAt: query.dataUpdatedAt, rows: query.data },
        pending,
        optimistic,
        expand: (rows) => expandEvents(rows, rangeStart, rangeEnd, theme),
      }),
    [expanded, query.dataUpdatedAt, query.data, rangeStart, rangeEnd, theme, optimistic, pending],
  );

  const segments = useMemo(
    () => toDaySegments(data, rangeStart, rangeEnd),
    [data, rangeStart, rangeEnd],
  );

  return {
    data,
    segments,
    hasData: query.data !== undefined,
    loadFailed: loadFailed(query),
    isLoading: query.isLoading,
    refetch: () => void query.refetch(),
  };
}

interface UseEventResult {
  data: CalendarOccurrence | null;
  /**
   * Dieselbe Occurrence wie `data`, aber so, wie die Regel sie erzeugt — siehe
   * `pickRuleOccurrence`. Bei einer per Override verschobenen Occurrence weicht
   * sie in Datum, Uhrzeit und Texten von `data` ab. `null`, wenn `data` `null`
   * ist.
   *
   * Geschlüsselt auf `data.occurrenceKey`, nicht auf den Routen-Schlüssel: Ohne
   * `occ` ist `data` die erste **aufgelöste** Occurrence, und ist die erste der
   * Regel abgesagt, ist das eine spätere — die bloße Regel lieferte für einen
   * fehlenden Schlüssel ihre erste, einen anderen Tag.
   */
  ruleOccurrence: CalendarOccurrence | null;
  /**
   * Die geladene Master-Zeile mit ihren Exceptions, für die Vorschau der ganzen
   * Serie (`previewSeries`): Eine Occurrence kennt ihre Geschwister nicht.
   */
  row: EventWithRelations | null;
  isLoading: boolean;
  error: unknown;
}

export function useEvent(id: string, occurrenceKey?: string): UseEventResult {
  const { theme } = useTheme();
  const signedIn = useIsSignedIn();

  const query = useQuery({
    queryKey: calendarKeys.one(id),
    queryFn: () => fetchEventById(id),
    enabled: signedIn && !!id,
  });

  const occurrence = useMemo<CalendarOccurrence | null>(() => {
    const row = query.data;
    if (!row) return null;
    // Das Fenster deckt den angeforderten Regel-Tag in `row.timezone` ab, siehe
    // `eventLookupWindow`.
    const { start, end } = eventLookupWindow(row, occurrenceKey);
    const expanded = expandEvents([row], start, end, theme);
    // Match auf `occurrenceKey`, nicht auf das aufgelöste Anzeigedatum: Der
    // Routen-Parameter `occ` benennt die Exception-Zeile (ADR-034). Links von
    // vor ADR-034 tragen ein Datum in der Gerätezone des Erstellers und können
    // die Nachbar-Occurrence treffen, siehe docs/TODO.md.
    return pickOccurrence(expanded, occurrenceKey);
  }, [query.data, occurrenceKey, theme]);

  const ruleOccurrence = useMemo<CalendarOccurrence | null>(() => {
    const row = query.data;
    if (!row || !occurrence) return null;
    return pickRuleOccurrence(row, occurrence.occurrenceKey, theme);
  }, [query.data, occurrence, theme]);

  return {
    data: occurrence,
    ruleOccurrence,
    row: query.data ?? null,
    // Nicht `query.isLoading`: Offline pausiert der erste Abruf, und das hieße „Termin fehlt“.
    isLoading: query.isPending && query.fetchStatus !== "idle",
    error: query.error,
  };
}

export function useEventTypes(): UseQueryResult<EventTypeRow[], Error> {
  const signedIn = useIsSignedIn();
  return useQuery({
    queryKey: calendarKeys.types,
    queryFn: fetchEventTypes,
    enabled: signedIn,
    staleTime: 5 * 60_000,
  });
}

export function useMarkedDates(
  segments: DaySegment[],
  selectedDate: string,
  selectedColor: string,
): MarkedDates {
  return useMemo(
    () => toDayMarkings(segments, selectedDate, selectedColor),
    [segments, selectedDate, selectedColor],
  );
}
