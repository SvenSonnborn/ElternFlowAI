# E2E-Lauf mit Konto — Design

Roadmap-Schritt 11. Stand 2026-12-04.

## Ziel und Warum

Der Maestro-Startcheck ([ADR-057](../../decision-log.md)) endet am Login-Screen. Alles dahinter prüfen
wir bisher von Hand im Simulator oder Emulator. Dieser Schritt baut einen Lauf, der sich mit einem
Seed-Konto an einer lokalen Supabase anmeldet und echte Abläufe durchspielt. Danach lassen sich
weitere Abläufe ohne Handarbeit prüfen.

Der erste Ablauf ist der offene Eintrag „Hintergrund-Flushen ist nur per E2E prüfbar“
([docs/TODO.md](../../TODO.md), Abschnitt Undo-Delete): Geht die App in den Hintergrund, während ein
Undo-Fenster offen ist, muss die Löschung trotzdem auf dem Server ankommen
([useFlushPendingDeletes.ts](../../../features/shared/useFlushPendingDeletes.ts)). Ein Unit-Test kann
das nicht zeigen, weil der RN-Mock `AppState`-Listener nie aufruft.

**Wann der Lauf warnt (Svens Entscheidung):** automatisch nach dem Merge, nicht als Pflicht-Check auf
PRs. Ein Fehler zeigt sich also erst auf `main`, dafür wartet kein PR auf einen zusätzlichen
Android-Build, und ein zufälliges Rot blockiert nichts.

## Ziele

1. Neuer Workflow `.github/workflows/e2e.yml` mit einem Android-Job. Er läuft
   - bei jedem Push auf `main`, außer bei Commits, die nur Markdown ändern,
   - einmal pro Woche per `schedule`,
   - per `workflow_dispatch`.
2. Im Job laufen eine frische lokale Supabase (Migrationen und `seed.sql`) und ein eigener
   Release-APK, der genau diese Supabase anspricht.
