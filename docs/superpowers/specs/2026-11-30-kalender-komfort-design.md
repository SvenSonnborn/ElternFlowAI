# Kalender-Komfort — Design

Roadmap-Schritt 7. Branch `fix/kalender-komfort`. Fünf Teile, einer davon (§1) trägt das Gewicht.

## Ziel und Warum

Sechs Einträge aus [docs/TODO.md](../../TODO.md) machen den Kalender im Alltag holprig, ohne dass
Daten verloren gehen: Änderungen erscheinen kurz falsch, Englisch sieht halb deutsch aus, und
„+X weitere“ auf dem Dashboard führt in den falschen Tab. Nach diesem Branch soll die sofortige
Anzeige dasselbe zeigen wie das Laden danach, und die englische Oberfläche soll durchgehend
englisch sein.

## Ziele

1. **Sofortige Anzeige rechnet Serien voraus** (§1). Unter „Alle“ und bei jeder Regeländerung zeigt
   der Kalender sofort die Serie, die der Server speichern wird. Damit fallen die TODO-Einträge
   „Eine Regeländerung wird nicht optimistisch abgebildet“ und „Unter ‚Alle‘ ohne Regeländerung
   zeigt die bearbeitete verschobene Occurrence kurz Master-Werte“.
2. **Konflikt-Dialog unter „Alle“: nachweisen und schließen** (§2). Der Kern ist seit
   `fix(kalender): Konflikt unter „Alle“ vergleicht auf der Seite der Regel` (PR #185) behoben,
   der TODO-Eintrag stand danach noch.
3. **Englischer Kalender zeigt beim ersten Öffnen englische Wochentage** (§3).
4. **Datumsformat folgt der Sprache an allen Kalender-Stellen** (§4).
5. **„+X weitere“ in „Morgen vorbereiten“ klappt die Karte auf**, statt in einen Tab zu springen
   (§5).

## Nicht-Ziele

- **„Diesen und alle folgenden“ bleibt beim heutigen Verhalten.** Der Scope spaltet die Serie
  (`insert_split_event`); die Vorausrechnung deckt ihn nicht ab.
- **Kein Hinweis auf die verworfene Datumsänderung unter „Alle“.** Er braucht einen Copy-Key
  (🎨-Eintrag in `docs/TODO.md`, bleibt stehen).
- **Datumsformate außerhalb des Kalenders** bleiben: Datum im Dashboard-Untertitel
  (`DashboardScreen`), Geburtstagsfelder (`ChildProfileScreen`, `Step4FirstChild`,
  `"dd.MM.yyyy"`). Sie kommen als ein neuer Eintrag nach `docs/TODO.md`.
- **Kein Zuklappen** der aufgeklappten Vorbereitungen, kein Datums-Parameter für `/kalender`, kein
  „Morgen“-Filter im Aufgaben-Tab.
- Keine neuen i18n-Keys, keine Änderung an Handoff-Dateien.

## Anti-Ziele

- **Die sofortige Anzeige zeigt etwas, das der Server nicht schreibt.** Deshalb rechnet §1 mit
  `applyEditScope` selbst, nicht mit einer Nachbildung von Anker, Regelvergleich oder
  Exception-Löschung. Kann die Vorausrechnung etwas nicht sicher abbilden, gilt der heutige Weg.
- Zwei Mechanismen für dieselbe Frage („was zeigt eine Serie nach dem Speichern?“).

## Ansätze

| Ansatz                                                                                                                                                                        | Was er kostet                                                                       | Ergebnis                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| **1 · Serie vorausrechnen** (gewählt): Den Master aus dem Cache nehmen, die Schritte des Speicherns darauf anwenden und die so entstandene Zeile statt der alten expandieren. | eine neue Art Overlay-Eintrag, eine kleine reine Funktion, Tests                    | beide TODOs weg; Uhrzeitänderung unter „Alle“ sofort sichtbar    |
| 2 · Gezielt flicken: Jede Occurrence trägt die Liste ihrer Override-Felder, „Alle“ lässt sie aus; für Regeländerungen ein zweiter Weg über eine synthetische Zeile.           | zwei Mechanismen; das Auslassen bildet die Override-Regeln von `applyOverride` nach | beide TODOs weg, aber zwei Stellen, die auseinanderlaufen können |
| 3 · Nur das Flackern flicken wie in 2, die Regeländerung bewusst nicht vorausrechnen.                                                                                         | am wenigsten Code                                                                   | Regel-TODO bleibt offen bzw. wird mit Begründung geschlossen     |

Sven hat **1** gewählt: ein Weg für beide Punkte, und er rechnet mit denselben Funktionen wie das
Speichern.

**Verhältnis zu ADR-026/027.** ADR-027 Decision 3 verwarf einen Patch auf Master-Ebene, weil er
`applyEditScope` im Client **nachbauen** müsste, samt Aufspaltung bei `forward` (wie ADR-026 fürs
Löschen). Ansatz 1 baut nichts nach: Er **führt** `applyEditScope` mit dem aufzeichnenden
`createRecordingEventOps` aus und übernimmt nur die zwei Schritte, die eine einzelne Zeile ändern.
Die Aufspaltung bleibt ausgeschlossen. Das gehört in den ADR am Branch-Ende.

## §1 · Sofortige Anzeige: Serie vorausrechnen

### Wann der neue Weg greift

In `useUpdateEvent.onMutate` ([features/calendar/mutations.ts](../../../features/calendar/mutations.ts)),
wenn **`vars.recurrence` gesetzt ist** (gleich welcher Scope; `applyEditScope` ignoriert den Scope
dann ohnehin) **oder `vars.isRecurring && vars.scope === "all"`**. Alle anderen Fälle
(Einzeltermin, „Nur diesen“, „Diesen und alle folgenden“) laufen unverändert über
`canApplyOptimistically` und `OptimisticUpdate`.

### Wie

1. **Master aus dem Cache:** `qc.getQueryData(calendarKeys.one(vars.eventId))`. Das
   Bearbeiten-Formular hat ihn über `useEvent` geladen, er ist also praktisch immer da. Fehlt er
   (`undefined`/`null`), gilt der heutige Weg unverändert: bei `recurrence` kein Eintrag, unter
   „Alle“ der bisherige `OptimisticUpdate`, sofern `canApplyOptimistically` zustimmt.
   **Meine Entscheidung:** Derselbe Rückfall gilt, wenn der Master im Cache nicht der ist, gegen
   den der Server prüft: `occurrenceVersion(master, vars.occurrenceKey) !== vars.baseVersion`.
   Das trifft vor allem das stille Nachspeichern und „Deine Fassung speichern“ im Konflikt-Dialog
   (`showConflict`, [EventEditScreen.tsx](../../../app-sections/event/EventEditScreen.tsx)). Sie
   speichern mit `baseVersion: theirs.version`, aber `err.row` landet nie in `one(id)`, und nach
   `closeAfterSave` beobachtet niemand mehr diese Query, also lädt Realtime sie auch nicht nach.
   Eine Vorausrechnung auf dem alten Master zeigte bis zur Antwort die überholten Werte der
   Gegenseite. Im Konfliktfall gilt deshalb der heutige Weg; den Konfliktpfad selbst fasst §1
   nicht an.
2. **Schritte aufzeichnen:** `createRecordingEventOps({ eventId, occurrenceKey })` und
   `applyEditScope` mit genau den Argumenten, die `updateEvent` übergibt, nur mit dem Master aus
   dem Cache. `onMutate` darf dafür `async` sein: TanStack Query wartet `onMutate` ab, bevor
   `mutationFn` läuft (`@tanstack/query-core`, `Mutation.execute`).
3. **Zeile vorausrechnen:** eine reine Funktion (Name und Ort: Builder, naheliegend
   `features/calendar/`) nimmt Master und Schritte und liefert die neue Zeile oder `null`:
   - `update_master`: übernimmt **nur die vorhandenen Schlüssel** aus `changes` (`title`,
     `description`, `location`, `start_at`, `end_at`) und aus `recurrence` (`rrule_freq`,
     `rrule_interval`, `rrule_byweekday`, `rrule_count`, `rrule_until`), so wie der Schritt
     `update_master` in `apply_event_change` es tut
     ([20261124145452_split_copies_reminders.sql](../../../supabase/migrations/20261124145452_split_copies_reminders.sql)).
   - `delete_all_exceptions`: `event_exceptions` wird leer.
   - Jeder andere Schritt → `null` → heutiger Weg. Nach dem heutigen `applyEditScope` kommt das in
     den beiden Fällen oben nicht vor; die Regel hält die Vorausrechnung ehrlich, falls sich das
     ändert.
   - `updated_at`, `event_types` und alles andere bleiben, wie sie sind.
4. **Neuer Eintrag** im Optimistic-Store
   ([features/calendar/optimisticEvents.ts](../../../features/calendar/optimisticEvents.ts)):
   `{ kind: "series"; eventId: string; row: EventWithRelations }`. `add`, `confirm`,
   `OptimisticPayload` und `OptimisticContext` nehmen ihn auf; Watchdog, Bestätigen und Abräumen
   laufen wie beim Update. `onError` entfernt ihn wie heute.

### Was die Anzeige daraus macht (`visibleOccurrences`)

- `appliesToView` gilt für `series` wie für `update` (keine Sonderregel 1 wie beim Create).
- **Ersetzen statt patchen:** Gilt in einer Ansicht ein `series`-Eintrag für `eventId`, fallen alle
  Kandidaten mit dieser Server-Id weg. Das schließt die Overlay-Zeilen eines Creates ein, dessen
  `serverId` diese Id ist; sonst stünde der Termin doppelt da. An ihre Stelle tritt
  `expand([row])` des **letzten** gültigen `series`-Eintrags dieser Id in Store-Reihenfolge.
- **Reihenfolge zählt:** Ein `update`-Eintrag derselben Id, der im Store **vor** diesem
  `series`-Eintrag steht, patcht nicht mehr (die Serie ist neu gerechnet, eine frühere
  Einzeländerung kann mit der Regeländerung gelöscht worden sein). Einer **danach** patcht wie
  gewohnt. Löschungen (offen im Undo-Fenster oder `delete`-Eintrag) blenden weiter vor dem Patchen
  aus.
- Die vorausgerechneten Occurrences tragen die echte `eventId` und bleiben antippbar; das Detail
  lädt ohnehin vom Server.

### Was bleibt

`canApplyOptimistically`, `patchesOccurrence` und `applyOptimisticChanges` bleiben für die anderen
Fälle und den Rückfall. Ihre Docstrings und der von `useUpdateEvent` beschreiben dann den neuen
Weg statt der alten Grenze. Dasselbe gilt für
[seriesChanges.ts](../../../app-sections/event/seriesChanges.ts): Die Verankerung am Regel-Tag
bleibt (Konflikt-Dialog und Rückfall lesen dieselben `vars.changes`), aber ihr Docstring begründet
sie heute mit `canApplyOptimistically`.

### Fälle, die Tests abdecken müssen

1. Wöchentlich → zweiwöchentlich: Die Anzeige zeigt sofort nur noch den neuen Satz.
2. Regeländerung auf einer Serie mit Override: Die Exception ist weg, die Occurrence zeigt
   Regelwerte (weil `ruleDiffers`). Eine unverändert zurückgeschickte Regel lässt Exceptions stehen.
3. „Alle“, nur der Titel geändert: Occurrences ohne Override bekommen den neuen Titel, eine mit
   eigenem Titel-Override behält ihn — auch dann, wenn sie selbst die bearbeitete ist (der
   Flacker-Fall).
4. „Alle“, Uhrzeit geändert: Die ganze Serie wandert auf die neue Uhrzeit, ein mitgeändertes Datum
   bleibt folgenlos (`anchoredChanges`).
5. Serie → „Keine Wiederholung“: eine einzige Occurrence am Formulardatum. Einzeltermin → Serie:
   alle neuen Occurrences erscheinen.
6. Master nicht im Cache, oder seine Version passt nicht zu `vars.baseVersion`: heutiges
   Verhalten, für beide Auslöser.
7. Ein `series`-Eintrag ersetzt die Overlay-Zeilen eines Creates mit derselben `serverId`.
8. `update` vor `series` patcht nicht, `update` danach schon; eine Löschung gewinnt weiter.
9. Fehler beim Speichern: Der Eintrag verschwindet (`onError`).

## §2 · Konflikt-Dialog unter „Alle“: nachweisen und schließen

Kein Produktcode erwartet. Der Eintrag beschreibt zwei Folgen:

- eine Konfliktzeile über einen Wert, den der Override ohnehin überdeckt;
- eine fremde Master-Änderung hinter dem Override wird beim automatischen Neuspeichern stumm
  überschrieben.

Die zweite deckt der Test „Konflikt: eine fremd umbenannte Serie wird nicht still überschrieben“
in [EventEditScreen.jest.tsx](../../../app-sections/event/EventEditScreen.jest.tsx) ab. Für die
erste gibt es noch keinen Test, der alten und neuen Code unterscheidet; „Konflikt ohne fremde
Änderung an der Serie: speichert still nach“ hebt nur `updated_at` des Masters an. Neuer Test,
so wie der TODO-Eintrag den Fall meint: Die geöffnete Occurrence trägt einen Override. Die
Gegenseite ändert **diesen Override** (Ort → „Raum 3“, `updated_at` der Exception steigt), der
Master bleibt unberührt. Du speicherst unter „Alle“ ohne Regeländerung einen anderen Ort.
Erwartet: stilles Nachspeichern, keine Konfliktzeile. Vor PR #185 erschien hier „Raum 3“ gegen
deinen Ort. Findet die Prüfung darüber hinaus einen echten Fehler, ist das eine Rückfrage an
Sven, kein stiller Umbau. Danach wird der TODO-Eintrag gelöscht.

**Mit Regeländerung bleibt es still, und das ist gewollt.** Ändert die Gegenseite in derselben
Lage den Override und du die Regel, speichert die App still nach, und `delete_all_exceptions`
löscht „Raum 3“. Vor PR #185 zeigte der Dialog hier eine Zeile. Das deckt sich mit der
Entscheidung im 🎨-Eintrag „Der Konflikt-Dialog verschweigt, was an einer Regeländerung hängt“
in [docs/TODO.md](../../TODO.md) (Spec zu Block 7, §5.5): Ein Regelwechsel verwirft alle
Exceptions per Definition, eine fremde Änderung an einer anderen Occurrence verschwindet ebenso
ohne Dialog, und was fehlt, ist ein Hinweis mit eigenem Copy-Key. **Meine Entscheidung:** kein
Produktcode; der 🎨-Eintrag bekommt einen Halbsatz, dass das seit PR #185 auch für die
bearbeitete Occurrence selbst gilt.

## §3 · Englische Wochentage beim ersten Öffnen

[KalenderScreen.tsx](<../../../app-sections/(tabs)/kalender/KalenderScreen.tsx>) setzt
`setCalendarLocale(lang)` heute im `useEffect`, also erst nach dem ersten Rendern; der `key` des
`Calendar` ändert sich dabei nicht. Neu: Der Aufruf steht synchron im Render vor dem `Calendar`.
Er setzt nur einen globalen Wert und ist idempotent; ein Kommentar sagt, warum er nicht im Effekt
steht. Der `useEffect` fällt weg.

Nachweis: ein Test, der den Kalender auf Englisch rendert und englische Wochentage findet, falls
`KalenderScreen` sich mit vertretbarem Aufwand unter `test:rn` rendern lässt; sonst ein Sichtlauf
auf Web mit englischer Sprache.

## §4 · Datumsformat folgt der Sprache

Grundlage ist [docs/COPY.md](../../COPY.md): „Date format: DE `Mi, 14. Mai`, EN `Wed, May 14`“.
Verzweigt wird pro Stelle über die Sprache, wie in
[TaskForm.tsx](../../../app-sections/task/TaskForm.tsx) (`dueDatePattern`) und
`EventDetailScreen.formatDate`. Es entsteht kein gemeinsames Hilfsmodul.

| Stelle                                                 | DE (bleibt)             | EN (neu)                |
| ------------------------------------------------------ | ----------------------- | ----------------------- |
| `EventCreateScreen`, Start-/Enddatum                   | `E, d. MMM yyyy`        | `E, MMM d, yyyy`        |
| `EventEditScreen`, Start-/Enddatum                     | `E, d. MMM yyyy`        | `E, MMM d, yyyy`        |
| `EventEditScreen`, Konfliktzeilen Start/Ende           | `E, d. MMM yyyy, HH:mm` | `E, MMM d, yyyy, HH:mm` |
| `KalenderScreen`, Überschrift des gewählten Tags       | `EEEE, d. MMMM`         | `EEEE, MMMM d`          |
| `EventDetailScreen`, Zeitzeile eintägig                | `EEEE, d. MMMM`         | `EEEE, MMMM d`          |
| `EventDetailScreen`, Zeitzeile mehrtägig (beide Enden) | `E, d. MMM`             | `E, MMM d`              |

Uhrzeiten bleiben `HH:mm` in beiden Sprachen, wie überall in der App. Der TODO-Eintrag
„Datumsformat in den Termin-Formularen …“ wird gelöscht, der neue für die Stellen außerhalb des
Kalenders (Nicht-Ziele) angelegt.

## §5 · „+X weitere“ klappt auf

In [DashboardScreen.tsx](<../../../app-sections/(tabs)/dashboard/DashboardScreen.tsx>), Abschnitt
„Morgen vorbereiten“:

- Tippen auf „+X weitere“ zeigt alle Einträge in der Karte; die Zeile „+X weitere“ verschwindet.
  Kein Tab-Wechsel mehr.
- Lokaler Zustand im Screen. **Meine Entscheidung:** Verlässt der Nutzer den Dashboard-Tab, sind es
  beim Zurückkommen wieder drei (Zurücksetzen beim Verlassen des Tabs). Ohne das bliebe die Karte
  aufgeklappt, solange der Tab gemountet ist, also praktisch die ganze Sitzung.
- `overflowTarget` und `PrepOverflowTarget` in
  [tomorrowPrep.ts](<../../../app-sections/(tabs)/dashboard/tomorrowPrep.ts>) fallen weg. Wie die
  aufgeklappte Liste entsteht (`limit` durchreichen oder im Screen schneiden), entscheidet der
  Builder.
- Copy bleibt: `dash.tomorrow.more` als Text, `dash.a11y.prepMore` („{count} weitere
  Vorbereitungen anzeigen“) als Label, Rolle `button`.
- **Meine Entscheidung:** Das Symbol wird `chevron-down` statt `chevron-right`, weil die Zeile
  jetzt aufklappt statt wegzuführen. `chevron-down` steht in
  [docs/ICONS.md](../../ICONS.md) für Auswahlen.
- **Fokus:** Weil die gedrückte Zeile verschwindet, springt der Fokus (Screenreader nativ,
  Tastatur auf Web) auf den ersten neu sichtbaren Eintrag. Sonst landet er an einer zufälligen
  Stelle.
- Tests: `tomorrowPrep`-Tests ohne `overflowTarget`; in
  [DashboardScreen.jest.tsx](<../../../app-sections/(tabs)/dashboard/DashboardScreen.jest.tsx>)
  ein Fall mit fünf Vorbereitungen: Tippen auf „+2 weitere“ zeigt alle fünf und navigiert nicht.

## Randbedingungen

- Regeln aus [CLAUDE.md](../../../CLAUDE.md), besonders „Datenschicht — Fallen beim Ändern“:
  Schreiben nur über `apply_event_change`, Identität über `occurrenceKey`, Serien in Wandzeit.
  §1 ändert keinen Schreibpfad.
- Tests: `bun test` für reine Funktionen, `bun run test:rn` für Screens; Befehle über `mise exec --`.
- Doku einmal am Branch-Ende: **ADR-063** (Serie vorausrechnen, Verhältnis zu ADR-026/027),
  [docs/architecture.md](../../architecture.md) (optimistische Anzeige), Roadmap-Schritt 7 als
  erledigt, in `docs/TODO.md` sechs Einträge gelöscht, einer neu und der 🎨-Eintrag aus §2 ergänzt.

## Dem Builder überlassen

- Name und Ort der Vorausrechnungs-Funktion, Form der Hilfsfunktionen in `visibleOccurrences`.
- Wie `onMutate` zwischen neuem und altem Weg verzweigt, solange die Regeln aus §1 gelten.
- Technik des Fokussprungs in §5 (nativ `AccessibilityInfo.setAccessibilityFocus`, Web
  `focus()`; Vorbild für Web: [RadioGroup.tsx](../../../app-sections/shared/RadioGroup.tsx)).
- Reihenfolge und Bündelung der Aufgaben im Plan.
