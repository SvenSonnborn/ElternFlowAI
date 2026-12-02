# Werkzeug und Renovate — Design

Roadmap-Schritt 9. Branch `chore/werkzeug-renovate`.

## Ziel und Warum

Neun Einträge aus `docs/TODO.md`, die das Werkzeug betreffen, nicht die App. Jeder spätere Schritt
profitiert davon: Tests, die nicht an der Zone der Entwicklerin hängen, ein Linter, der tote Zweige
nach einer Typ-Verengung selbst findet, und Renovate-PRs, die keine Pakete ziehen, die erst eine
Stunde alt sind. Dazu kommt ein kleiner sichtbarer Fehler, das Haken-Flackern. Er hängt an derselben
Mechanik, die ADR-065 gerade gebaut hat, und ist jetzt eine Zeile pro Bereich.

Die Roadmap schätzte den Schritt auf S–M. Mit `noUncheckedIndexedAccess` (Svens Entscheidung, §5)
ist er M–L: Der Compiler meldet dann rund 190 Stellen, gut 160 davon in Tests.

## Ziele

1. **AssetRegistry-Workaround weg** (§1). Der `jest.doMock`-Block in `testing/jest.setup.ts` entfällt.
   Die installierte jest-expo-Version 58.0.15 enthält den Fix expo/expo#52048.
2. **Beide Test-Runner laufen fest in `Europe/Berlin`** (§2), egal welche Zone die Shell oder der
   CI-Runner hat.
3. **`features/calendar/hooks.ts` lädt unter `bun test`** (§3).
4. **Zwei schnelle eigene Schreibvorgänge lassen nichts flackern** (§4), weder bei Aufgaben noch beim
   Essensplan.
5. **Der Linter meldet überflüssige Null-Prüfungen, und Index-Zugriffe sind ehrlich typisiert** (§5).
6. **Die `SelectionPressable`-Regel erkennt jede Schreibweise der Rolle** (§6).
7. **Der Maestro-Pin des Startchecks hat einen Update-Pfad** (§7).
8. **Die Lockfile-Wartung zieht kein Paket, das jünger als drei Tage ist** (§8).
9. **Die Lockfile-Wartung zieht exakt gepinnte SDK-Pakete nach** (§9).

## Nicht-Ziele

- **Kein `strictTypeChecked` im Ganzen.** Es kommt genau eine Regel dazu,
  `@typescript-eslint/no-unnecessary-condition`. Dazu kommt genau ein Compiler-Flag,
  `noUncheckedIndexedAccess`. Weitere wie `exactOptionalPropertyTypes` gehören nicht dazu.
- **Die Tests werden nicht zonenunabhängig umgeschrieben.** Die Zone wird festgelegt (§2, Ansätze).
- **Am Produktionscode ändert sich für §2 und §3 nichts.** Der Cache-Umweg in
  `features/calendar/createMutation.ts` (`onMutate` liest den Event-Typ aus dem Cache statt aus
  `useEventTypes()`) bleibt. Nur sein Kommentar wird berichtigt, weil der Grund „`hooks.ts` lädt unter
  Bun nicht“ danach falsch ist. Der andere Grund bleibt richtig: `onMutate` braucht kein Abonnement.
- **An Renovate ändert sich nur, was §7–§9 brauchen.** Schedule, Gruppen, kein Automerge und die
  Ausnahme für Sicherheitsupdates bleiben, wie sie sind.
- Keine i18n-Keys, keine Handoff-Dateien, keine Migration.

## Anti-Ziele

- **Die Zone festzulegen versteckt einen echten Produktfehler.** Bevor §2 die Zone festlegt, wird
  jeder Test, der unter einer fremden Zone scheitert, als Testannahme oder Produktfehler eingeordnet.
  Ein Produktfehler wird nicht stillschweigend weggepinnt. Er kommt als Eintrag nach `docs/TODO.md`
  und wird in der Übergabe genannt.
- **Der Typ-Durchgang (§5) ändert das Laufzeitverhalten, ohne dass es jemand merkt.** Wo ein Umbau
  Verhalten ändert, weil eine Prüfung wegfällt oder ein `undefined`-Fall neu behandelt wird, steht das
  in der Commit-Nachricht, und ein Test deckt es ab. Eine Prüfung gegen Daten von außen (Netz,
  Storage, Route-Parameter, i18n) wird nicht gelöscht, nur weil der Typ sie für unnötig hält. Dann ist
  der Typ falsch, und der Typ wird korrigiert.
