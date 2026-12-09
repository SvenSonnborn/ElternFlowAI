/**
 * Sperrt einen Knopf, der schreibt oder weiterführt, gegen einen zweiten Tap,
 * der ankommt, bevor `isPending` des ersten sichtbar wird. Gilt für jeden
 * solchen Knopf, nicht nur für den, an dem es zuerst auftrat.
 *
 * `mutation.isPending` reicht dafür nicht als alleinige Quelle: Ein zweiter
 * Tap in derselben Render-Runde wie der erste liest ihn unter Umständen noch
 * als `false`, weil der Zustand erst mit dem nächsten Render greift.
 * `createSubmitLock` sperrt stattdessen synchron in einer Closure,
 * unabhängig von React-Renderzyklen.
 *
 * Herleitung am Beispiel Kalender: `EventCreateScreen` und `EventEditScreen`
 * schließen sofort per `router.back()`, bevor die Mutation beantwortet ist
 * (Decision 5 der Optimistic-UI-Spec); in der Schließanimation (~300ms) bleibt
 * „Speichern" bedienbar. Genau diese Lücke hat real zu doppelt angelegten
 * Terminen geführt, nachdem ein früherer `!createMutation.isPending`-Guard als
 * „nie sichtbar wahr" entfernt wurde.
 *
 * Eine kleine Fabrik statt einer nackten `useRef(false)`-Prüfung im Screen,
 * damit die Sperr-/Entsperr-Regel — einmal sperren, erst ein expliziter
 * `unlock()` gibt sie wieder frei — als eigener, ohne Komponenten-Rendering
 * testbarer Vertrag steht. Genau dieser Vertrag ist es, der beim nächsten
 * Aufräumen sonst wieder für „redundant" gehalten werden könnte.
 */
export interface SubmitLock {
  /**
   * `true` und sperrt, wenn die Sperre noch offen war; sonst `false`, ohne
   * etwas zu verändern. Der Aufrufer muss dieses Ergebnis vor dem eigentlichen
   * Absenden prüfen — ein `false` bedeutet: ein Tap läuft (oder lief) bereits.
   */
  tryLock: () => boolean;
  /**
   * Gibt die Sperre wieder frei. Nur für Pfade, die **vor** dem eigentlichen
   * Absenden abbrechen — z. B. der Serien-Scope-Dialog in `EventEditScreen`,
   * den der Nutzer abbricht, bevor die Mutation überhaupt startet. Der
   * Fehler-Retry im Toast (`save()` in beiden Screens) ruft das bewusst nie:
   * Das Sheet ist zu diesem Zeitpunkt längst unmontiert, ein erneuter Tap auf
   * denselben Button ist gar nicht mehr möglich.
   */
  unlock: () => void;
}

/** Erzeugt eine frische, ungesperrte `SubmitLock`-Instanz. */
export function createSubmitLock(): SubmitLock {
  let locked = false;
  return {
    tryLock() {
      if (locked) return false;
      locked = true;
      return true;
    },
    unlock() {
      locked = false;
    },
  };
}
