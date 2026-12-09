# Doppeltippen im Onboarding und im Familie-Tab — Design

Kurzes Design für den Branch `fix/onboarding-doppeltippen` (Roadmap Schritt 13, TODO „Doppeltes Tippen auf
‚Weiter‘ im Onboarding ist nicht abgefangen“).

## Warum

Ein schnelles Doppeltippen legt Daten doppelt an oder überspringt Schritte: zwei Kinder in Schritt 4, zwei
`create_family`-Aufrufe in Schritt 2 (der zweite scheitert mit `23505` und schickt über `router.replace("/(tabs)")`
an Schritt 3 und 4 vorbei), zwei Einladungen im Familie-Tab. Nachgestellt im Test: Zwei Taps vor dem nächsten
Render schicken `create_family` zweimal.

## Ursache

Die Knöpfe sperren sich über `isPending` aus dem Render-Closure. Das greift erst mit dem nächsten Render, also
gibt es zwei Lücken:

1. **Vor dem Render:** Ein zweiter Tap in derselben Render-Runde liest `isPending` noch als `false`.
2. **Nach dem Erfolg:** Ist die Mutation fertig, ist der Knopf wieder frei, während der nächste Schritt noch
   hereinfährt. In Schritt 2 ersetzt die Bearbeiten-Maske nach dem Gründen die Gründen-Maske mit einem frischen,
   freien „Weiter“.

„Überspringen“, „Später“ und die Knöpfe in Schritt 5 haben gar keine Sperre.

## Ziele

- Pro Screen läuft höchstens eine Vorwärts-Aktion, auch bei zwei Taps vor dem nächsten Render.
- Nach erfolgreichem Verlassen bleibt der Screen gesperrt, bis man auf ihn zurückkommt.
- Wer nach einem Fehler auf dem Screen bleibt, kann es sofort noch einmal versuchen.

## Nicht-Ziele

- Zurück von Schritt 5 auf den noch ausgefüllten Schritt 4 und erneut „Speichern“ legt ein zweites Kind an. Das ist
  eine bewusste Aktion mit altem Formular, dieselbe Fehlerklasse wie Nr. 2 der Entscheidungsrunde, kein Doppeltipp
  — eigener TODO-Eintrag.
- Navigations-Knöpfe außerhalb von Onboarding und Familie-Einladung (Listenzeilen, „Kind hinzufügen“ usw.).
- Der Zurück-Pfeil in `OnboardingShell`.

## Anti-Ziele

- Ein Knopf, der aktiv aussieht und auf Tippen nichts tut, nachdem man zurückgekommen ist.
- Eine zeitbasierte Sperre (Taps innerhalb von x ms ignorieren): geraten statt sicher.

## Ansätze

| Ansatz                                                         | Urteil                                                                                                     |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| **A. Sperre pro Screen, Freigabe bei Fehler und bei Rückkehr** | **Gewählt.** Schließt beide Lücken.                                                                        |
| B. Sperre nur, solange die Anfrage läuft (`finally`)           | Schließt nur Lücke 1; ein Tap während der Übergangsanimation legt in Schritt 4 weiter ein zweites Kind an. |
| Zeitsperre im `Button` für die ganze App                       | Verworfen: geraten statt sicher, ändert jeden Knopf der App.                                               |
| `router.navigate` statt `push`                                 | Verworfen: verhindert nur den doppelten Push, nicht das doppelte Speichern.                                |

## Entscheidungen

- **Baustein:** `createSubmitLock` aus `app-sections/event/submitLock.ts` (gebaut für doppelt angelegte Termine)
  zieht samt Test nach `app-sections/shared/`, weil ihn dann Kalender, Onboarding und Familie-Tab nutzen.
- **Onboarding:** Eine Sperre pro Schritt-Screen, die alle Vorwärts-Knöpfe teilen: Speichern/Weiter/Senden,
  „Später“, „Überspringen“, in Schritt 5 „Los geht's“ und „Noch ein Kind“. Freigabe, wenn der Screen nicht
  verlassen wird (Fehler, abgebrochener Teilen-Dialog, abgelaufener Link), und wenn der Screen wieder den Fokus
  bekommt (Expo Routers `useFocusEffect`).
- **Schritt 2:** Die Sperre lebt in `Step2FamilyAndName` und geht an `Step2Create` und `Step2Edit`, damit der Wechsel
  auf die Bearbeiten-Maske keine frische, freie Sperre mitbringt.
- **Familie-Tab:** Einladen, Neuer Link, Widerrufen und Teilen teilen eine Sperre, passend zur bestehenden Regel
  „nur eine Einladungs-Aktion zur Zeit“ (`actionInFlight`). Es gibt keinen Screenwechsel, also Freigabe, sobald die
  Aktion endet. Widerrufen sperrt schon vor dem Bestätigungsdialog und gibt bei Abbruch frei.
- Die sichtbare Sperre über `isPending`/`disabled` bleibt; die synchrone Sperre kommt dazu.

## Dem Bauenden überlassen

- Ob die Onboarding-Sperre ein kleiner Hook (Sperre plus Freigabe bei Fokus) ist und wo er liegt.
- Wie die Jest-Tests Fokus und Rückkehr nachstellen.
