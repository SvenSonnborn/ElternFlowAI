# Alle Schreib-Knöpfe sperren, Schritt 4 bearbeitet sein Kind — Design

Design für den Branch `fix/schreib-knoepfe-sperren` (Roadmap Schritt 13, die beiden Folgeposten aus `docs/TODO.md`:
„Weitere Schreib-Knöpfe sperren nicht synchron“ und „Zurück auf den ausgefüllten Schritt 4 und erneut ‚Weiter‘ legt ein
zweites Kind an“). Baut auf ADR-071 und `2026-12-09-onboarding-doppeltippen-design.md` auf.

## Warum

ADR-071 hat das Doppeltippen in den Termin-Formularen, im Onboarding und bei den Einladungen im Familie-Tab abgefangen.
Alle anderen Knöpfe, die schreiben, sperren sich weiter nur über `isPending`/`disabled`, und das greift erst mit dem
nächsten Render. Zwei Taps davor legen ein Kind oder eine Aufgabe doppelt an, planen zwei Löschungen ein oder rufen nach
dem Speichern zweimal `router.back()` auf und springen damit einen Screen zu weit zurück. Der TODO-Eintrag nennt fünf
solche Knöpfe, die Bestandsaufnahme hat mehr gefunden.

Schritt 4 ist ein zweiter, verwandter Fehler: Wer von Schritt 5 zurückgeht und erneut „Weiter“ tippt, legt dasselbe Kind
ein zweites Mal an. Das ist kein Doppeltipp, sondern dieselbe Fehlerklasse, die ADR-069 für Schritt 2 behoben hat.

## Ziele

- Jeder Knopf, der schreibt, sperrt synchron: Zwei Taps vor dem nächsten Render lösen genau eine Aktion aus.
- Nach erfolgreichem Verlassen bleibt der Screen gesperrt, bis er wieder den Fokus bekommt (wie im Onboarding).
- Wer nach einem Fehler oder einem abgebrochenen Dialog auf dem Screen bleibt, kann sofort erneut tippen.
- Schritt 4 bearbeitet nach der Rückkehr das Kind, das er selbst angelegt hat, statt ein zweites anzulegen.
- Danach stimmt in CLAUDE.md der Satz: „Jeder Knopf, der schreibt, sperrt synchron; Schalter und reine Navigation
  nicht.“

## Nicht-Ziele

- **Schalter und Häkchen:** Aufgabe abhaken (`TaskRow`), Erinnerung an/aus (`EventDetailScreen`), Design und Sprache
  (`SettingsScreen`). Jeder Tipp schaltet um; zwei Tipps sollen zweimal umschalten.
- **Reine Navigation:** Listenzeilen, „Kind hinzufügen“, der Mikrofon-Knopf, Links in den Einstellungen. Ein doppelt
  geöffneter Screen ist lästig, schreibt aber nichts. Ausnahmen sind „Bearbeiten“ im Termin-Detail (steht im TODO) und
  „Ändern“ im Essen-Zeilenmenü (teilt sich die Sperre mit „Entfernen“, siehe unten). Für den Rest kommt ein neuer
  Eintrag nach `docs/TODO.md`.
- **Abmelden in `InviteLinkHost`:** Das löst ein Link aus, kein Knopf.
- **Die Termin-Formulare** (`EventCreateScreen`, `EventEditScreen`) behalten ihre Sperre pro Knopf. Sie funktioniert,
  ein Umbau wäre keine gezielte Änderung.
- **Fremde Änderungen am Kind** zwischen Anlegen und Bearbeiten in Schritt 4. Während des Onboardings ist der Nutzer in
  aller Regel allein in der Familie; eine Konflikterkennung wie bei Aufgaben lohnt sich hier nicht.

## Anti-Ziele

- Ein Knopf, der aktiv aussieht und auf Tippen nichts tut, weil seine Sperre nicht wieder aufgeht.
- Eine zeitbasierte Sperre (Taps innerhalb von x ms ignorieren): geraten statt sicher.
- Ein Schalter, der den zweiten Tipp verschluckt.

## Ansätze

