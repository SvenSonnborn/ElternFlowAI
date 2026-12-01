# Live-Sync für Essensplan und Aufgaben — Design

Roadmap-Schritt 8. Branch `feat/live-sync-essen-aufgaben`.

## Ziel und Warum

Zwei Eltern planen dieselbe Woche und arbeiten dieselbe Aufgabenliste ab. Heute sieht das eine Gerät
erst nach dem nächsten Laden, was das andere geändert hat. Im Kalender ist das seit
[ADR-030](../../decision-log.md) anders. Nach diesem Branch erscheinen auch Änderungen an Essensplan
und Aufgaben auf dem zweiten Gerät ohne Neuladen. Das deckt den TODO-Eintrag „Kein Live-Sync des
Essensplans“ ab und die Lücke, die ADR-031 unter Consequences für die Aufgaben festhält („Aufgaben
haben keine Realtime-Schicht“). Die Aufgaben hat Sven dazugenommen. Sie brauchen dieselbe Infrastruktur,
und das Abhaken zu zweit ist der häufigste gleichzeitige Schreibvorgang der App.

## Ziele

1. **Fremde Änderungen an `meal_plan_entries` und `tasks` erscheinen live.** Das gilt für Essen-Tab,
   Aufgaben-Tab, Dashboard (Mahlzeit-Karte, Aufgaben) und jeden anderen Leser der beiden Queries.
2. **Ein Live-Update überschreibt nie die sofortige Anzeige eines eigenen Schreibvorgangs, der noch
   läuft** (§3). Wenn du eine Aufgabe abhakst, während dein Partner eine andere abhakt, verschwindet
   dein Haken nicht für einen Augenblick.
3. **Ein Formular, dessen Aufgabe fremd gelöscht wurde, scheitert beim Speichern hörbar, nicht
   stumm** (§4). Live-Sync macht diesen Fall erst alltäglich.

## Nicht-Ziele

- **Kein Offline-Hinweis auf Essen und Aufgaben.** `docs/COPY.md` (Designer) nennt für `sync.*` nur
  Kalender und Dashboard. Die Frage kommt als 🎨-Eintrag nach `docs/TODO.md`, Abschnitt Realtime.
- **Keine Overlays statt Cache-Patches.** Die optimistische Anzeige von Essen und Aufgaben bleibt, wie
  Block 6 und ADR-036/059 sie gebaut haben.
- **Eigene schnelle Schreibvorgänge hintereinander** (zwei Aufgaben rasch abhaken, ganz ohne zweites
  Gerät) können schon heute kurz flackern: Das `onSettled`-Nachladen der ersten Mutation landet,
  während die zweite noch läuft. Das ist dieselbe Mechanik wie §3, aber ein bestehendes Verhalten
  ohne Bezug zum Live-Sync. Es kommt als Eintrag nach `docs/TODO.md`, Abschnitt Aufgaben. §3 legt die
  `mutationKey`s an, mit denen es später eine Zeile je Hook ist.
- **Keine weiteren Tabellen.** `reminders`, `children`, `recipes` und `task_types` bekommen keinen
  Trigger.
- **Keine Echo-Unterdrückung.** Der eigene Schreibvorgang kommt als Broadcast zurück und löst ein
  zusätzliches Nachladen aus, wie im Kalender (ADR-030 Decision 6).
- Keine neuen i18n-Keys, keine Änderung an Handoff-Dateien.

## Anti-Ziele

- **Ein Live-Update zeigt einen Zwischenstand, den es nie gab.** Ein eigener Haken verschwindet und
  kommt wieder, oder ein rückgängig machbares Löschen taucht kurz wieder auf.
- **Eine fremde Änderung geht verloren**, weil ein Live-Update verworfen statt zurückgestellt wurde
  (§3, Warum zurückstellen).
- **Die Sync-Schicht lernt Features kennen.** Sie bleibt generisch, die Zuordnung Tabelle → Schlüssel
  bleibt in den Mappern (ADR-030 Decision 14).

