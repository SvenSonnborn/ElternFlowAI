# Kalender-Reste — Design

Roadmap-Schritt 16, kleine Reste. Branch `fix/kalender-reste`. Von Sven am 2026-12-27 im Gespräch
abgesegnet.

## Ziel und Warum

Drei Stellen im Kalender sagen heute zu wenig oder zu viel: Der Kollisionshinweis nennt bei „Weihnachtsferien“
Uhrzeiten, das Bearbeiten-Formular zeigt bei einem fehlenden Termin nur eine rote Überschrift, und ein
offener Konflikt-Dialog steht nach dem Ende der Sitzung über dem Login.

## Ziele

1. **Kollisionshinweis nennt die passende Zeitangabe.** Der Satz bleibt, nur der Teil nach „·“ wechselt:
   - Uhrzeiten bei einem Termin an einem Tag: `Kollision mit Zahnarzt · 09:30–10:00` (wie heute)
   - `Kollision mit Geburtstag Oma · Ganztägig`
   - Tage bei jedem mehrtägigen Termin, auch mit Uhrzeiten:
     `Kollision mit Weihnachtsferien · Mi., 23. Dez. – Mi., 6. Jan.`, Format wie im Termin-Detail
2. **Der Leerzustand des Bearbeiten-Formulars nennt die Ursache**, mit den Sätzen aus dem Termin-Detail:
   „Der Termin existiert nicht mehr.“ oder die Ursache des Ladefehlers.
3. **Endet die Sitzung, bleibt nichts von der Familie zurück**, egal ob durch „Abmelden“ oder von selbst:
   Konflikt-Dialog, Toasts, geladene Daten und noch nicht bestätigte Terminänderungen.

## Nicht-Ziele

- Die wählbare Zeitzone, die Breite der Tageszellen und die Datumsauswahl auf Android.
- Der Serientext der Kollisionswarnung („3 Termine der Serie überschneiden sich …“) ändert sich nicht.
- Eine Löschung, deren Rückgängig-Fenster beim Ablauf der Sitzung noch offen ist, läuft nicht mehr. Der
  Termin ist nach dem nächsten Login wieder da.
- Ein Fehler-Toast, dessen Antwort erst nach dem Ende der Sitzung kommt, steht weiter über dem Login.

## Ansätze zu Ziel 3

- **A: Nur die Warteschlange des Dialogs leeren.** Kleiner, aber geladene Termine, Aufgaben und
  Essenspläne blieben nach einem Ablauf im Speicher. Ihre Schlüssel tragen kein Konto, das nächste Konto
  sähe sie kurz.
- **B (gewählt): Das Aufräumen hängt am Konto statt am Knopf.** Wechselt die Konto-Id in der Sitzung, wird
  alles in einem Schritt geleert. `useSignOut` räumt dann nicht mehr selbst auf.

## Entscheidungen

- **Geleert wird synchron beim Wechsel, nicht in einem React-Effekt.** „Neues Passwort“ meldet ab und zeigt
  direkt danach „Passwort gespeichert“; ein späteres Aufräumen könnte diesen Toast mitnehmen.
- **Auch beim Anmelden wird geleert.** Ein Konflikt, dessen Antwort erst nach dem Ende der Sitzung kommt,
  darf weder über dem Login stehen noch beim nächsten Konto erscheinen. Ohne Sitzung zeichnet der Wirt nichts.
- **Ein erneuertes Token derselben Person leert nichts.**
- **Scheitert „Abmelden“, bleiben die Daten stehen**, denn die Sitzung besteht weiter. Bisher wurde trotzdem
  geleert.

## Texte

Kein neuer Key. `cal.create.conflict_one` und `_other` bekommen `{{when}}` statt `{{from}}–{{to}}`.

| Key                         | DE                                                | EN                                                  |
| --------------------------- | ------------------------------------------------- | --------------------------------------------------- |
| `cal.create.conflict_one`   | Kollision mit {{title}} · {{when}}                | Conflicts with {{title}} · {{when}}                 |
| `cal.create.conflict_other` | {{count}} Kollisionen — {{title}} · {{when}} u.a. | {{count}} conflicts — {{title}} · {{when}} and more |

## Dem Umsetzer überlassen

Name und Ort des Hooks, der aufräumt, solange er im Root-Layout einmal läuft.
