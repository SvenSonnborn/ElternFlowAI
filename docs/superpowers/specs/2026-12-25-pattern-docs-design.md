# Pattern-Docs auf den Stand der App bringen — Design

Design für `docs/pattern-docs`, Roadmap-Schritt 15. Umfang B und die acht Punkte unten entschieden mit Sven am 2026-12-25.

## Warum

Jeder Screen wird nach seinem Doc in `patterns/` gebaut. Die Docs waren gesperrt, die App ist weitergewachsen: Einige
beschreiben Teile, die es nicht gibt, und verschweigen andere, die seit Monaten laufen. Wer heute danach baut, baut Falsches.

## Ziele

- Alle elf Docs stimmen mit der App überein. Wer ein Doc liest, erkennt an jeder Stelle, ob sie gebaut ist.
- Das Elternprofil bekommt ein eigenes Doc.
- Die 14 Einträge aus Roadmap-Schritt 15 sind erledigt und aus `docs/TODO.md` gelöscht.

## Nicht-Ziele

- Keine neuen Funktionen. Offene Design-Fragen der Schritte 16–19 bleiben offen und werden im Doc nicht vorweggenommen.
- Tokens, `docs/HANDOFF.md`, `docs/ICONS.md` und `docs/README.md` bleiben gesperrt. `patterns/*.md` sind nur für diesen Schritt frei.

**Gescheitert wäre das**, wenn die Docs nur noch den Code nacherzählen. Sie beschreiben Aufbau, Zustände, Verhalten und Gründe
eines Screens; Werte und Funktionsnamen stehen im Code.

## Wege

- **A, nur die gelisteten Stellen:** schnell, aber Docs wie `login.md` blieben an anderen Stellen falsch.
- **B, alle Docs abgleichen (gewählt):** mehr Lesearbeit, dafür ist jedes Doc wieder verlässlich.

## Form der Docs

- Sprache bleibt Englisch, Aufbau und Ton bleiben.
- Unter dem Titel steht eine Zeile mit dem Screen, der das Doc umsetzt.
- Was beschrieben, aber nicht gebaut ist, trägt **Not built yet**. Hängt es an etwas Bestimmtem (etwa dem Sprachassistenten),
  steht das dabei.
- Hat eine Entscheidung etwas Geplantes ersetzt, wird die Stelle umgeschrieben statt markiert.

## Entscheidungen

1. **Kalender-Legende ohne „HA“.** Aufgaben erscheinen nicht im Kalender, der Punkt kann also nie auftauchen. `cal.legend.ha`
   entfällt. Die Farbe bleibt im Token.
2. **`dashboard-empty.md` beschreibt die Karte zum Fertigeinrichten.** Der nie erreichbare `DashboardEmptyScreen` und seine nur
   dort genutzten Texte werden gelöscht. Die Datei behält ihren Namen, weil `docs/HANDOFF.md` sie nennt.
3. **Aufgaben nur nach Fälligkeit.** Die Ansicht pro Kind entfällt aus Doc und Datenschicht, der Kind-Filter ersetzt sie.
4. **Die Kachel „Heute fällig“ heißt „Fällig“ (EN „Due“).** Sie zählt Überfälliges mit, die Liste darunter trennt beides. Die
   Zählung bleibt, ebenso „Heute fällig“ als Titel der Sektion und als Pille an der Zeile.
5. **Die 14 Allergie-Chips bleiben eine ungruppierte Reihe.**
6. **Essen wie gebaut:** vier Tabs (Abendessen, Mittag, Frühstück, Snack), Zeilen-Menü mit „Anderes Rezept wählen“ und
   „Löschen“, Wochen-Pfeile, „Stattdessen kochen“ im Dashboard, „Zum Essensplan hinzufügen“ über der Fußzeile im Rezept.
7. **Laktose ist eine Unverträglichkeit, keine Allergie:** in `settings-voice.md`, `child-profile.md` und bei der
   Beispielfamilie in `docs/COPY.md`. Auswahl im Profil und Anzeige am Rezept kommen in Schritt 18.
8. **`patterns/parent-profile.md` beschreibt den heutigen Screen**, samt der Ansicht, in der man den Partner nur liest.

## Prüfung

- Tests für Legende, Kachel und gelöschte Teile; der Deck-Test hält die Texte gleich.
- Jede Aussage der Docs wird gegen den Code gelesen, von jemand anderem als dem, der sie geschrieben hat.
- Sichtlauf im Browser für Kalender und Aufgaben, hell und dunkel.