## Ansätze

Die Infrastruktur steht. Offen war nur, wie eingehende Invalidierungen mit der optimistischen Anzeige
von Essen und Aufgaben zusammenspielen. Die beiden Features patchen den Query-Cache (`onMutate`:
`cancelQueries` + `setQueryData`). Der Kalender legt stattdessen ein Overlay hinter die Query
(ADR-027). ADR-030 Decision 6 („kein Sonderfall“) trägt nur für Overlays: Ein Refetch während einer
laufenden eigenen Mutation überschreibt einen Patch mit dem Serverstand ohne die eigene Änderung.

| Ansatz                                                                                                                                                  | Kosten                                                                  | Ergebnis                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------- |
| **A · Zurückhalten, solange ein eigener Schreibvorgang läuft** (gewählt): Die Sync-Schicht fragt vor dem Invalidieren, ob eine passende Mutation läuft. | `mutationKey` an den Schreib-Hooks, eine Prüfung in `useFamilyRealtime` | kein Flackern; die fremde Änderung kommt einen Augenblick später     |
| B · Hinnehmen wie im Kalender                                                                                                                           | nichts                                                                  | sichtbares Flackern beim gleichzeitigen Abhaken, dem häufigsten Fall |
| C · Essen und Aufgaben auf Overlays umbauen                                                                                                             | Umbau beider Schreibpfade gegen eine Entscheidung aus Block 6           | robust, aber zu groß für diesen Branch                               |

Sven hat **A** gewählt.

## Entwurf

### §1 Datenbank: eine Migration

Eine neue, idempotente Migration erweitert `public.broadcast_family_change()` per
`create or replace` und legt zwei Trigger an, nach dem Muster von
`20260902065203_realtime_family_broadcast.sql`:

- **Zweige nach Tabelle, dann nach `TG_OP`** (ADR-030 Decision 4). `events`, `meal_plan_entries` und
  `tasks` tragen `family_id` und `id` selbst und teilen sich einen Zweig
  (`TG_TABLE_NAME in (...)`). `event_exceptions` bekommt seinen Lookup **ausdrücklich** über
  `elsif TG_TABLE_NAME = 'event_exceptions'`. Das heutige `else` würde sonst jede neue Tabelle als
  Exception behandeln und auf `NEW.event_id` zugreifen. Eine unbekannte Tabelle läuft über
  `fid is null` ohne Broadcast aus.
- **Trigger** `broadcast_meal_plan_entries_changes` und `broadcast_tasks_changes`:
  `after insert or update or delete`, `for each row`, mit `drop trigger if exists` davor.
- **Attribute und Rechte bleiben**: `security definer`, `set search_path = ''`, kein `execute` für
  `anon`/`authenticated`. Die bestehenden Prüfungen in `supabase/tests/database/security.test.sql`
  (§1 und §2) müssen unverändert grün bleiben.
- Der Kommentar der Funktion verliert den Satz, dass Aufgaben und Essen später angeschlossen werden.
- **Reihenfolge:** Die Datei bekommt jetzt einen echten Zeitstempel. Lokal und in CI läuft sie unter
  diesem Namen. **Live** wird sie nach Svens ausdrücklicher Freigabe eingespielt, auf dem Weg aus
  [supabase/SETUP.md](../../../supabase/SETUP.md). Danach wird sie auf die Version umbenannt, die das
  Einspielen vergibt (SETUP.md §3), und zwar noch vor dem Merge.

Der Payload trägt die volle Zeile (`record`/`old_record`). Die Lese-Policy auf `realtime.messages`
(`family:<current_family_id()>`) bleibt die einzige Grenze, wie für Termine.

### §2 Zuordnung: zwei Mapper, zwei Reconnect-Wurzeln

