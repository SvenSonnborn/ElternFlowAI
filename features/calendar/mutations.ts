import { useMutation, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/features/supabase";

import type { EventWithRelations } from "./expand";

import { EventConflictError, EventNotFoundError } from "./errors";
import {
  createRecordingEventOps,
  createSupabaseApplyEventChange,
  type ApplyEventChange,
  type EventChangeStep,
} from "./eventChange";
import {
  canApplyOptimistically,
  confirmEventSave,
  useOptimisticEventsStore,
  type OptimisticContext,
  type OptimisticSeries,
  type OptimisticUpdate,
} from "./optimisticEvents";
import { calendarKeys, fetchEventById } from "./queries";
import {
  applyDeleteScope,
  applyEditScope,
  type EditScope,
  type EventChanges,
  type RecurrenceChanges,
} from "./recurrence";
import { projectSeries } from "./seriesProjection";
import { occurrenceVersion, parseOccurrenceVersion } from "./version";

export {
  useCreateEvent,
  recurrenceToRrule,
  rruleToRecurrence,
  parseRecurrenceCount,
  type CreateEventVars,
  type RecurrenceOption,
  type RruleFields,
} from "./createMutation";

export interface DeleteEventVars {
  scope: EditScope;
  eventId: string;
  /** Der Schlüssel der betroffenen Occurrence — die Zeile in `event_exceptions` (ADR-034). */
  occurrenceKey: string;
  isRecurring: boolean;
  /**
   * Der Stand, den der Screen beim Laden gesehen hat (`CalendarOccurrence.version`).
   * Weicht er beim Schreiben ab, hat jemand anderes dazwischen geschrieben —
   * das prüft `apply_event_change` in derselben Transaktion wie das Schreiben.
   */
  baseVersion: string;
  /**
   * Die Kennung dieser Nutzer-Absicht, eine zufällige UUID (Spec §6). Erzeugt
   * wird sie dort, wo die `vars` entstehen (`newRequestId` in
   * `app-sections/shared`), nicht hier: Nur der Aufrufer weiß, ob ein Senden
   * eine neue Absicht ist oder dieselbe noch einmal. Dieselbe Absicht erneut zu
   * senden — „Erneut versuchen", das stille Nachspeichern nach einem Konflikt —
   * trägt dieselbe Kennung; der Server meldet dann `already_applied`, statt ein
   * zweites Mal zu schreiben. Nach einem Konflikt ist nichts verbucht, die
   * Kennung darf also mit neuer `baseVersion` wiederkommen.
   */
  requestId: string;
}

export interface UpdateEventVars extends DeleteEventVars {
  changes: EventChanges;
  recurrence?: RecurrenceChanges | null;
  /**
   * Die Werte der neuen Serie bei „dieser und folgende" auf einer Occurrence
   * mit Override (Spec 2026-12-08, Nr. 7), Bedeutung wie
   * `ApplyEditScopeArgs.tailChanges`. Steht hier und nicht nur im
   * Schreibpfad, weil auch `onMutate` sie braucht: Die Anzeige muss zeigen,
   * was das Speichern schreibt, und die Folgetermine schreibt es aus diesen
   * Werten, nicht aus `changes`. Erneutes Senden („Erneut versuchen", „Deine
   * Fassung speichern") reicht sie mit `{ ...vars }` unverändert weiter.
   */
  tailChanges?: EventChanges | null;
  /**
   * Bedeutung wie `ApplyEditScopeArgs.tailFollowsDay`. Der Screen setzt es, weil
   * nur er weiß, auf welchem Tag das Formular geöffnet wurde.
   */
  tailFollowsDay?: boolean;
  /**
   * Die Zone des Termins (`events.timezone`), für `canApplyOptimistically`s
   * Datumsvergleich (Befund C, PR #121) — nicht für den eigentlichen
   * Schreibpfad: `updateEvent` liest die Zone dafür aus dem frisch
   * geladenen `master`, nicht aus `vars`. `onMutate` läuft aber vor diesem
   * Fetch, der Aufrufer muss die Zone also mitschicken.
   */
  timezone: string;
}

/**
 * Was `updateEvent`/`deleteEvent` von außen brauchen. `fetchMaster` lädt die
 * Zeile in der Form von `EVENT_SELECT` — dieselbe, die der Konflikt-Dialog aus
 * `EventConflictError.row` expandiert. `applyChange` ist im Betrieb
 * `createSupabaseApplyEventChange(supabase)`; die Tests setzen ihre eigenen ein.
 */
export interface UpdateEventDeps {
  fetchMaster: (eventId: string) => Promise<EventWithRelations | null>;
  applyChange: ApplyEventChange;
}

/**
 * Lädt den Master, zeichnet die Schritte des Scopes auf und schickt sie in
 * einem Aufruf an `apply_event_change` (Spec §5.4).
 *
 * Der Fetch bleibt, weil die Schritte aus dem Master berechnet werden (Anker,
 * verbrauchte Vorkommen, Zone). Den Versionsvergleich macht dagegen der Server,
 * gegen `vars.baseVersion` — also gegen das, was das Formular gesehen hat. Weil
 * `updated_at` nie zurückläuft, prüft das zugleich, dass die Schritte aus einem
 * unveränderten Master stammen: Hat sich der Master zwischen Formular und
 * Fetch geändert, weicht er auch von `baseVersion` ab.
 *
 * Ein fehlender Master endet ohne RPC als `EventNotFoundError` — es gäbe
 * nichts, woraus sich Schritte berechnen ließen.
 */
export async function updateEvent(vars: UpdateEventVars, deps: UpdateEventDeps): Promise<void> {
  const master = await deps.fetchMaster(vars.eventId);
  if (!master) {
    throw new EventNotFoundError(vars.eventId);
  }
  const { ops, steps } = createRecordingEventOps({
    eventId: vars.eventId,
    occurrenceKey: vars.occurrenceKey,
  });
  await applyEditScope({
    scope: vars.scope,
    eventId: vars.eventId,
    occurrenceKey: vars.occurrenceKey,
    isRecurring: vars.isRecurring,
    master,
    changes: vars.changes,
    recurrence: vars.recurrence,
    tailChanges: vars.tailChanges,
    tailFollowsDay: vars.tailFollowsDay,
    ops,
  });
  await applySteps(vars, steps, deps);
}

/** Derselbe Ablauf wie `updateEvent`, mit `applyDeleteScope` — siehe dort. */
export async function deleteEvent(vars: DeleteEventVars, deps: UpdateEventDeps): Promise<void> {
  const master = await deps.fetchMaster(vars.eventId);
  if (!master) {
    throw new EventNotFoundError(vars.eventId);
  }
  const { ops, steps } = createRecordingEventOps({
    eventId: vars.eventId,
    occurrenceKey: vars.occurrenceKey,
  });
  await applyDeleteScope({
    scope: vars.scope,
    eventId: vars.eventId,
    occurrenceKey: vars.occurrenceKey,
    isRecurring: vars.isRecurring,
    master,
    ops,
  });
  await applySteps(vars, steps, deps);
}

/** Ein Fehler mit SQLSTATE, wie PostgREST ihn liefert. */
function sqlState(err: unknown): string | null {
  if (typeof err !== "object" || err === null || !("code" in err)) return null;
  return typeof err.code === "string" ? err.code : null;
}

/**
 * Schickt die Schritte und bildet die Fehler der Funktion auf die bestehenden
 * Klassen ab — auf `code`, nie auf den HTTP-Status: PostgREST liefert `EF409`,
 * `EF404` und `22023` gleichermaßen als 400.
 *
 * - `EF409`: Der gesehene Stand weicht ab. Nachgelesen wird, weil der
 *   Konflikt-Dialog die fremde Fassung braucht und „Deine Fassung speichern"
 *   eine frische Basis-Version. Ist der Master inzwischen weg, ist das „nicht
 *   gefunden", nicht „geändert". Ein Fehler der Nachlese geht unverändert
 *   weiter, statt als Konflikt verkleidet zu werden.
 * - `EF404`: Termin gelöscht oder per RLS unsichtbar.
 * - `42501`: Kommt auf drei Wegen, und auf keinem bleibt etwas geschrieben.
 *   RLS lehnt einen Insert-Schritt ab (Exception-Upsert, Split), weil der
 *   Aufrufer seine Familie mitten im Aufruf verloren hat — die Transaktion
 *   rollt zurück. Oder das JWT trägt kein `sub`, und die Funktion bricht in
 *   ihrem ersten Schritt ab. Oder die Anfrage kommt ganz ohne Sitzung an
 *   (abgemeldet, Refresh gescheitert) und läuft als `anon`, das kein execute
 *   auf die Funktion hat. Jedes Mal erreicht dieser Aufrufer den Termin nicht
 *   mehr, und ein Fetch hätte ihn per RLS ebenso wenig gefunden — deshalb
 *   `EventNotFoundError` wie bei `EF404`. Ein abgelaufenes JWT landet nicht hier:
 *   supabase-js erneuert den Token vor der Anfrage, und ein trotzdem
 *   abgelaufenes weist PostgREST vor dem Funktionsaufruf mit `PGRST303`
 *   (HTTP 401) ab — das bleibt bei „Alles andere".
 * - Alles andere (`40P01` nach einem Deadlock, `22023` als Client-Fehler, ein
 *   Netzwerkfehler) bleibt unverändert und landet in `mapEventError`. Nach
 *   `40P01` hat der Server zurückgerollt, ein Retry mit derselben Kennung ist
 *   also sicher.
 */
async function applySteps(
  vars: DeleteEventVars,
  steps: EventChangeStep[],
  deps: UpdateEventDeps,
): Promise<void> {
  try {
    await deps.applyChange({
      requestId: vars.requestId,
      eventId: vars.eventId,
      occurrenceKey: vars.occurrenceKey,
      seen: parseOccurrenceVersion(vars.baseVersion),
      steps,
    });
  } catch (err) {
    const code = sqlState(err);
    if (code === "EF409") {
      const current = await deps.fetchMaster(vars.eventId);
      if (!current) throw new EventNotFoundError(vars.eventId);
      throw new EventConflictError(current);
    }
    if (code === "EF404" || code === "42501") {
      throw new EventNotFoundError(vars.eventId);
    }
    throw err;
  }
}

/**
 * Löscht einen Termin. Ein Overlay-Eintrag (`kind: "delete"`) entsteht erst
 * bei Erfolg und gleich in der Phase „gespeichert"; bis dahin blendet im
 * Undo-Ablauf der Pending-Delete-Store den Termin aus. `onSuccess` läuft,
 * bevor `mutateAsync` auflöst und der Pending-Delete-Store freigibt — so liegt
 * kein Frame ohne Ausblendung dazwischen, auch wenn das Neuladen danach
 * scheitert ([ADR-051](../../docs/decision-log.md) Decision 5).
 *
 * Auf das Neuladen wartet niemand (ADR-051, Consequences zum Warten): `useSignOut` →
 * `flush()` braucht nur das abgeschlossene DELETE, und ein hängendes Laden hielte das
 * Abmelden sonst bis zum Watchdog des Pending-Delete-Stores auf. Kein `onError`: Vor dem
 * Erfolg gibt es keinen Eintrag, den ein Fehler entfernen müsste.
 *
 * `onMutate` merkt sich die Generation des Stores: Ohne Eintrag zeigte sich ein `clear()`
 * (Abmelden) sonst nicht, und ein später Erfolg legte im Cache des nächsten Kontos einen an.
 */
export function useDeleteEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: DeleteEventVars) => {
      await deleteEvent(vars, {
        fetchMaster: fetchEventById,
        applyChange: createSupabaseApplyEventChange(supabase),
      });
    },
    onMutate: () => ({ generation: useOptimisticEventsStore.getState().generation }),
    onSuccess: (_data, vars, context) => {
      // Der Cache gehört schon dem nächsten Konto: nichts anlegen, nichts neu laden.
      if (context.generation !== useOptimisticEventsStore.getState().generation) return;
      confirmEventSave(qc, {
        payload: {
          kind: "delete",
          eventId: vars.eventId,
          occurrenceKey: vars.occurrenceKey,
          scope: vars.scope,
        },
      });
    },
  });
}