| Ansatz                                                                    | Urteil                                                                                                                                                                                     |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **A. Eine Sperre pro Screen, Freigabe bei Fokus und durch den Aufrufer**  | **Gewählt.** Dasselbe Muster wie Onboarding und Familie-Tab (ADR-071); „Speichern“ und „Löschen“ eines Screens schließen sich aus.                                                         |
| B. Eine Sperre pro Knopf, wie in den Termin-Formularen                    | Verworfen: „Speichern“ und „Löschen“ im Kinderprofil oder in der Aufgabe könnten sich überholen; „Bearbeiten“ im Termin-Detail bräuchte trotzdem die Freigabe bei Fokus, also zwei Muster. |
| C. Die Sperre steckt im `Button` und gilt, solange dessen `onPress` läuft | Verworfen: gibt frei, sobald die Anfrage fertig ist, also während der Schließ-Animation (Lücke 2 aus ADR-071); Menüeinträge, Dialoge und mehrere Knöpfe pro Screen deckt sie nicht ab.     |

**Schritt 4** hat nur einen vernünftigen Weg: Die Screen-Instanz merkt sich das Kind, das sie angelegt hat. Verworfen:

- Bearbeiten anhand des Server-Stands wie in Schritt 2: „Weiteres Kind anlegen“ in Schritt 5 pusht eine frische
  Instanz von Schritt 4, die anlegen muss, obwohl es dann schon Kinder gibt.
- Das Formular nach dem Anlegen leeren: verliert Eingaben, und `patterns/onboarding.md` verlangt, dass man ohne
  Datenverlust zurückgehen kann.
- Zurück aus Schritt 5 sperren: verbietet dasselbe Pattern-Doc.

## Entscheidungen

### Baustein

- `useStepLock` zieht aus `app-sections/onboarding/` nach `app-sections/shared/` und heißt dort `useScreenLock`
  (Export über `@/app-sections/shared`). Das Verhalten bleibt: eine Sperre pro Komponenteninstanz, Freigabe, wenn der
  Screen den Fokus bekommt. Die Onboarding-Schritte importieren den neuen Namen, `useStepLock` fällt weg, sein
  Docstring geht mit und wird allgemein formuliert. _(Name und Ort: meine Wahl.)_
- Alle Screens dieses Branches nutzen `useScreenLock`, auch die, auf denen die Fokus-Freigabe nie greift (Login,
  Dashboard). Ein Muster statt zwei; die Freigabe bei Fokus schadet dort nicht. _(Meine Wahl.)_
- Die sichtbare Sperre über `isPending`, `disabled` und `loading` bleibt; die synchrone Sperre kommt dazu.

### Freigaberegeln

Für jeden Screen gilt dieselbe Regel, die Tabelle unten wendet sie an:

1. **Erfolg, und der Screen wird verlassen** (`back`, `replace`, `push`, oder `AuthGate` schaltet um): Die Sperre
   bleibt zu und öffnet erst, wenn der Screen wieder den Fokus bekommt.
2. **Fehler, und der Screen bleibt:** `unlock()`, damit ein erneuter Tipp sofort wirkt.
3. **Bestätigungsdialog:** Die Sperre schließt vor dem Dialog. Abbrechen gibt sie frei (wie „Widerrufen“ im
   Familie-Tab).
4. **Erfolg, und der Screen bleibt:** Freigabe, sobald die Aktion fertig ist. Einzige Abweichung ist der Wochenplan
   (unten).

### Pro Screen

