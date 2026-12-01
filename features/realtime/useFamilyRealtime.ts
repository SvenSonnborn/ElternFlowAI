import type { QueryKey } from "@tanstack/react-query";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { useCurrentParent } from "@/features/auth";
import { supabase } from "@/features/supabase";

import type { FamilyChange } from "./normalize";
import type { RealtimeStatus } from "./status";

import { COALESCE_WINDOW_MS, mergeInvalidationKeys, splitByPendingMutations } from "./coalesce";
import { invalidationKeysFor, reconnectInvalidationKeys } from "./dispatch";
import { degradedDelayMs, shouldRefetchAfterResubscribe } from "./reconnect";
import { useRealtimeStatusStore } from "./status";
import { subscribeToFamilyChanges } from "./subscribe";

/**
 * Der eine Mountpunkt des Familien-Kanals.
 *
 * Aufgerufen in `ThemedStack` (app/_layout.tsx) und **nur dort**. Die
 * naheliegende Stelle wäre `useFamilyEvents` gewesen — so steht es im Issue —,
 * aber der Hook hat drei Aufrufer, zwei davon dauerhaft gemountet (Kalender und
 * Dashboard). Das wären drei Kanäle auf einem Topic für eine Wirkung, die
 * global ist (ADR-030 Decision 4). Der Aufruf steht **vor** `<AuthGate>` — warum,
 * steht am Aufruf in `ThemedStack`.
 *
 * Fünf Aufgaben, die zusammengehören, weil sie alle am selben Lebenszyklus
 * hängen: abonnieren, eingehende Änderungen 300 ms sammeln und einmal
 * invalidieren, nach einem Verbindungsverlust nachladen, den Degraded-Timer
 * stellen, den `<SyncNotice />` anzeigt, und einen Schlüssel zurückstellen,
 * solange eine eigene Mutation mit passendem `mutationKey` läuft — sonst
 * überschriebe ein Nachladen mitten im Schreibvorgang deren optimistischen
 * Cache-Patch (Spec §3).
 */
