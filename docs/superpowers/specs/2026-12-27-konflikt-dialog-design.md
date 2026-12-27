# Konflikt-Dialog — Design

Roadmap-Schritt 16, Teil 3. Branch `feat/kalender-design`. Von Sven am 2026-12-27 im Gespräch
abgesegnet, am Simulator mit einem nachgestellten Konflikt.

## Ziel und Warum

Ändern zwei Personen denselben Termin gleichzeitig, fragt der Dialog, welche Fassung gilt. Er sagt
aber nicht, was „Deine Fassung speichern“ kostet: Ein fremdes Serienende steht als „—“ da, einzeln
geänderte und abgesagte Termine fallen wortlos weg, und bei einer Absage bleibt er ganz leer.

## Ziele

1. **Ende der Serie lesbar.** Die Zeile heißt „Ende der Serie“ und zeigt „20. Januar 2027“,
   „nach 10 Terminen“ oder „Unbegrenzt“. Das Datum ist der letzte mögliche Tag in der Zone des Termins.
2. **Warnsatz.** Gelb über den Knöpfen, nur wenn etwas verloren geht: „Speicherst du deine Fassung,
   geht 1 einzeln geänderter oder abgesagter Termin verloren.“ Die Zahl kommt aus den Schritten, die
   der Speichervorgang wirklich ausführt, gegen die fremde Fassung gerechnet.
3. **Absage sichtbar.** Hat jemand den bearbeiteten Termin abgesagt und gilt „Alle Termine“, steht
   dort „Dieser Termin“ mit „Jetzt gespeichert: Abgesagt“, ohne eigene Seite. Erzeugt die fremde Regel
   den Termin nicht mehr, steht dort „Nicht mehr in der Serie“. Geänderte Felder der Serie erscheinen
   auch bei einer Absage.
4. **Beide Seiten eines Felds.** Weicht ein Feld bei diesem Termin und bei der Serie ab, bekommt die
   Serie eine zweite Zeile: „Von, folgende Termine“.
5. **Deine Fassung gilt am ersten Termin.** Unter „Diesen und alle folgenden“ verdeckt ein fremdes
   „Nur diesen“ den ersten Termin nicht mehr. Andere Einzeländerungen der Serie bleiben.
6. **Hinweis im Formular.** Ist die Wiederholung geändert und hat die Serie einzeln geänderte oder
   abgesagte Termine, ergänzt der gelbe Hinweis: „Dabei geht 1 einzeln geänderter oder abgesagter
   Termin verloren.“ Auch ohne Konflikt.

## Nicht-Ziele

- Kein Zusammenführen beider Fassungen.
- Hat die andere Seite die Serie geteilt und hebt die eigene Fassung das Ende auf, stehen Termine
  weiter doppelt da. Das neue Serienende macht es sichtbar, die Lücke bleibt in `docs/TODO.md`.
- Kein Hinweis vor „Diesen und alle folgenden“ ohne Konflikt: Der Umfang steht erst nach dem Speichern
  fest.
- „Alle Termine“ lässt einzeln geänderte Termine weiter, wie sie sind
  ([ADR-058](../../decision-log.md)).
- Der Dialog der Aufgaben ändert sich nicht.

## Ansätze

1. **Dialog benennt die Folgen (gewählt).** Kleine Änderung, der Nutzer entscheidet mit Wissen.
2. **Beide Fassungen zusammenführen.** Verworfen: Es entstünde eine Serie, die niemand so eingegeben hat.

## Entscheidungen

- Die Zahl im Warnsatz rechnet `applyEditScope` gegen aufzeichnende Schritte, keine zweite Regel daneben.
  Unter „Diesen und alle folgenden“ zählt der bearbeitete Termin nicht mit, sein Stand steht in den Zeilen.
- Ziel 5 schreibt nach der Serie den ersten Termin noch einmal einzeln (`modify_occurrence`), statt alle
  Einzeländerungen zu löschen. Keine Migration.

## Texte

| Key                                     | DE                                                                                              | EN                                                                                         |
| --------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `conflict.seriesEnd`                    | Ende der Serie                                                                                  | End of the series                                                                          |
| `conflict.seriesEndCount_one`           | nach {{count}} Termin                                                                           | after {{count}} event                                                                      |
| `conflict.seriesEndCount_other`         | nach {{count}} Terminen                                                                         | after {{count}} events                                                                     |
| `conflict.thisEvent`                    | Dieser Termin                                                                                   | This event                                                                                 |
| `conflict.cancelled`                    | Abgesagt                                                                                        | Cancelled                                                                                  |
| `conflict.notInSeries`                  | Nicht mehr in der Serie                                                                         | No longer in the series                                                                    |
| `conflict.followingField`               | {{field}}, folgende Termine                                                                     | {{field}}, following events                                                                |
| `conflict.losesChanges_one`             | Speicherst du deine Fassung, geht {{count}} einzeln geänderter oder abgesagter Termin verloren. | If you save your version, {{count}} individually changed or cancelled event will be lost.  |
| `conflict.losesChanges_other`           | Speicherst du deine Fassung, gehen {{count}} einzeln geänderte oder abgesagte Termine verloren. | If you save your version, {{count}} individually changed or cancelled events will be lost. |
| `cal.edit.recurrenceLosesChanges_one`   | Dabei geht {{count}} einzeln geänderter oder abgesagter Termin verloren.                        | {{count}} individually changed or cancelled event will be lost.                            |
| `cal.edit.recurrenceLosesChanges_other` | Dabei gehen {{count}} einzeln geänderte oder abgesagte Termine verloren.                        | {{count}} individually changed or cancelled events will be lost.                           |
