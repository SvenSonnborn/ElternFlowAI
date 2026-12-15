import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import { createSubmitLock, type SubmitLock } from "./submitLock";

/**
 * Eine Sperre pro Screen, die alle Schreib-Knöpfe des Screens teilen: Wer
 * zwei Knöpfe kurz nacheinander tippt (oder einen doppelt), löst nur eine
 * Aktion aus. Pro Knopf wäre zu wenig, weil sich die Knöpfe eines Screens
 * meist ausschließen oder dieselbe Navigation anstoßen. `isPending` und
 * `disabled` greifen erst mit dem nächsten Render ([ADR-071](../../docs/decision-log.md));
 * `tryLock()` sperrt synchron und gehört als erste Zeile in den Handler.
 *
 * Freigegeben wird nicht im `finally` der Aktion, sondern wenn der Screen den
 * Fokus (wieder) bekommt. Nach erfolgreichem Verlassen läuft die
 * Übergangsanimation noch eine Weile; ein Freigeben im `finally` machte den
 * Knopf in dieser Zeit wieder bedienbar (Lücke 2 der Spec). Der Screen bleibt
 * gesperrt, bis man auf ihn zurückkommt.
 *
 * Wer nach einem Fehler, abgebrochenem Dialog oder Erfolg auf dem Screen
 * bleibt, ruft `unlock()` selbst: Der Fokus ändert sich dann nicht.
 *
 * Specs: `docs/superpowers/specs/2026-12-09-onboarding-doppeltippen-design.md`,
 * `docs/superpowers/specs/2026-12-15-schreib-knoepfe-sperren-design.md`.
 */
export function useScreenLock(): SubmitLock {
  const [lock] = useState(createSubmitLock);
  useFocusEffect(
    useCallback(() => {
      lock.unlock();
    }, [lock]),
  );
  return lock;
}