export function useFamilyRealtime(): void {
  const qc = useQueryClient();
  const parent = useCurrentParent();
  const familyId = parent.data?.family_id ?? null;

  const buffer = useRef<FamilyChange[]>([]);
  const deferred = useRef<QueryKey[]>([]);
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const degradeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousStatus = useRef<RealtimeStatus>("idle");

  useEffect(() => {
    const store = useRealtimeStatusStore.getState();

    if (!familyId) {
      store.setStatus("idle");
      store.setDegraded(false);
      previousStatus.current = "idle";
      // Nur unter __DEV__ befüllt (siehe onChange unten) — hier unter demselben
      // Wächter geleert, sonst zeigt der Debug-Screen nach einem Logout oder
      // Familienwechsel noch Row-Ids der vorigen Sitzung.
      if (__DEV__) store.clearChanges();
      return;
    }

    // Ein frischer Kanal darf keinen Verlaufszustand des alten erben: Meldet
    // der neue Kanal als ersten Status genau den, den der alte zuletzt hatte
    // (Fast Refresh, StrictMode, ein schneller Familienwechsel), wäre
    // `status !== previous` in handleStatus sonst fälschlich `false` — der
    // Degraded-Timer würde nie gestellt, und ein Kanal, der dann in
    // `subscribing` hängt, zeigte nie den Offline-Hinweis.
    previousStatus.current = "idle";
    store.setDegraded(false);

    // Das `await` in `subscribeToFamilyChanges` (setAuth) kann nach dem Unmount
    // durchlaufen. Ohne diesen Marker bliebe der eben erzeugte Kanal verwaist
    // stehen — sichtbar erst als doppelte Ereignisse nach dem nächsten Mount.
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;

    const flush = () => {
      flushTimer.current = null;
      const changes = buffer.current;
      buffer.current = [];
      release(invalidationKeysFor(changes));
    };

    // Der einzige Weg zu `invalidateQueries`, für das Sammelfenster wie für das
    // Nachladen nach einer Unterbrechung. Was zurückbleibt, prüft das nächste
    // Fenster erneut — über denselben `flushTimer`, also nur, solange eine
    // eigene Mutation läuft, und ohne Obergrenze: Auch eine pausierte Mutation
    // hält zurück, eine Frist brächte das Flackern zurück (Spec §3).
    const release = (keys: QueryKey[]) => {
      const { now, deferred: rest } = splitByPendingMutations(
        mergeInvalidationKeys([...deferred.current, ...keys]),
        (key) => qc.isMutating({ mutationKey: key }) > 0,
      );
      deferred.current = rest;
      for (const key of now) {
        void qc.invalidateQueries({ queryKey: key });
      }
      if (rest.length > 0 && flushTimer.current === null) {
        flushTimer.current = setTimeout(flush, COALESCE_WINDOW_MS);
      }
    };

    const handleStatus = (status: RealtimeStatus) => {
      // Der Callback hängt am Kanal, nicht am Effekt: `removeChannel` löst
      // erst nach dem Leave-Ack auf, und genau dort liefert das SDK `CLOSED`
      // aus — nach diesem Cleanup, aus einer toten Closure heraus. Ohne diesen
      // Guard schriebe sie noch `setStatus("closed")` und stellte einen
      // Degraded-Timer, den niemand mehr besitzt; bei einem Familienwechsel
      // verfälschte sie außerdem `previousStatus` für den gerade gestarteten
      // neuen Kanal.
      if (cancelled) return;

      const previous = previousStatus.current;
      previousStatus.current = status;
      useRealtimeStatusStore.getState().setStatus(status);

      // Nur bei einem tatsächlichen Wechsel neu stellen: Phoenix' interner
      // Rejoin-Backoff pendelt sich nach den ersten Versuchen auf konstant
      // 10s ein — exakt `DEGRADED_AFTER_MS`. Ein Reset bei jedem Callback,
      // auch ohne Statuswechsel, verwechselt eine Dauer mit einem Abstand: Ein
      // Kanal, der schneller als alle 10s denselben Status erneut meldet,
      // zeigte den Hinweis so nie.
      if (status !== previous) {
        if (degradeTimer.current) clearTimeout(degradeTimer.current);
        const delay = degradedDelayMs(status);
        degradeTimer.current =
          delay === null
            ? null
            : setTimeout(() => {
                useRealtimeStatusStore.getState().setDegraded(true);
              }, delay);
      }

      // Verpasste Broadcasts kommen nicht nach: nach einer Unterbrechung ist
      // der Cache stumm veraltet.
      if (shouldRefetchAfterResubscribe(previous, status)) {
        release(reconnectInvalidationKeys());
      }
    };

    void subscribeToFamilyChanges({
      client: supabase,
      familyId,
      onChange: (change) => {
        // Dieselbe Absicherung wie in `handleStatus`: Der Callback hängt am
        // Kanal, nicht am Effekt, und kann nach diesem Cleanup noch feuern.
        if (cancelled) return;
        buffer.current.push(change);
        if (flushTimer.current === null) {
          flushTimer.current = setTimeout(flush, COALESCE_WINDOW_MS);
        }
        // Grundlage für den Realtime-Debug-Screen: Der öffnet seit einer
        // Korrektur in Task 6 keinen eigenen Kanal mehr — ein zweites Abo auf
        // demselben Topic entsorgte den hier gehaltenen sofort wieder
        // (`subscribeToFamilyChanges` räumt jeden Altkanal mit passendem
        // `subTopic` ab). Er liest stattdessen aus diesem Ringpuffer mit.
        if (__DEV__) useRealtimeStatusStore.getState().pushChange(change);
      },
      onStatus: handleStatus,
    }).then(
      (cleanup) => {
        if (cancelled) {
          cleanup();
          return;
        }
        unsubscribe = cleanup;
      },
      (error: unknown) => {
        // Eine Absicherung, kein erwarteter Weg: `setAuth()` lehnt weder ohne
        // Sitzung noch ohne Netz ab, es fängt Fehler beim Holen des Tokens
        // selbst ab und nimmt den zuletzt bekannten (ADR-052). Lehnt der
        // Aufbau trotzdem ab, dann bevor `onStatus` je gerufen wurde: Ohne
        // diesen Zweig bliebe der Status auf seinem vorherigen Wert stehen
        // (typisch `idle`) und niemand erführe vom gescheiterten Aufbau.
        console.error("[useFamilyRealtime] Kanal konnte nicht aufgebaut werden", { error });
        if (!cancelled) handleStatus("error");
      },
    );

    return () => {
      cancelled = true;
      unsubscribe?.();
      if (flushTimer.current) clearTimeout(flushTimer.current);
      if (degradeTimer.current) clearTimeout(degradeTimer.current);
      flushTimer.current = null;
      degradeTimer.current = null;
      buffer.current = [];
      deferred.current = [];
    };
  }, [familyId, qc]);
}