- **`bunfig.toml` (§8) bewegt bestehende Versionen.** Nach der Änderung bleibt `bun.lock` byte-gleich,
  und `bun install --frozen-lockfile` läuft durch.
- **Der Sync-Workflow mit `contents: write` läuft auf mehr PRs als nötig** (§9). Die Bedingung bleibt
  so eng wie heute: Autor `renovate[bot]`, Branch aus diesem Repo, ein bestimmtes Label.

## Ansätze

| Punkt             | Erwogen                                                                                      | Gewählt                                                                                                                                                                                    |
| ----------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Zone (§2)         | Tests zonenunabhängig machen · UTC festlegen · `Europe/Berlin` festlegen                     | **Berlin** (meine Wahl): hat Sommerzeit und Versatz, die Zielgruppe lebt dort. UTC versteckte genau die Verwechslung lokal/UTC. Zonenunabhängigkeit kostet viel und schützt vor wenig.     |
| `hooks.ts` (§3)   | Stubs im Bun-Preload · `useTheme`-Import aus `hooks.ts` herauslösen · Umweg behalten         | **Preload-Stubs** (meine Wahl): Produktionscode bleibt unberührt, und der Preload stubt schon heute Drittmodule auf dieselbe Weise.                                                        |
| Flackern (§4)     | Nur Aufgaben (wie im TODO) · Aufgaben und Essen                                              | **Beide** (meine Wahl): dieselbe Mechanik, dieselbe Zeile, und ADR-065 hat beiden Bereichen den `mutationKey` gegeben.                                                                     |
| Null-Prüfung (§5) | Regel allein mit Ausnahmen für Index-Zugriffe · Regel nur für Produktionscode · Regel + Flag | **Regel + `noUncheckedIndexedAccess`** (Svens Entscheidung, „A“). Ohne das Flag rät die Regel bei `arr[i]` dazu, eine nötige Prüfung zu löschen.                                           |
| Maestro (§7)      | Von Hand pflegen · über `mise` installieren · Regex-Custom-Manager                           | **Regex-Manager** (meine Wahl): Das Skript bleibt, wie ADR-057 es gebaut hat, und Renovate hebt Version und Prüfsumme in einem PR.                                                         |
| Mindestalter (§8) | Nur Renovate-seitig · `bunfig.toml`                                                          | **`bunfig.toml`** (meine Wahl): Renovates `minimumReleaseAge` greift bei der Lockfile-Wartung nicht, und Bun-Flags lassen sich der gehosteten App nicht mitgeben. `bunfig.toml` liest sie. |
| Exakte Pins (§9)  | `expo-doctor` als Gate · Status quo, von Hand · Sync-Workflow auch auf der Lockfile-Wartung  | **Sync auf der Lockfile-Wartung** (Svens Entscheidung, „A“). Er pusht nur bei Abweichung, also bleibt die Freigabe der CI-Läufe (ADR-047) die Ausnahme.                                    |

## Entwurf

### §1 AssetRegistry

Den `jest.doMock(...)`-Block in `testing/jest.setup.ts` samt Kommentar löschen, ebenso den Import
`dirname` aus `node:path`, der dadurch verwaist. Nachweis: `bun run test:rn` grün.

### §2 Zone

- `bun test`: Der Preload (`bun.test.preload.ts`) setzt `process.env.TZ = "Europe/Berlin"` vor allem
  anderen. Nachgeprüft: Bun läuft heute ohne gesetztes `TZ` in UTC, übernimmt ein im Prozess gesetztes
  `TZ` aber sofort, auch wenn die Shell eine andere Zone vorgibt. Unter Berlin ist die Bun-Suite heute
  schon grün. Das gilt auch für `test:db`, das ebenfalls über `bun test` läuft.
- `jest` (`bun run test:rn`): Lokal läuft jest heute in der Rechnerzone, in CI in UTC. Wie die Zone
  festgelegt wird, entscheidet der Bauende. **Falle:** `process.env` ist in der Test-Sandbox von Jest
  eine Kopie, ein Setzen dort wirkt womöglich nicht auf `Date`. Der bekannte Weg ist ein
  `globalSetup`, das `TZ` im Elternprozess setzt, bevor die Worker starten.