- `features/meals/realtimeKeys.ts`: `mealPlanInvalidationKeys(change)` liefert für
  `meal_plan_entries` `[mealKeys.plansRoot]` und sonst `[]`. Es invalidiert die Wurzel statt der einen
  Woche. Aktive Wochen laden neu, inaktive werden nur als veraltet markiert, und der Mapper muss kein
  Datum in eine Wochen-Kennung umrechnen.
- `features/tasks/realtimeKeys.ts`: `taskInvalidationKeys(change)` liefert für `tasks`
  `[taskKeys.familyRoot]` und sonst `[]`, nicht `taskKeys.all`. Der Grund ist derselbe wie in ADR-030
  Decision 7: `types` ist eine Nachschlagetabelle mit fünf Minuten `staleTime`.
- Beide stehen in `MAPPERS` in `features/realtime/dispatch.ts`. `reconnectInvalidationKeys()` nimmt
  `mealKeys.plansRoot` und `taskKeys.familyRoot` dazu.
- `features/realtime/dispatch.test.ts` muss unter `bun test` ladbar bleiben (ADR-030 Decision 14).
  Zieht ein Feature-Barrel NativeWind herein, importiert `dispatch` den Mapper über seinen Modulpfad.
  Der Mapper importiert aus der Sync-Schicht nur Typen, wie `features/calendar/realtimeKeys.ts`.

### §3 Zurückhalten, solange ein eigener Schreibvorgang läuft

**Die Regel:** Eine Mutation, die eine Familien-Query optimistisch per Cache-Patch ändert, trägt die
Wurzel, die sie patcht, als `mutationKey`. Bevor die Sync-Schicht einen Schlüssel invalidiert, fragt
sie `qc.isMutating({ mutationKey: <Invalidierungsschlüssel> })`. Läuft eine passende Mutation, stellt
sie den Schlüssel zurück, bis keine mehr läuft, und invalidiert ihn dann einmal.

- **Mutation Keys:** Alle Schreib-Hooks in `features/meals/useMealMutations.ts` tragen
  `mealKeys.plansRoot`, alle in `features/tasks/mutations.ts` tragen `taskKeys.familyRoot`, auch die
  nicht patchenden (`useCreateTask`). Eine Regel ohne Ausnahme ist leichter zu halten als „nur die
  patchenden“. Ein zurückgestelltes Nachladen während eines Anlegens kostet nichts.
- **Generisch:** TanStack vergleicht `mutationKey` per Präfix. Die Sync-Schicht fragt mit genau dem
  Schlüssel, den der Mapper liefert, und braucht kein Wissen über Features. Kalender-Mutationen haben
  keinen `mutationKey` und werden deshalb nie zurückgehalten. Am Kalender ändert sich nichts.
- **Für beide Wege:** Das gilt für das Sammelfenster (`flush`) und für das Nachladen nach dem
  Wiederverbinden (`reconnectInvalidationKeys`).
- **Warum zurückstellen statt verwerfen:** Das `onSettled`-Nachladen der eigenen Mutation reicht
  nicht immer. Sein `select` kann vor dem Commit der fremden Änderung gelaufen sein, deren Broadcast
  dann während dieses Nachladens ankommt. Verworfen wäre die fremde Änderung bis zum nächsten Laden
  unsichtbar. Zurückgestellt kostet es höchstens ein zusätzliches Nachladen.
- **Wie lange (meine Wahl): so lange die Mutation läuft, ohne Obergrenze.** Das schließt die Zeit
  ein, in der ihr `onSettled`-Nachladen noch läuft (die Hooks geben dessen Promise zurück), und eine
  pausierte Mutation. Auf Web pausiert TanStack Schreibvorgänge, solange der Browser offline ist.
  Auf Native nicht, weil `onlineManager` nicht an NetInfo hängt. Nach dem Wiederverbinden ist das
  Zurückstellen genau richtig: Erst muss der gepufferte Schreibvorgang beim Server sein, sonst
  überschreibt das Nachladen seine Anzeige. Offline kommen ohnehin keine Broadcasts an. Eine
  Obergrenze brächte genau das Flackern zurück, das §3 verhindert. Die fremde Änderung kommt später,
  aber sie geht nicht verloren.
