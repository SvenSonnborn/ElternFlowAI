# Termin aus dem Urlaub: Zuhause oder hier — Design

Roadmap-Schritt 16, wählbare Zeitzone. Branch `feat/termin-zeitzone`. Umfang und Weg hat Sven am
2026-12-28 im Gespräch gewählt; dieser Entwurf wartet auf seine Freigabe.

## Ziel und Warum

Wer im Urlaub einen Termin für zu Hause plant, trägt „15:00“ ein und meint deutsche Zeit. Die App nimmt
heute immer die Zone des Handys und sagt es nicht: Von den Kanaren aus steht der Zahnarzt zu Hause um
16:00 im Kalender, von New York aus um 21:00.

## Ziele

1. **Beim Anlegen wählbar:** Ist das Handy in einer anderen Zeit als Deutschland, steht unter „Von“ und
   „Bis“ die Wahl „Zeiten gelten: Hier / Zuhause“. Zu Hause sieht das Formular aus wie bisher.
2. **Die Folge ist sichtbar:** Darunter steht, was die Wahl bedeutet, zum Beispiel „15:00 hier ist 16:00 in
   Deutschland.“
3. **Die deutsche Zeit steht unterwegs auch am Termin:** im Termin-Detail als eigene Zeile, im Bearbeiten
   unter den Uhrzeiten als derselbe Satz wie beim Anlegen.

## Nicht-Ziele

- Keine freie Zonenwahl und keine dritte Zone (Flug, Videoanruf ins Ausland).
- Kein einstellbares Zuhause. Familien außerhalb der deutschen Zeit sehen die Wahl immer; mit „Hier“ bleibt
  für sie alles wie heute.
- Die gespeicherte Zone eines bestehenden Termins lässt sich nicht ändern. Das bräuchte eine Migration von
  `apply_event_change`. Die Uhrzeit lässt sich weiter ändern.
- Kalender, Dashboard und Kollisionshinweis zeigen weiter die Uhrzeit am Ort des Handys.
- Ganztägige Termine von zu Hause erscheinen unterwegs weiter über zwei Tage
  ([ADR-049](../../decision-log.md)).
- Aufgaben: Ihre Uhrzeit trägt keine Zone.

## Ansätze: Woher kommt „Zuhause“?

- **1 (von Sven gewählt): Fest `Europe/Berlin`.** Wenig Code, nichts einzustellen, geht offline. Falsch für
  Familien im Ausland.
- **2: Pro Familie gespeichert** (`families.settings`). Stimmt überall, braucht aber eine Einstellung und
  Antworten für „noch nicht geladen“, „offline“ und „umgezogen“. Bleibt der Ausbauweg.
- **3: Pro Handy gemerkt.** Falsch, wenn jemand die App im Urlaub einrichtet; zwei Handys können sich
  widersprechen.

## Ansätze: Wie wird umgerechnet?

- **A (Vorschlag): Beim Auswerten, nicht in der Auswahl.** Das Formular hält die eingetippte Uhrzeit wie
  bisher. Bei „Zuhause“ wird dieselbe Wanduhrzeit als Berliner Zeit gelesen, mit den vorhandenen
  `instantToFloating` und `floatingToInstant`. Die Uhrzeit-Auswahl bleibt auf allen drei Plattformen gleich.
- **B: Die Auswahl selbst in Berliner Zeit zeigen** (`timeZoneName`). iOS und Android können das, die
  Web-Fassung und alle Anzeigen im Formular müssten eigens umgebaut werden.

## Entscheidungen

- **„Hier“ ist vorausgewählt.** Wer nichts anfasst, bekommt das heutige Verhalten, und der Kalender zeigt
  danach die Uhrzeit, die im Formular stand. Der Satz darunter macht den Unterschied sichtbar.
- **Verglichen wird die Uhrzeit, nicht der Name der Zone.** Wien, Zürich und Madrid gelten als zu Hause. Die
  Wahl erscheint, wenn der Abstand im Januar oder im Juli abweicht. So springt sie beim Ändern des Datums
  nicht rein und raus, und Tunis (nur im Sommer anders) ist für Serien abgedeckt.
- **Der Satz und die Zeile im Detail erscheinen nur, wenn die Uhrzeit bei diesem Termin abweicht.** Bei
  „Ganztägig“ entfallen beide, die Wahl bleibt: Sie bestimmt, wessen Tag gemeint ist.
- **Liegt die Uhrzeit drüben an einem anderen Tag, steht der Tag dabei:** „20:00 hier ist Mi., 13. Jan.,
  02:00 in Deutschland.“
- **Die Wahl gilt für alles am neuen Termin:** gespeicherte Zone, ganze Tage, Wiederholung und Kollision.
- **Eine geänderte Wahl zählt als „geändert“** für die Rückfrage beim Schließen.

## Texte

| Key                   | DE                                         | EN                                    |
| --------------------- | ------------------------------------------ | ------------------------------------- |
| `cal.zone.label`      | Zeiten gelten                              | Times are for                         |
| `cal.zone.here`       | Hier                                       | Here                                  |
| `cal.zone.home`       | Zuhause                                    | Home                                  |
| `cal.zone.hereIsHome` | {{here}} hier ist {{home}} in Deutschland. | {{here}} here is {{home}} in Germany. |
| `cal.zone.homeIsHere` | {{home}} in Deutschland ist {{here}} hier. | {{home}} in Germany is {{here}} here. |
| `cal.zone.detail`     | In Deutschland: {{from}} – {{to}}          | In Germany: {{from}} – {{to}}         |

## Dem Umsetzer überlassen

Namen und Ort der neuen Teile, solange „Zuhause“ an genau einer Stelle steht und die Wahl den vorhandenen
Baustein `FilterChipRow` nutzt.