- Je Runner ein Wächtertest: Er prüft den Versatz an einem Winter- und einem Sommerdatum (−60/−120
  Minuten). Ohne ihn fiele ein stilles Zurückfallen auf UTC nicht auf.
- **Vor dem Festlegen** (Anti-Ziel): Die im TODO-Eintrag genannten Tests unter `TZ=Pacific/Auckland`
  und `TZ=Asia/Bangkok` ausführen und jeden Fehlschlag einordnen. Der Eintrag selbst stuft sie als
  Testannahmen ein. Das wird bestätigt, nicht übernommen.
- Abnahme: Beide Suiten sind grün unter `TZ=UTC`, `TZ=Pacific/Auckland`, `TZ=Asia/Bangkok` und
  `TZ=America/Los_Angeles` in der Shell.

### §3 `hooks.ts` unter Bun

`hooks.ts` importiert `useTheme` aus `design-system/ThemeProvider.tsx`. Diese Datei zieht
`nativewind` (`vars`), `expo-status-bar` und `View` aus `react-native` herein. Unter Bun scheitert
das beim Laden: Das react-native-Mock im Preload kennt `View` nicht, und das echte NativeWind-Runtime
bzw. `react-native-css-interop` erwartet `Appearance`. Der Preload bekommt die fehlenden Stubs. Ob
`nativewind` und `expo-status-bar` als Ganzes gestubt werden oder das react-native-Mock um `View` und
`Appearance` wächst, entscheidet der Bauende. Vorrang hat die Variante, nach der jeder Stub begründet
werden kann wie die bestehenden. Nachweis: eine `bun:test`-Suite, die `@/features/calendar/hooks`
importiert und grün ist. Dazu wird der Kommentar in `createMutation.ts` berichtigt (Nicht-Ziele).

### §4 Flackern

Heute lädt jeder Schreib-Hook in `features/tasks/mutations.ts` (`invalidateTasks`) und in
`features/meals/useMealMutations.ts` (`invalidatePlans`) im `onSettled` die ganze Wurzel neu. Laufen
zwei eigene Mutationen, überschreibt das Nachladen der ersten den optimistischen Stand der zweiten.

Neu: Das Nachladen entfällt, solange eine **weitere** Mutation mit derselben Wurzel (`taskKeys.familyRoot`
bzw. `mealKeys.plansRoot`) läuft. Die zuletzt fertige lädt dann für alle. Die Bedingung gehört in die
beiden Helfer, nicht in jeden Hook. Das trägt nur, solange **jeder** Hook mit dieser Wurzel im
`onSettled` nachlädt. Nachgeprüft: Das gilt heute für alle vier Aufgaben- und alle drei Essens-Hooks,
und andere Mutationen tragen diese Wurzeln nicht. Der Docstring der beiden Helfer hält die Bedingung
für künftige Hooks fest.

**Nachgeprüft** (`@tanstack/query-core` 5.108.4, `mutation.js`): Das `onSettled` aus den
`useMutation`-Optionen läuft, **bevor** die Mutation auf `success`/`error` wechselt. Die eigene
Mutation zählt in `qc.isMutating({ mutationKey })` also noch mit. „Keine weitere“ heißt deshalb `> 1`,
nicht `> 0`.

Folgen, die so gewollt sind:

- Überspringt die erste Mutation das Nachladen, endet ihr `isPending` ohne Refetch. Ihr Stand ist
  optimistisch sichtbar, und das Nachladen der letzten bringt ihn vom Server.
- Scheitert die zweite und rollt zurück, enthält ihr Snapshot den optimistischen Stand der ersten. Ihr
  eigenes `onSettled` lädt danach ohnehin den Serverstand.
- Das Zurückstellen von Live-Updates aus ADR-065 bleibt unberührt.

Abnahme je Bereich: ein jest-Test (`*.jest.ts` neben dem Code), zuerst rot. Zwei Mutationen derselben
Wurzel laufen, die erste wird fertig, während die zweite läuft. Danach ist kein Refetch passiert, und
der Cache zeigt beide optimistischen Stände. Nach der zweiten folgt genau ein Refetch.

### §5 Null-Prüfungen und Index-Zugriffe

