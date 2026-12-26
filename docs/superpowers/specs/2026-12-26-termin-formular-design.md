# Termin-Formular — Design

Roadmap-Schritt 16, Teil 2. Branch `feat/kalender-design`. Von Sven am 2026-12-26 im Gespräch
abgesegnet: Ziele 1 bis 4. Ziel 5 kam beim Lesen des Schreibpfads dazu.

## Ziel und Warum

Das Formular verschweigt heute Dinge oder kann sie nicht: Ob ein Termin ganztägig ist, lässt sich nur
beim Anlegen wählen. Ein neues Datum unter „Alle Termine“ verfällt ohne Hinweis, Kollisionen meldet
es nur für einen Termin der Serie, und das Datum steht abgeschnitten da („Sa., 26. Dez. 20…“).

## Ziele

1. **Ganztägig beim Bearbeiten.** Derselbe Schalter wie beim Anlegen, für „Nur diesen“, „Diesen und
   alle folgenden“ und „Alle Termine“.
2. **Hinweis zum Datum.** Ist der Starttag einer Serie geändert, sagt ein Banner vor dem Speichern,
   dass unter „Alle Termine“ nur die Uhrzeit gilt.
3. **Kollisionen der Serie.** Geprüft werden drei Monate ab dem ersten bzw. bearbeiteten Termin:
   „3 Termine der Serie überschneiden sich, zuerst am 12. Januar“.
4. **Lesbares Datum.** Im laufenden Jahr „Sa., 26. Dez.“, sonst „2. Jan. 2027“ ohne Wochentag, weil
   beides zusammen nicht ins Feld passt.
5. **Der Wochentag wandert mit.** Dienstag auf Mittwoch gezogen und „Diesen und alle folgenden“
   gewählt: Heute verschwindet dieser Termin, und die Serie bleibt dienstags. Künftig läuft die neue
   Serie mittwochs.

## Nicht-Ziele

- Typ, Person und Zone bleiben beim Bearbeiten fest.
- „Alle Termine“ verschiebt weiterhin kein Datum ([ADR-032](../../decision-log.md)).
- Der Konflikt-Dialog bekommt hier nur, was „Ganztägig“ braucht. Der Rest ist Teil 3.

## Darf nicht passieren

- Ein ganztägiger Termin mit Uhrzeiten oder ein Termin mit Uhrzeit, der 00:00–23:59 läuft, weil nur
  eine der beiden Angaben geschrieben wurde.
- Ein einzeln geänderter Termin wird ganztägig, weil jemand die Serie umstellt.
- Eine fremde Umstellung auf „Ganztägig“ wird ohne Rückfrage überschrieben.
- Eine ältere App-Version kann nach der Migration nicht mehr speichern.

## Ansätze für „Ganztägig“

- **A — `all_day` als sechstes Feld in `EventChanges` und im Override (gewählt).** Ein Vertrag für alle
  Umfänge, wie `description` in [ADR-035](../../decision-log.md). Braucht eine Migration, weil
  `apply_event_change` unbekannte Felder ablehnt.
- **B — aus 00:00–23:59 ableiten.** Verworfen: Einen Termin, der wirklich so eingetragen ist, gäbe es
  dann nicht mehr, und in einer anderen Zone gelesen stimmt die Uhrzeit nicht.
- **C — nur für „Alle Termine“ und Einzeltermine.** Verworfen: Der Umfang wird erst nach dem Speichern
  gewählt, der Schalter verspräche also etwas, das er manchmal nicht hält.

## Entscheidungen

- **Uhrzeit und Ganztägig sind eine Einheit.** Ist eines davon geändert, gehen beide in die Serie.
- **Ausschalten bei einem ganztägigen Termin** setzt 09:00–10:00 am selben Tag, in der Zone des
  Termins. Ein- und wieder ausschalten bringt die alten Zeiten zurück.
- **Die Migration trägt `all_day` in bestehende Overrides mit eigener Zeit ein**, mit dem heutigen Wert
  der Serie. Sonst erbten sie eine spätere Umstellung.
- **`all_day` bleibt für den Server optional.** Fehlt es, gilt der bisherige Wert.
- **Im Konflikt-Dialog** gibt es keine eigene Zeile: „Von“ und „Bis“ zeigen dann „Ganztägig“ statt
  einer Uhrzeit.
- **Der Wochentag wandert nur bei Regeln mit genau einem Wochentag.** Bei mehreren (Mo–Fr) bleibt der
  verschobene Termin auf seinem neuen Tag, und die Serie läuft ab dem nächsten Regel-Tag weiter.
- **Die Serienprüfung rechnet wie „Alle Termine“**, weil der Umfang noch nicht feststeht. Abgesagte
  Termine zählen nicht, Termine derselben Serie sind keine Kollision.
- **Kollidiert nur der bearbeitete Termin**, bleibt der heutige Text mit Titel und Uhrzeit.

## Rollout

Die Migration muss auf live sein, bevor der Branch gemergt wird. Das geschieht nur nach Svens
ausdrücklichem OK ([supabase/SETUP.md](../../../supabase/SETUP.md) §7).