| Screen                     | Knöpfe, die sich die Sperre teilen          | Bei Erfolg                                                   | Freigabe                                                                       |
| -------------------------- | ------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `ChildProfileScreen`       | Speichern (Anlegen und Bearbeiten), Löschen | Toast, `router.back()`                                       | Fehler; Abbruch im Lösch-Dialog                                                |
| `ParentProfileScreen`      | Speichern                                   | `router.back()`                                              | Fehler                                                                         |
| `TaskCreateScreen`         | Speichern                                   | zurück                                                       | Fehler, solange der Screen steht                                               |
| `TaskEditScreen`           | Speichern, Löschen                          | zurück; ein Konflikt verlässt den Screen ebenfalls           | Fehler ohne Konflikt, solange der Screen steht; Abbruch im Lösch-Dialog        |
| `EventDetailScreen`        | Bearbeiten, Löschen                         | Bearbeiten: Formular liegt darüber; Löschen: `router.back()` | Fokus (Rückkehr aus dem Formular); Abbruch im Bestätigungs- oder Umfang-Dialog |
| `MealPickScreen`           | jede Rezeptzeile                            | `planned`: zurück                                            | `cancelled`, `failed`                                                          |
| `MealScheduleScreen`       | Einplanen                                   | `planned`: zurück                                            | `cancelled`, `failed`                                                          |
| `WeekPlanGrid` (Essen-Tab) | „Ändern“ und „Entfernen“ im Zeilenmenü      | Menü schließt, der Tab bleibt                                | sobald ein Zeilenmenü aufgeht; Fokus (Rückkehr aus der Rezeptwahl)             |
| `DashboardScreen`          | Alternative tauschen                        | der Tab bleibt                                               | wenn `swapMeal` fertig ist                                                     |
| `SettingsScreen`           | Abmelden                                    | `AuthGate` leitet zum Login                                  | Abbruch im Dialog; Fehler                                                      |
| `LoginScreen`              | Anmelden                                    | `AuthGate` schaltet um                                       | Fehler                                                                         |
| `RegisterScreen`           | Konto anlegen                               | `router.replace` zur Bestätigung                             | Fehler                                                                         |
| `ResetPasswordScreen`      | Link senden                                 | bleibt und zeigt „gesendet“                                  | wenn die Anfrage fertig ist; erneutes Senden bleibt möglich                    |
| `NewPasswordScreen`        | Speichern                                   | abmelden, `router.replace` zum Login                         | Fehler beim Speichern oder Abmelden                                            |

Zu einzelnen Zeilen:

- **`MealPickScreen`/`MealScheduleScreen`:** `useMealPlanning` zählt laufende Planungen (`inFlight`) und setzt `busy`
  als React-Zustand. Das ist keine synchrone Sperre und bleibt, wie es ist; die Sperre kommt in die beiden Screens.
- **`WeekPlanGrid`:** „Entfernen“ plant über `useUndoableDelete` eine Löschung ein und schließt das Menü; der Tab bleibt
  stehen, es gibt also weder Fokuswechsel noch ein Ende, auf das man warten könnte (die Löschung läuft erst nach dem
  Rückgängig-Fenster). Der Store für offene Löschungen fängt doppelte Einträge für dieselbe Zeile nicht ab. Darum öffnet
  die Sperre, wenn das nächste Zeilenmenü aufgeht. „Ändern“ teilt sich die Sperre, weil beide Einträge dieselbe Zeile
  betreffen und einander ausschließen. _(Meine Wahl.)_
- **`TaskEditScreen`:** `submit` ist auch der Weg des Wiederholungsversuchs aus dem Konflikt-Dialog, der nach dem
  Verlassen läuft. Die Sperre schließt in `onSave`, nicht in `submit`. Freigegeben wird nur im Fehlerzweig ohne
  Konflikt, solange der Screen steht (`hasLeft`).
- **`EventDetailScreen`:** Detail und Formular sind beide `formSheet`. Die Freigabe bei Fokus muss auch greifen, wenn
  das Formular per Wischen geschlossen wird; das prüft ein Sichtlauf auf iOS (siehe Prüfen).
- **`SettingsScreen`, `LoginScreen`:** Nach erfolgreichem Abmelden oder Anmelden bleibt die Sperre zu und braucht
  keine eigene Freigabe. Beim Abmelden ersetzt `AuthGate` den ganzen Navigator (`gateLayout`, ADR-040), nach dem
  nächsten Anmelden steht also eine frische Instanz mit offener Sperre. Beim Anmelden ersetzt der Redirect den
  Login-Screen.

### Schritt 4 bearbeitet sein Kind

- `Step4FirstChild` merkt sich die Zeile, die `createChild.mutateAsync` zurückgibt, in einem Zustand der Instanz
  (`created`). Kein Store und keine Ableitung aus dem Server-Stand, weil eine frische Instanz aus „Weiteres Kind
  anlegen“ anlegen muss.
- **„Weiter“ ohne `created`:** anlegen wie heute, danach `created` setzen und zu Schritt 5.
- **„Weiter“ mit `created`:** Die Formularwerte werden so verglichen, wie sie gespeichert würden: Name getrimmt,
  Geburtstag als `yyyy-MM-dd`, Farbe, Schule getrimmt oder `null`, Allergien als Menge. Gleich: nur
  `router.push("/(onboarding)/5")`. Verschieden: `useUpdateChild` mit allen Feldern, danach `created` auf die
  zurückgegebene Zeile setzen und zu Schritt 5. `grade`, `likes` und `dislikes` zeigt Schritt 4 nicht; sie gehen
  unverändert aus `created` mit, weil `useUpdateChild` alle Felder schreibt.