3. Ein Maestro-Flow meldet sich als `a@test.local` an und prüft das Hintergrund-Flushen (siehe
   [Der Flush-Flow](#der-flush-flow)).
4. Der TODO-Eintrag „Hintergrund-Flushen ist nur per E2E prüfbar“ wird gelöscht.
5. Derselbe Flow läuft auch lokal, auf iOS und Android, gegen die Einrichtung aus
   [SETUP §7](../../../supabase/SETUP.md) (Debug-Build, zweiter Metro auf Port 8084, ADR-067), und
   kommt dort zum selben Urteil wie in der CI. Deshalb prüft der Flow das Ergebnis selbst (siehe
   [Der Flush-Flow](#der-flush-flow)).

## Nicht-Ziele

- **Kein Pflicht-Check, dauerhaft kein PR-Trigger.** (Während des Branches gibt es einen
  vorübergehenden, siehe [Nachweis im PR](#nachweis-im-pr).)
- **Kein iOS in der CI.** Die macOS-Runner haben kein Docker, dort läuft keine lokale Supabase.
- **Keine weiteren Abläufe** in diesem Branch. Login ist nur Baustein des Flush-Flows.
- **Kein Skript für lokale Läufe.** Lokal startet man den Flow mit `maestro test`; wie, steht in der
  Doku.
- `native-build.yml`, `scripts/startcheck.sh` und `.maestro/startcheck.yaml` ändern ihr Verhalten nicht.
- Keine Änderung an Undo-Fenster, Toast oder Flush-Logik.

## Anti-Ziele

1. **Falsches Grün beim Flush-Flow.** Löscht der normale Timer nach `UNDO_WINDOW_MS`, sieht das
   Ergebnis auf dem Server genauso aus wie ein Flush. Ein Lauf, der zu langsam war, um das zu
   unterscheiden, darf nicht grün werden.
2. **Ein normaler Build erlaubt unverschlüsseltes HTTP oder trägt die lokale URL.** Das gilt für den
   Startcheck-APK, lokale Builds und spätere Store-Builds. Nur der E2E-Build darf beides.
3. **Rot ohne Angabe, wer schuld ist.** Jedes Rot sagt, ob die Prüfumgebung (Supabase startet nicht,
   Emulator bootet nicht, Maestro lässt sich nicht installieren) oder die App gescheitert ist. Anders
   als beim Startcheck (ADR-057 Decision 3) endet auch ein Ausfall der Umgebung rot (Svens
   Entscheidung): Nach dem Merge sieht eine Warnung auf einem grünen Lauf niemand, und ein dauerhaft
   kaputter Aufbau prüfte still nichts mehr. Ein Rot blockiert hier nichts, weil der Lauf kein
   Pflicht-Check ist.
4. **Der Lauf spricht mit live.** Der Workflow kennt keine Secrets und keine Projekt-URL.

## Rahmenbedingungen

- **Android-Release blockiert `http://`.** Ab API 28 ist unverschlüsselter Verkehr von Haus aus aus;
  die lokale Supabase spricht nur HTTP (REST und Realtime-WebSocket).
- **Der Emulator erreicht die Supabase des Runners** per `adb reverse tcp:54321 tcp:54321` unter
  `http://127.0.0.1:54321`. Die Weiterleitung muss nach dem Boot gesetzt werden, also im `script` der
  Emulator-Action.
- **Ein neuer Workflow ist vor dem Merge nicht per Knopf startbar.** `workflow_dispatch` erscheint erst,
  wenn die Datei auf dem Default-Branch liegt.
- **Der Emulator in der CI läuft auf Englisch.** Der Flow greift deshalb über `testID`s zu, nicht über
  Text. Der Bestätigungsdialog ist ein nativer `Alert` aus
  [confirmDialog.ts](../../../app-sections/shared/confirmDialog.ts) mit den Knöpfen
  `[cancel, destructive]`. Auf Android liegt „Löschen“ damit auf dem positiven Knopf
  (`android:id/button1`).
- **Seed:** Konto A `a@test.local`, Passwort `lokal-test-1`, hat eine Familie und landet nach dem Login
  in den Tabs ([decideRoute.ts](../../../features/auth/decideRoute.ts)). Die offene Aufgabe
  „Mathe-Blatt“ hat die feste Id `a1a1a1a1-0000-4000-8000-000000000001`.
- **Speicher:** Der Ubuntu-Runner hat 16 GB. Gradle, rund zehn Supabase-Container und ein Emulator
  mit 4 GB müssen nebeneinander passen.
- **Einen Pin für Maestro.** Version und Prüfsumme stehen in `scripts/startcheck.sh` und werden von
  Renovate über einen Regex gehoben ([development.md](../../development.md#renovate)). Der E2E-Lauf
  benutzt denselben Pin, keine zweite Kopie.

## Ansätze

| Ansatz                                                               | Abwägung                                                                                                                                                                                                                                    |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A: eigener Workflow `e2e.yml` mit eigenem Release-APK**            | **Gewählt.** Klar getrennt von den Pflicht-Checks, `native-build.yml` bleibt unberührt. Kostet auf `main` einen zweiten Android-Build und doppelt Teile des Setups; Laufzeit stört nach dem Merge niemanden.                                |
| B: Zusatz-Job in `native-build.yml`, der den Startcheck-APK mitnutzt | Spart einen Build. Dann trüge aber der Startcheck-APK lokale URL und HTTP-Erlaubnis und wäre nicht mehr die ausgelieferte Konfiguration (ADR-057). Außerdem überspringt `native-build` auf `main` oft den Build wegen der Marke. Verworfen. |
| C: Debug-Build mit Metro im Job                                      | ADR-057 nennt Metro im Job die größte Fehlerquelle; Debug ist zudem nicht, was ausgeliefert wird. Verworfen.                                                                                                                                |
| D: Maestro Cloud oder EAS                                            | Braucht Konto und kostet Geld. Verworfen.                                                                                                                                                                                                   |

## Aufbau

### Workflow `e2e.yml`

Ein Job, Android, `ubuntu-latest`. Die Bausteine gibt es schon in `native-build.yml` und `db.yml`;
dort steht auch, warum sie so gebaut sind (gepinntes mise, `persist-credentials: false`, JDK-Prüfung,
KVM-Regel, Emulator-Parameter).

1. Checkout, Toolchain über mise, Abhängigkeiten.
2. `supabase start`. URL und Publishable Key kommen aus `supabase status -o env`, wie in `db.yml`.
3. Prebuild und `assembleRelease` mit
   - `EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321` und dem lokalen Publishable Key,
   - der E2E-Variable, die das Config-Plugin einschaltet (siehe unten).

   Den Gradle-Cache von `main` liest der Job nur, er schreibt ihn nicht: Sein Build hat dieselben
   Abhängigkeiten, ein eigener Eintrag würde nur Platz belegen.

4. Maestro über `scripts/startcheck.sh install-maestro`.
5. Emulator-Action mit denselben Geräteparametern wie der Startcheck; ihr `script` ruft den
   E2E-Ablauf auf.
6. Urteil und Diagnose-Artefakt nach dem Muster des Startchecks: Screenshot, `logcat`, Maestro-Ausgabe,
   bei Rot immer, sonst nur, wenn ein Versuch scheiterte.

**Ein Versuch** ist: App frisch installieren, `adb reverse` setzen, Flow laufen lassen; das Ergebnis
auf dem Server prüft der Flow selbst. Scheitert er, folgt genau eine Wiederholung, und vor ihr wird die Datenbank mit
`supabase db reset` auf den Seed zurückgesetzt, weil der erste Versuch die Aufgabe schon gelöscht
haben kann.

**Wertung:** Jeder Fehler färbt den Job rot, auch einer der Prüfumgebung (Anti-Ziel 3). Die
Fehlermeldung im Checks-Tab nennt, ob die Umgebung (Supabase, KVM, Maestro-Installation,
Emulator-Boot) oder die App gescheitert ist; ab dem Installieren der App zählt jeder Fehler gegen die
App. Gewarnt wird über GitHubs Mail bei einem roten Lauf, es wird nichts Zusätzliches gebaut.

### Config-Plugin für unverschlüsseltes HTTP

Ein lokales Config-Plugin im Repo, in `app.json` eingetragen. Es tut nichts, solange die E2E-Variable
beim Prebuild nicht gesetzt ist. Ist sie gesetzt, erlaubt es im Android-Manifest unverschlüsselten
Verkehr. Ein Test mit `bun test` belegt beide Fälle, vor allem den No-op ohne Variable (Anti-Ziel 2).
Verworfen: ein `sed` auf das Manifest im Workflow, weil es nach einer Änderung der Expo-Vorlage still
nichts mehr ersetzt.

### `testID`s in der App

Der Flow braucht feste Griffe, die nicht an Sprache und Copy hängen:

- E-Mail-Feld, Passwort-Feld und Anmelde-Knopf im [LoginScreen](../../../app-sections/auth/LoginScreen.tsx).
  [Field](../../../app-sections/shared/Field.tsx) reicht dafür eine `testID` an sein `TextInput` durch.
- Ein Erkennungszeichen dafür, dass die Tabs geladen sind.
- Der Lösch-Knopf im [TaskEditScreen](../../../app-sections/task/TaskEditScreen.tsx).

Jede neue `testID` sichert ein `*.jest.tsx` ab, wie `login-screen` in `LoginScreen.jest.tsx`.

### Der Flush-Flow

Die Flows liegen unter `.maestro/`, getrennt vom Startcheck, der Login als eigener Teil-Flow.

1. App mit leerem Zustand starten, als `a@test.local` anmelden, warten, bis die Tabs da sind.
2. Auf dem Server nachsehen, dass A die Aufgabe `a1a1…` sieht. Fehlt sie, bricht der Flow mit dem
   Hinweis auf `supabase db reset` ab. So kann eine leere Antwort später nicht an RLS oder einem
   verbrauchten Seed liegen.
3. Die Aufgabe „Mathe-Blatt“ per Deep-Link öffnen: `elternflow://task/edit/a1a1a1a1-0000-4000-8000-000000000001`.
4. Löschen tippen. **Unmittelbar vor** dem Bestätigen im Dialog die Startzeit `t0` festhalten, dann
   bestätigen. Das Undo-Fenster ist jetzt offen, und sein Timer startet frühestens jetzt, also nach `t0`.
5. Home-Taste: Die App geht in den Hintergrund, der Flush feuert.
6. Den Server abfragen, bis die Zeile weg ist, längstens bis `t0 + UNDO_WINDOW_MS`.
   - Ist sie rechtzeitig weg, ist der Lauf grün: Der Timer kann bis dahin nicht gefeuert haben, gelöscht
     hat also der Flush.
   - Ist sie noch da, ist der Lauf rot („Flush kam nicht vor Ablauf des Undo-Fensters an“).
   - Lag schon die Home-Taste hinter `t0 + UNDO_WINDOW_MS`, ist der Versuch rot mit eigener Meldung
     („zu langsam, Ergebnis nicht aussagekräftig“).

**Die Prüfungen stehen im Flow, nicht im Workflow** (Schritte 2 und 6, per Maestros `runScript` mit
seinem `http`-Modul gegen die REST-Schnittstelle der lokalen Supabase, angemeldet als A). Damit gilt
dasselbe Urteil lokal und in der CI, und es gibt keine zweite Kopie der Prüfung im Workflow. Den Wert
von `UNDO_WINDOW_MS` bekommt der Flow aus
[pendingDeletes.ts](../../../features/shared/pendingDeletes.ts), nicht als Kopie: Entweder übergibt
ihn der Aufruf, oder ein Test mit `bun test` hält Flow-Wert und Konstante gleich.

Warum Abfragen statt App beenden (so stand es im ersten Entwurf): Home und sofort danach Beenden prüft
auch, ob der Request das Gerät vor dem Beenden verlassen hat. Das ist ein Rennen, das ein echter Nutzer
nicht hat, und es färbte grundlos rot. Die Frist ab `t0` beweist den Flush direkt: Was vor ihrem Ende
gelöscht ist, kann nur der Flush gelöscht haben (Anti-Ziel 1). Die Zeit misst allein der Rechner, auf
dem Maestro läuft; Uhren von Gerät und Rechner müssen nicht übereinstimmen.

### Nachweis im PR

Weil der Workflow vor dem Merge nicht per Knopf startbar ist, trägt er während des Branches einen
zusätzlichen `pull_request`-Trigger. Er wird vor dem Merge entfernt. Im PR müssen stehen:

- **Grün** in der CI mit dem fertigen Code.
- **Gegenprobe rot** in der CI: Mit vorübergehend abgeschaltetem Listener in `useFlushPendingDeletes`
  muss der Lauf an Schritt 6 scheitern. Der Commit dafür wird danach zurückgenommen. Erst diese Probe
  zeigt, dass der Flow auf der Hardware der CI schnell genug ist, um Flush und Timer zu unterscheiden.
- **Lokal je ein grüner Lauf** auf iOS und Android gegen SETUP §7, im PR vermerkt.

## Im Spike zu klären

Diese Annahmen sind plausibel, aber nicht belegt. Der Builder prüft sie zuerst und meldet sich, wenn
eine nicht hält:

- **Zuerst: Der Flush kommt überhaupt an.** Einmal von Hand prüfen, in einem Android-Release-Build und
  lokal auf iOS (wo das System die App kurz nach dem Wechsel in den Hintergrund anhält, siehe
  [useFlushPendingDeletes.ts](../../../features/shared/useFlushPendingDeletes.ts)). Kommt er nicht an,
  hält der Builder an und meldet sich: Eine Änderung an der Flush-Logik gehört nicht zu diesem Design,
  und ein Workflow, der von Anfang an rot ist, wird nicht ausgeliefert.
- Maestros `runScript` erreicht mit `http` die lokale Supabase und kann ohne `sleep` in einer Schleife
  abfragen; `Date.now()` steht zur Verfügung.
- Maestro wartet nach dem Bestätigen nicht so lange auf einen „ruhigen“ Bildschirm (Toast mit
  Countdown-Animation), dass das Fenster verstreicht. Notfalls hilft ein begrenztes
  `waitToSettleTimeoutMs`.
- Ein Release-APK mit Plugin erreicht `http://127.0.0.1:54321` samt Realtime über `adb reverse`.
- Gradle, Supabase und Emulator passen gemeinsam in den Speicher des Runners.

## Dem Builder überlassen

- Name der E2E-Variable, Ort und Form des Plugins (eigener Ordner oder Datei; ein neuer Ordner zieht
  [eltern-flow-ai-project-structure.md](../../eltern-flow-ai-project-structure.md) nach).
- Ob nur `usesCleartextTraffic` gesetzt wird oder eine Netzwerk-Konfiguration, die HTTP auf
  `127.0.0.1` beschränkt.
- Struktur des E2E-Skripts: eigenes Skript oder ein weiteres Kommando in `scripts/startcheck.sh`,
  solange der Startcheck sich nicht ändert und der Maestro-Pin einer bleibt.
- Namen der `testID`s, Dateinamen der Flows.
- Ob und welche Supabase-Dienste ausgeschlossen werden (`supabase start -x …`) und in welcher
  Reihenfolge Build und Supabase-Start laufen, damit der Speicher reicht.
- Wochentag und Uhrzeit des `schedule`, `concurrency`, Zeitlimits, genaue `paths-ignore`-Liste.
- Wie der Flow lokal auf iOS den Dialog bestätigt (dort gibt es kein `android:id/button1`).

## Doku am Ende des Branches

- Neuer ADR in [decision-log.md](../../decision-log.md): Workflow nach dem Merge statt Pflicht-Check,
  nur Android, eigener APK, Config-Plugin, Prüfung im Flow mit Frist ab `t0`, Ausfall der Umgebung
  rot statt Warnung.
- [development.md](../../development.md): Abschnitt zu `e2e.yml`, wie man einen roten Lauf liest, wie
  man den Flow lokal startet.
- [CLAUDE.md](../../../CLAUDE.md), Abschnitt CI/CD: `e2e.yml` als nicht verpflichtender Workflow nach
  dem Merge, kurz und mit Link.
- [eltern-flow-ai-project-structure.md](../../eltern-flow-ai-project-structure.md), falls ein neuer
  Ordner entsteht.
- [TODO.md](../../TODO.md): Eintrag „Hintergrund-Flushen ist nur per E2E prüfbar“ löschen.
- [roadmap.md](../../roadmap.md): Schritt 11 entfernen.
