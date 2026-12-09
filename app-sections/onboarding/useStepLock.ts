import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import { createSubmitLock, type SubmitLock } from "@/app-sections/shared";

/**
 * Eine Sperre pro Onboarding-Schritt, die alle Vorwärts-Knöpfe des Screens
 * teilen: Wer „Weiter“ und „Überspringen“ kurz nacheinander tippt, löst nur
 * eine Aktion aus. Pro Knopf wäre zu wenig, weil die beiden einander
 * ausschließen und dieselbe Navigation anstoßen.
 *
 * Freigegeben wird nicht im `finally` der Aktion, sondern wenn der Screen den
 * Fokus (wieder) bekommt. Nach erfolgreichem Verlassen läuft die
 * Übergangsanimation noch eine Weile; ein Freigeben im `finally` machte den
 * Knopf in dieser Zeit wieder bedienbar (Lücke 2 der Spec). Der Screen bleibt
 * gesperrt, bis man auf ihn zurückkommt.
 *
 * Wer nach einem Fehler, abgebrochenem Dialog oder abgelaufenem Link auf dem
 * Screen bleibt, ruft `unlock()` selbst: Der Fokus ändert sich dann nicht.
 *
 * Spec: `docs/superpowers/specs/2026-12-09-onboarding-doppeltippen-design.md`.
 */
export function useStepLock(): SubmitLock {
  const [lock] = useState(createSubmitLock);
  useFocusEffect(
    useCallback(() => {
      lock.unlock();
    }, [lock]),
  );
  return lock;
}