- **Das Rückgängig-Fenster beim Löschen ist kein Fall für §3.** In diesem Fenster läuft keine
  Mutation, `pendingDeletes` blendet die Zeile per Filter über den Cache aus. Ein Nachladen ändert
  daran nichts. Erst danach läuft `useDeleteTask`/`useRemoveMeal`, und die tragen den `mutationKey`.
- **Mechanik (meine Wahl):** Zurückgestellte Schlüssel liegen in einer eigenen Ref neben `buffer`.
  Bleibt nach einem `flush` etwas zurückgestellt, stellt er sein Fenster neu (`COALESCE_WINDOW_MS`)
  und prüft dann wieder. Das ist ein kurzes Nachfragen, nur solange ein eigener Schreibvorgang läuft.
  Der Cleanup des Effekts leert auch diese Ref. Ein Abo auf den `MutationCache` wäre die Alternative.
  Wählt der Builder es, weil es schlanker wird, ist das in Ordnung. Das Verhalten nach außen bleibt
  dasselbe.
- **Prüfbar:** Die Aufteilung „jetzt invalidieren / zurückstellen“ ist eine reine Funktion in
  `features/realtime/` (z. B. `coalesce.ts`) mit `isMutating` als Parameter, unter `bun test`. Der Hook
  verdrahtet sie nur.

### §4 Offenes Aufgaben-Formular, Aufgabe fremd gelöscht

`TaskEditScreen` hydriert einmal und friert `baseTask`/`baseVersion` ein. `onSave` und das Löschen
prüfen aber die **lebende** Zeile (`if (… !task …) return`). Löscht jemand anderes die Aufgabe,
während das Formular offen ist, entfernt das Live-Update sie aus dem Cache. „Speichern“ tut dann
nichts, ohne Meldung. Die Wächter prüfen künftig den eingefrorenen Stand (`baseTask`). Das Speichern
geht zum Server, und der vorhandene Fehlerweg zeigt die Meldung.

**`updateTask` wirft dann `TaskGoneError` (meine Wahl).** Heute wirft es einen schlichten `Error`, und
`mapTaskError` zeigt „Etwas ist schiefgelaufen“. Der Kommentar dort wägt nur `staleReference` gegen
`generic` ab. `TaskGoneError` gab es damals noch nicht. Inzwischen werfen Abhaken und Löschen ihn,
und `mapTaskError` legt ihn auf `hw.notFound` („Aufgabe nicht gefunden“). Der Satz stimmt hier
wörtlich. Der Kommentar und `features/tasks/mutations.test.ts` ziehen mit. Neue Copy ist nicht
nötig. Den Hinweis bei `!task && !hydrated` berührt das nicht.

Der Termin-Editor hat das schon (`initial` statt `occurrence`, `canSave` verlangt `hydrated`). Das
Essen braucht es nicht: `replaceMeal` fängt „Eintrag weg“ über `planIfGone` beim Schreiben ab.

### §5 Kein Offline-Hinweis auf Essen und Aufgaben

`<SyncNotice />` bleibt auf Kalender und Dashboard. Ein 🎨-Eintrag in `docs/TODO.md` (Realtime) fragt
den Designer, ob Essen und Aufgaben ihn bekommen. `docs/COPY.md` nennt bisher nur die beiden Screens.
ADR-030 Decision 15 hatte die Keys schon familienweit benannt.

## Nachweis

- **pgTAP:** Auf beiden Tabellen erzeugen INSERT, UPDATE und DELETE je eine Nachricht auf
  `family:<eigene Familie>`, mit passendem `event` und `payload.table`. `events` und
  `event_exceptions` senden weiter (dieser Beleg steht schon in `security.test.sql` §1 und bekommt
  einen Exception-Fall dazu, weil sich dessen Zweig ändert). Rechte und Attribute der Funktion bleiben
  unverändert. Ob die neuen Fälle in eine eigene Datei oder zu dem bestehenden Beleg gehören,
  entscheidet der Builder. Die Probe auf die Tagespartition von `realtime.messages` gilt auch für sie.
