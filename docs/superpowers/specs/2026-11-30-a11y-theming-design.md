# Barrierefreiheit und Theming ohne Designer — Design

Roadmap-Schritt 6. Branch `fix/a11y-theming`. Kurze Spec; vier kleine Punkte und ein mittlerer.

## Ziel und Warum

Fünf Lücken aus [docs/TODO.md](../../TODO.md) („Weitere Out-of-Scope-Items“), die sich ohne neue
Copy und ohne Designentscheidung schließen lassen. Wer im dunklen Design oder mit Screenreader bzw.
Tastatur arbeitet, stößt heute an jede davon.

## Ziele

1. **Statusleiste folgt dem App-Theme.** Dunkles App-Theme → helle Statusleisten-Schrift, helles →
   dunkle, unabhängig vom System. Heute `style="auto"` in [app/\_layout.tsx](../../../app/_layout.tsx).
2. **Plus-Feld des heutigen Tags im Essensplan kippt mit.** In
   [WeekPlanGrid.tsx](<../../../app-sections/(tabs)/essen/WeekPlanGrid.tsx>) wird `bg-white/70`
   zu `bg-card`.
3. **Kalender-Tageszellen sagen das Datum in der App-Sprache an** („Mittwoch, 4. November“ /
   „Wednesday, November 4“) statt `2026-11-04`, und der gewählte Tag trägt `aria-selected`.
   Formatierung wie im Essensplan: date-fns mit `de`/`enUS`.
4. **Avatare sagen den Namen an, nicht die Initialen — und schweigen, wo der Name danebensteht.**
   [ChildAvatar.tsx](../../../app-sections/shared/ChildAvatar.tsx) ist standardmäßig ein Bild mit dem
   Namen als Label; mit `decorative` ist er für Screenreader versteckt (`aria-hidden`, wie
   [Icon.tsx](../../../app-sections/shared/Icon.tsx)). `decorative` an allen Verwendungen außer
   [TaskRow.tsx](<../../../app-sections/(tabs)/aufgaben/TaskRow.tsx>), wo der Avatar der einzige
   Hinweis auf das Kind ist.
5. **Radiogruppen auf Web per Pfeiltaste.** Neuer Baustein `RadioGroup` in `app-sections/shared/`.
   Alle neun Gruppen tauschen ihre äußere `View` dagegen: MemberPicker, TypePicker, FilterChipRow,
   RecurrenceRadio (bekommt dabei erst Rolle und Label), die Farbreihen in Step2FamilyAndName,
   Step4FirstChild, ParentProfileScreen, ChildProfileScreen, die Slot-Wahl in MealScheduleScreen.
   Auf Web gilt in jeder Gruppe:
   - genau ein Tab-Stopp: die gewählte Option, ohne Auswahl die erste freie;
   - Pfeil rechts/unten → nächste freie Option, links/oben → vorige; am Ende geht es von vorn
     weiter; der Pfeil setzt Fokus **und** Auswahl und scrollt die Seite nicht;
   - deaktivierte Optionen werden übersprungen; Leertaste und Enter bleiben wie heute.

## Nicht-Ziele

- Keine neue Copy, keine neuen i18n-Schlüssel.
- Nativ ändert sich an den Radiogruppen nichts: Screenreader führen dort selbst (ADR-054).
- Die übrigen a11y-Einträge im Backlog (Monatspfeile, Tag-Pillen, Schalterspur, Kalender-Locale beim
  ersten Öffnen) bleiben stehen; sie brauchen Copy, Design oder sind ein anderer Fehler.

## Darf nicht passieren

- Eine Radiogruppe ist per Tastatur gar nicht mehr erreichbar, etwa weil keine Option gewählt ist
  oder die gewählte deaktiviert ist.
- Ein Pfeil in einer Gruppe wählt in einer anderen Gruppe derselben Seite aus.
- Eine Zeile verliert den Namen in ihrer Ansage, weil der Avatar versteckt ist und kein Text
  danebensteht.

## Ansätze

- **Radiogruppe — A: `RadioGroup` mit Kontext (gewählt).** Der Container stellt einen Kontext; jede
  `SelectionPressable` mit Rolle `radio` darin meldet sich an und bekommt von der Gruppe Tab-Stopp
  und Pfeiltasten. Die Gruppen tauschen nur ihre Hülle, die Optionen bleiben, wie sie sind.
- **B: Tastenlogik in jeder Gruppe.** Verworfen: neunmal derselbe Code.
- **C: `RadioGroup` rendert die Optionen selbst** (`options`/`value`/`onChange`/`renderOption`).
  Verworfen: Jede Gruppe hat ihr eigenes Optionslayout (Chips, Farbfelder, Avatare, Listenzeilen);
  alle neun müssten umgeschrieben werden.
- **Avatar:** Standard mit Label, `decorative` als Ausnahme (gewählt), statt umgekehrt. Eine neue
  Verwendung ohne Namen daneben bleibt so ansagbar; eine doppelte Ansage schadet weniger als eine
  fehlende.
- **Auswahl im Kalender:** `aria-selected` am Knopf (gewählt), wie die Slot-Tabs in WeekPlanGrid.
  Verworfen: „ausgewählt“ ins Label (neue Copy) und Rolle `radio` für jeden Tag (der ganze Monat
  wäre eine Radiogruppe mit 42 Optionen). Grenze: Auf Web wertet der Browser `aria-selected` an
  Rolle `button` nicht aus; nativ sagen VoiceOver und TalkBack „ausgewählt“.

## Entscheidungen (meine, zur Prüfung)

- Die Statusleiste kommt als kleine Komponente `ThemedStatusBar` neben den `ThemeProvider`
  ([ThemeProvider.tsx](../../../design-system/ThemeProvider.tsx)), damit ein Test sie erreicht;
  `app/_layout.tsx` setzt sie an die Stelle der heutigen `<StatusBar style="auto" />`.
- Eine ESLint-Regel verbietet `accessibilityRole="radiogroup"` außerhalb von `RadioGroup`, nach dem
  Vorbild der `SelectionPressable`-Regel (ADR-054). Ohne sie fiele eine neue Gruppe still auf das
  alte Verhalten zurück.
- Am Branch-Ende: ein ADR zur Radiogruppe; die fünf Einträge in `docs/TODO.md` fallen in den
  Commits weg, die sie erledigen; Schritt 6 verschwindet aus der Roadmap; was nur am Gerät prüfbar
  ist (Statusleiste, Ansagen nativ), geht als Eintrag in Roadmap-Schritt 10.

## Dem Umsetzenden überlassen

- Wie Optionen sich anmelden und in welcher Reihenfolge die Gruppe sie führt; auf Web muss sie der
  Reihenfolge im DOM folgen, auch wenn eine Option später dazukommt.
- Teststrategie im Detail. Mindestens: Jest-Tests für jeden der fünf Punkte (für Radiogruppen mit
  `Platform.OS = "web"` wie in `SelectionPressable.jest.tsx`: Tab-Stopp, Pfeile in beide Richtungen
  mit Umlauf, Überspringen deaktivierter Optionen, keine Auswahl, nativ unverändert) und ein
  Sichtlauf auf Web: Tab landet auf der gewählten Option, Pfeile wechseln Fokus und Auswahl, Tab
  verlässt die Gruppe; Plus-Feld im dunklen Design.