/**
 * Bearbeitet einen Termin und zeigt die Änderungen sofort im Kalender, statt auf
 * die Server-Antwort zu warten. `onMutate` schreibt einen Overlay-Eintrag
 * (`kind: "update"`) in den Store, der die geänderten Felder anwendet — es sei
 * denn, `canApplyOptimistically` verneint (siehe dort). Bei Erfolg bestätigt
 * `confirmEventSave` den Eintrag und stößt das Neuladen nur an: Der Eintrag
 * gilt weiter in jeder Ansicht, deren Daten älter sind als das Speichern, und
 * scheitert das Neuladen, bleibt die Änderung sichtbar
 * ([ADR-051](../../docs/decision-log.md) Decision 1 und 4).
 *
 * **Zwei Wege.** Eine Regeländerung (`vars.recurrence`) und „Alle" auf einer
 * Serie rechnen die Serie vor: `projectSeries` lässt den echten
 * `applyEditScope` gegen den Master aus `calendarKeys.one(id)` laufen und
 * legt das Ergebnis als `series`-Eintrag ab, der die Occurrences der Serie
 * ersetzt (Spec 2026-11-30 §1). Jede andere Änderung bleibt beim Patch
 * (`kind: "update"`), den `canApplyOptimistically` freigibt. Dorthin fällt
 * auch der erste Weg zurück: bei fehlendem Master, abweichender Version oder
 * wenn `projectSeries` einen Schritt nicht nachbilden kann (`null`). Ein
 * Rückfall mit Regeländerung oder geändertem Datum heißt weiterhin: gar kein
 * Eintrag, der Refetch bringt die Korrektur.
 *
 * **Warum die Versionsprüfung.** `occurrenceVersion(master, occurrenceKey)`
 * muss `vars.baseVersion` gleichen, sonst gilt der Cache-Master nicht. Nach
 * einem Konflikt landet `err.row` nie in `calendarKeys.one(id)`; ein
 * veralteter Master projizierte dann die falsche Serie.
 *
 * `onMutate` ist `async`, weil `projectSeries` es ist; TanStack Query wartet
 * darauf. Es hat kein `try/catch` — ein Wurf wäre derselbe wie in
 * `mutationFn`.
 */