- **`bun test`:** Mapper-Tests je Feature. `dispatch.test.ts` bekommt einen gemischten Stapel aus
  allen vier Tabellen und die neuen Reconnect-Wurzeln. Die reine Funktion aus §3 deckt ab:
  zurückgestellt, freigegeben, gemischt.
- **`bun run test:rn`:** `useFamilyRealtime.jest.tsx` prüft drei Fälle. Erstens: Eine Essen-Änderung
  während einer laufenden Essen-Mutation invalidiert erst nach deren Ende, genau einmal. Zweitens:
  Eine Kalender-Änderung während derselben Mutation invalidiert sofort. Drittens: Ein Wiederverbinden
  während einer Aufgaben-Mutation stellt nur `taskKeys.familyRoot` zurück. `TaskEditScreen.jest.tsx`
  prüft: hydriertes Formular, Aufgabe verschwindet aus dem Cache, „Speichern“ ruft den Schreibpfad
  auf und zeigt `hw.notFound`.
- **Zwei-Client-Durchgang** gegen `Web (lokal)` mit `a@test.local` und `b@test.local`
  (Testfamilie), per Playwright:
  1. A plant, ersetzt und entfernt eine Mahlzeit. B sieht jede Änderung im Essen-Tab und auf der
     Dashboard-Karte ohne Neuladen.
  2. A legt eine Aufgabe an, bearbeitet sie, hakt sie ab und löscht sie. B sieht jede Änderung.
  3. B hat das Formular einer Aufgabe offen, A löscht sie, B tippt „Speichern“. Erwartet ist
     „Aufgabe nicht gefunden“, kein stummes Nichts.
  4. A hakt eine Aufgabe ab, während As Schreibantwort künstlich verzögert ist (abgefangene Antwort).
     B hakt in dieser Zeit eine andere ab. As Haken bleibt durchgehend sichtbar, Bs Haken erscheint
     bei A nach dem Ende.
  5. Kalender-Gegenprobe: A ändert einen Termin, B sieht ihn wie bisher.
- Vor dem PR: `CI lokal`, `bun run test:db`, lokales CodeRabbit-Review.

## Doku am Branch-Ende

- **ADR-065** ergänzt ADR-030. Decision 6 gilt für Overlays weiter, für Cache-Patches gilt §3. Er
  hält fest: §1-Zweigordnung, Wurzel statt Woche, Zurückstellen statt Verwerfen, die
  `mutationKey`-Regel, §4.
- **CLAUDE.md**, „Datenschicht — Fallen“, eine Zeile: Eine Mutation, die eine Familien-Query per
  Cache-Patch ändert, trägt deren Wurzel als `mutationKey`. Sonst überschreibt ein Live-Update ihre
  sofortige Anzeige.
- `docs/architecture.md`, Abschnitt Realtime: vier Tabellen, die Rückstell-Regel.
- `docs/roadmap.md`: Schritt 8 erledigt.
- `docs/TODO.md`: „Kein Live-Sync des Essensplans“ löschen. Neu: 🎨 Offline-Hinweis (§5), schnelle
  eigene Schreibvorgänge (Nicht-Ziele).

## Was dem Builder bleibt

- Funktionsnamen, Dateischnitt der reinen Funktion aus §3, Ablage der pgTAP-Fälle.
- Ob der Mapper aus dem Feature-Barrel oder über den Modulpfad kommt (§2, Ladbarkeit unter `bun test`).
- Timer-Neustellen oder `MutationCache`-Abo für das Zurückstellen (§3).
- Wie die Verzögerung im Durchgang 4 entsteht (Playwright-Route, die die PATCH-Antwort hält).