Zwei Commit-Blöcke in dieser Reihenfolge:

1. **`noUncheckedIndexedAccess: true`** in `tsconfig.json`. Der Compiler meldet dann rund 190 Stellen
   in 34 Dateien: gut 160 in Tests, rund 30 im Produktionscode. In Tests ist `!` oder ein kleiner
   werfender Helfer in Ordnung; der Bauende wählt eins und bleibt dabei. Im Produktionscode wird jede
   Stelle einzeln behandelt: echte Prüfung, wenn der Fall eintreten kann, sonst `!` mit einem
   Kommentar, der die Invariante nennt.
2. **`@typescript-eslint/no-unnecessary-condition`** als `error` in `eslint.config.js`. Vor dem Flag
   meldete die Regel 44 Stellen. Ein Teil davon betraf Index-Zugriffe und entfällt mit Schritt 1.
   Bei den übrigen gilt das Anti-Ziel: Tote Prüfungen werden gelöscht, Prüfungen gegen Daten von
   außen behalten ihren Platz, dort wird der Typ korrigiert. Fehlalarme bei Variablen, die in einem
   Callback geändert werden, werden umgebaut, wo das billig geht. Sonst bekommen sie ein
   `eslint-disable-next-line` mit Begründung.

Die Optionen der Regel wählt der Bauende. Neuer Code aus §2–§4 liegt vor diesen Blöcken und wird so
mitgeprüft. Abnahme: `bun run typecheck`, `bun lint`, `bun test` und `bun run test:rn` grün.

### §6 `SelectionPressable`-Regel

Den Selektor in `eslint.config.js` (Regel für `Pressable` mit Rolle `radio|checkbox|switch`) auf die
Nachfahren-Form umstellen, wie sie die Radiogruppen-Regel schon nutzt: Attributname
`/^(accessibilityRole|role)$/`, das `Literal` irgendwo darunter. Damit fallen auch `{"radio"}` und
Bedingungen wie `{x ? "switch" : "button"}` auf. Die Regel trifft heute keinen bestehenden Code.
`SettingsScreen` setzt die Rolle bereits an einem `SelectionPressable`. Nachweis über eine
Wegwerf-Datei mit den drei Schreibweisen, die drei Fehler zeigt und danach gelöscht wird.

### §7 Maestro

Ein `customManagers`-Eintrag (`customType: "regex"`, der erste in `.github/renovate.json5`) liest
Version und SHA-256 aus `scripts/startcheck.sh`, Datasource `github-release-attachments`, Abhängigkeit
`mobile-dev-inc/maestro`. Nachgeprüft: Jedes Release hängt `maestro.zip` und `checksums_sha256.txt`
an, und die Datei von `cli-2.12.1` enthält genau den Pin aus dem Skript. Renovate findet die neue
Prüfsumme deshalb dort. Das aktuelle Release ist `cli-2.13.0`.

**Falle:** Die Release-Tags tragen das Präfix `cli-`, das Skript speichert die Version ohne. Die
Datasource sucht die Prüfsumme über den Tag. Ob das Skript künftig den ganzen Tag speichert oder
Renovate das Präfix über Versioning und Extraktion abbildet, entscheidet der Bauende. Maßstab ist,
dass Version und Prüfsumme gemeinsam steigen.

Das Update kommt als eigener PR, ohne Gruppe. Abnahme: `renovate-config-validator` grün. Dazu ein
lokaler Trockenlauf (`--platform=local`, Token aus `gh auth token`), der `mobile-dev-inc/maestro` mit
2.12.1 → 2.13.0 und neuer Prüfsumme zeigt, in einem eigenen Branch. Den echten Beleg liefert der
erste Renovate-PR, denn `native-build.yml` führt dort den Startcheck mit dem neuen Maestro aus.

### §8 Mindestalter

`bunfig.toml` bekommt `[install] minimumReleaseAge = 259200` (Bun rechnet in Sekunden, nachgeprüft an
`bun install --help` der Version 1.4.5), also 3 Tage, so lang wie Renovates Vorgabe aus
`config:best-practices`. Bun liest die Datei bei jedem Install, auch bei Renovates Lockfile-Wartung.
Das Alter wirkt nur, wenn Bun neu auflöst. Gesperrte Versionen in `bun.lock` bleiben, wie sie sind
(Anti-Ziel, wird nachgeprüft).