export function useUpdateEvent() {
  const qc = useQueryClient();
  const add = useOptimisticEventsStore((state) => state.add);
  const remove = useOptimisticEventsStore((state) => state.remove);

  return useMutation({
    mutationFn: async (vars: UpdateEventVars) => {
      await updateEvent(vars, {
        fetchMaster: fetchEventById,
        applyChange: createSupabaseApplyEventChange(supabase),
      });
    },
    onMutate: async (vars): Promise<OptimisticContext | undefined> => {
      if (vars.recurrence || (vars.isRecurring && vars.scope === "all")) {
        const master = qc.getQueryData<EventWithRelations>(calendarKeys.one(vars.eventId));
        if (master && occurrenceVersion(master, vars.occurrenceKey) === vars.baseVersion) {
          const row = await projectSeries(master, {
            scope: vars.scope,
            eventId: vars.eventId,
            occurrenceKey: vars.occurrenceKey,
            isRecurring: vars.isRecurring,
            changes: vars.changes,
            recurrence: vars.recurrence,
          });
          if (row) {
            const payload: OptimisticSeries = { kind: "series", eventId: vars.eventId, row };
            return { id: add(payload), payload };
          }
        }
      }
      // Lieber gar nichts zeigen als die Nicht-Änderung dessen, was der Nutzer
      // gerade geändert hat — siehe `canApplyOptimistically`.
      if (!canApplyOptimistically(vars)) return undefined;
      const payload: OptimisticUpdate = {
        kind: "update",
        eventId: vars.eventId,
        occurrenceKey: vars.occurrenceKey,
        scope: vars.scope,
        changes: vars.changes,
        // Wie das Schreib-Gate in `applyEditScope`: nur „dieser und folgende“.
        ...(vars.tailChanges && vars.scope === "forward" && vars.isRecurring
          ? { tailChanges: vars.tailChanges }
          : {}),
      };
      return { id: add(payload), payload };
    },
    onSuccess: (_data, _vars, context) => {
      confirmEventSave(qc, context);
    },
    onError: (_err, _vars, context) => {
      // **Kein Neuladen nach einem Fehler.** Serverseitig ist nichts passiert,
      // das Neuladen brächte dieselben Daten zurück. Und wer hier darauf
      // wartete, hielte den Fehler-Toast auf: TanStack wartet `onError` und
      // `onSettled` ab, **dann erst** lehnt `mutateAsync` ab — bei toter
      // Verbindung hinter einem Laden, das mit `retry: 1` und Backoff ins
      // Leere läuft. Im Funkloch sähe der Nutzer seine Änderung kommen und wieder
      // gehen, ohne ein Wort dazu.
      if (context) remove(context.id);
    },
  });
}