- **Fehler beim Bearbeiten:** dieselbe Meldungsbox wie beim Anlegen, der Nutzer bleibt, die Sperre öffnet. Vor jedem
  Schreiben werden beide Mutationen zurückgesetzt (`reset()`), damit keine alte Meldung stehen bleibt (wie in
  `Step2Edit`).
- **Das gemerkte Kind ist weg** (auf einem anderen Gerät gelöscht): Das Update scheitert an `.single()`, die
  Meldungsbox erscheint, „Überspringen“ führt weiter. Kein Rückfall aufs Anlegen; der Fall ist während des Onboardings
  kaum erreichbar, weil der Familie-Tab dort nicht offen ist. _(Meine Wahl.)_
- Die Felder bleiben gewöhnlicher Zustand. Entwürfe über Live-Werten wie in Schritt 2 braucht es nicht: Die Werte hat
  diese Instanz selbst eingegeben, es kommt nichts nach.
- Der Knopf heißt weiter „Weiter“ (`onb.s4.save`); es gibt keinen neuen Text.
- **„Überspringen“ nach dem Anlegen** geht wie heute ohne Schreiben zu Schritt 5. Wer das Formular danach geändert hat,
  verwirft die Änderung damit. Das ist die Bedeutung von „Überspringen“. _(Meine Wahl.)_

### Tests

- Jeder Screen der Tabelle bekommt Jest-Fälle (`*.jest.tsx`) nach dem Vorbild der Onboarding-Tests (`tapTwice`,
  `refocus` aus `@/testing/`): Zwei Taps lösen eine Mutation und höchstens eine Navigation aus. Nach einem Fehler wirkt
  ein erneuter Tipp. Nach einem abgebrochenen Dialog wirkt ein erneuter Tipp. Wo der Screen verlassen wird, wirkt ein
  Tipp erst nach `refocus` wieder.
- Schritt 4: Anlegen, `refocus`, „Weiter“ ohne Änderung schreibt nichts und pusht Schritt 5. Mit Änderung schreibt es
  genau ein Update mit den geänderten Werten und den unveränderten `grade`/`likes`/`dislikes`, kein Insert. Ein
  gescheitertes Update zeigt die Meldung und lässt erneut tippen. Eine frische Instanz legt an.

### Prüfen

- `bun run typecheck`, `bun lint`, `bun test`, `bun run test:rn`.
- Sichtlauf auf iOS: Termin-Detail → „Bearbeiten“ → Formular per Wischen schließen → „Bearbeiten“ reagiert wieder.
  Dasselbe nach „Speichern“ im Formular.
- Sichtlauf (Web oder nativ) für Schritt 4: Kind anlegen, zurück, Namen ändern, „Weiter“; im Familie-Tab steht danach
  ein Kind mit dem neuen Namen.

### Dokumentation am Ende des Branches

- Neuer ADR: alle Schreib-Knöpfe sperren pro Screen, Freigaberegeln, Schalter und Navigation ausgenommen, Schritt 4
  bearbeitet sein Kind. Er löst in ADR-071 die Stelle „bisher nur Onboarding, Familie-Tab und Termin-Formulare“ und den
  Namen `useStepLock` ab.
- CLAUDE.md: Der Absatz zu `createSubmitLock`/`useStepLock` sagt danach „jeder Knopf, der schreibt“, nennt
  `useScreenLock` und nimmt Schalter und reine Navigation aus. Der Verweis auf die Liste in `docs/TODO.md` fällt weg.
- `docs/TODO.md`: Die beiden erledigten Einträge werden gelöscht, ein neuer für doppelt geöffnete Screens durch reine
  Navigation kommt dazu.
- `docs/roadmap.md`: Schritt 13 verliert die beiden Folgeposten; die Laktose-Arbeit bleibt.
- `docs/eltern-flow-ai-project-structure.md`: `useStepLock` unter `onboarding/` fällt weg, `useScreenLock` steht unter
  `shared/`.

## Dem Bauenden überlassen

- Zuschnitt und Reihenfolge der Aufgaben.
- Wie `WeekPlanGrid` die Sperre beim Öffnen eines Menüs freigibt.
- Ob der Vergleich in Schritt 4 eine reine Funktion mit eigenem `bun test` wird.
- Wo vorhandene Jest-Dateien erweitert und wo neue angelegt werden.