Der Sync-Workflow umgeht die Grenze dort, wo er Versionen installiert, die Expo vorgibt: in
`expo install --fix` (per `-- --minimum-release-age 0`) und beim Angleichen von
`@react-native/jest-preset`. Expo hat diese Versionen für das SDK bereits geprüft. Nachgeprüft ist
bisher, dass `@expo/cli` alles nach `--` an den Paketmanager weiterreicht. Ob die beiden `bun install`
im Workflow die Umgehung auch brauchen, zeigt die Simulation.

**Simulation statt Warten auf SDK 59** (Abnahme): In einer Wegwerf-Kopie des Repos ein
Mindestalter setzen, das die neuesten SDK-58-Patches sperrt, und einen exakten Pin
(z. B. `react-native`) auf ein älteres Patch zurückdrehen. Dann die Schritte des Workflows ausführen.
Mit Umgehung wird der Pin wiederhergestellt, ohne Umgehung scheitert der Schritt oder greift daneben.

Folge, von Sven hingenommen: Renovate legt Sicherheitsupdates sofort an, Bun lehnt ein Release unter
drei Tagen aber ab. Ein CVE-Fix wartet so bis zu drei Tage, oder sein PR scheitert am Lockfile, bis
das Release alt genug ist. Seltener, aber möglich: Ein Einzel-Update braucht eine transitive Version,
die jünger als drei Tage ist. Dann zeigt der PR einen Artefakt-Fehler, bis sie alt genug ist.

### §9 Exakte Pins bei der Lockfile-Wartung

`expo-sdk-sync.yml` läuft zusätzlich auf Renovates Lockfile-Wartungs-PR. Erkannt wird der PR an einem
eigenen Label, das `.github/renovate.json5` der Lockfile-Wartung gibt. Das ist meine Wahl, gleich wie
beim bestehenden `expo-sdk`-Label. Die `if`-Bedingung akzeptiert eins der beiden Labels, die anderen
Bedingungen bleiben. Commit-Nachricht, Job-Name und PR-Kommentar verlieren das „nach SDK-Bump“.

Der Workflow ist idempotent und pusht nur bei Abweichung. Ohne Abweichung braucht die wöchentliche
Wartung also keine Freigabe. Mit Abweichung gelten ADR-047 und der bestehende Kommentar. Danach
bearbeitet Renovate den Branch nicht weiter, weil ein fremder Commit darauf liegt. Das ist hinnehmbar,
weil jeder PR ohnehin von Hand gemergt wird.

Abnahme: `actionlint` über die geänderte Datei, wenn verfügbar, sonst sorgfältiges Lesen. Dazu
`renovate-config-validator` grün. Den echten Beleg liefert der nächste Montag.

## Einschränkungen

- Regeln aus `CLAUDE.md`: Befehle über `mise exec --`, nie `npx jest`, kein `--no-verify`, kein
  `Co-Authored-By`-Trailer, Required Checks ohne `paths`-Filter.
- Jeder TODO-Eintrag wird im Commit gelöscht, der ihn erledigt. Die Einträge stehen in den Abschnitten
  Renovate, Weitere, Calendar, Calendar Optimistic UI und Aufgaben.
- Doku einmal am Branch-Ende: ADR-066 (Zone, Mindestalter samt Umgehung, Sync auf der
  Lockfile-Wartung, die beiden Strenge-Schalter), Schritt 9 in `docs/roadmap.md` als erledigt,
  `docs/development.md` (Test-Runner-Zone, Renovate-Abschnitt, Sync-Workflow). Ob eine Zeile nach
  `CLAUDE.md` gehört, entscheidet der Bauende nach der Regel „gilt in jeder Sitzung“.
- Vor dem PR ein lokaler CodeRabbit-Durchgang.

## Dem Bauenden überlassen

- Die Reihenfolge der Blöcke, mit einer Vorgabe: §2–§4 vor §5.
- Die genaue Form der Stubs (§3), die Optionen der Lint-Regel (§5), der Helfer für Index-Zugriffe in
  Tests (§5) und der Name des Labels (§9).
- Wie jest die Zone bekommt (§2), solange der Wächtertest sie unter fremder Shell-Zone belegt.
- Wie das `cli-`-Präfix abgebildet wird (§7).
