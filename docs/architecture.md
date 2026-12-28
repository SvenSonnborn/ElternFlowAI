# Architecture

## High level

Eltern Flow AI is an Expo + React Native app written in TypeScript. The UI is rendered with NativeWind (Tailwind for RN) consuming theme tokens that flip between two themes (`light`, `dark`). Navigation uses Expo Router with file-based routes — the actual screen implementations live in `app-sections/` and the route files in `app/` are thin re-exports so the URL surface stays small and uniform; only the `_layout.tsx` files (navigation and provider composition) and `+not-found.tsx` (its own fallback screen) are components of their own.

```
┌────────────────────────────────┐
│ Expo Router (app/)             │  thin route files
├────────────────────────────────┤
│ Screens (app-sections/)        │  real screen components
├────────────────────────────────┤
│ Design system (design-system/) │  tokens, themes, primitives
├────────────────────────────────┤
│ Features (features/)           │  business logic + integrations
├────────────────────────────────┤
│ State                          │  Zustand (UI) + TanStack Query (server)
└────────────────────────────────┘
```

## Providers (mounted in `app/_layout.tsx`)

In order, outermost to innermost:

1. `GestureHandlerRootView`
2. `SafeAreaProvider`
3. `QueryClientProvider` (TanStack Query)
4. `ThemeProvider` (reads `themeStore`, exposes tokens + injects CSS vars)
5. `Stack` (Expo Router)

Innerhalb von `ThemedStack` — also zwischen `Stack` und den Providern darüber —
laufen zusätzlich vier Hooks ohne eigenes Provider-Element: `useClearOnAccountChange()` (leert
beim Wechsel des Kontos Query-Cache und Stores, ADR-089), `useInitSession()`,
`useFlushPendingDeletes()` und `useFamilyRealtime()`. Der Realtime-Hook steht
dabei bewusst **vor** `<AuthGate>` (ADR-030): Der Gate rendert beim Kaltstart und
ohne Sitzung Splash bzw. `<Redirect>` statt seiner Kinder. Mit Sitzung hängt er den
Root-Navigator nicht mehr aus — ein anstehender Redirect steht neben dem `Stack`,
Warten liegt als Deckfläche darüber; ein ersetzter Root-Navigator löste beim
Login-Übergang eine Render-Schleife aus (ADR-040, Regel in `features/auth/gateLayout.ts`).

Neben dem `Stack`, innerhalb von `ToastProvider`, hängen drei Wirte für Dialoge, die nicht
im Screen leben können: `<ConflictDialogHost />` (der Konflikt kommt erst an, wenn das
Bearbeiten-Sheet schon zu ist, ADR-031), `<InviteLinkHost />` (was ein gemerkter
Einladungstoken für die aktuelle Sitzung bedeutet, ADR-053) und `<ScopeSheetHost />` (die
Scope-Auswahl auf Web und Android, ADR-039). Alle drei lesen einen Store, den andere befüllen.

Das Root-Layout mountet beim Kaltstart zweimal. `initDeepLinkHandler()` läuft in einem Effekt des
Layouts und liest die Start-URL deshalb nur einmal pro JS-Laufzeit (ADR-053).

`features/i18n` is initialized as a side effect on module import.

## Theme system

Two themes — `light` (default) and `dark` — defined in
[design-system/themes.ts](../design-system/themes.ts) (Handoff-Bundle). Every theme defines the
full semantic role set: `bg`, `bgRaised`, `card`, `cardSubtle`, `overlay`, `ink`, `inkSecondary`,
`inkTertiary`, `onMint`, `onOrange`, `primary`, `primarySoft`, `primaryStrong`, `accent`,
`accentSoft`, `accentStrong`, `success*`, `warning*`, `danger*`, `line`, `lineStrong`, `fabFrom`,
`fabTo`. Five more roles (`eventSchule` … `eventMeal`) colour the event types; they are read through
`eventColorFor` in [palette.ts](../features/calendar/palette.ts), never as a Tailwind class or text colour
([ADR-084](./decision-log.md)). The other token names are used in two places that must stay in sync:

- `themes.ts` — JS object consumed by React code via `useTheme()`
- `tailwind.config.js` — Tailwind colors mapped to CSS variables

[ThemeProvider.tsx](../design-system/ThemeProvider.tsx) emits the active theme as CSS variables
(`--bg`, `--card`, `--ink`, `--primary-soft`, …) — on web on `document.documentElement`, on native
through NativeWind's `vars()` on a wrapper `View`. Tailwind classes (`bg-bg`, `text-ink`,
`bg-primary-soft`, `border-line`) read those variables, so a theme switch is automatic.

**Gemerkte Wahl.** Design und Sprache merkt sich das Gerät, nicht das Konto:
[features/settings/devicePreferences.ts](../features/settings/devicePreferences.ts) liest beim
Kaltstart `settings.theme` und `settings.language` aus AsyncStorage, setzt `themeStore` und die
Sprache von i18next und meldet danach `hydrated`. Ohne gespeicherte Wahl bleibt es beim hellen
Design und der Sprache des Geräts. Geändert wird nur über `chooseTheme` und `chooseLanguage`, die
sofort umschalten und danach speichern; `setTheme` und `toggle` aus `useTheme()` schreiben nicht in
den Gerätespeicher und haben keinen Aufrufer mehr. Bis `hydrated` steht, wartet die App an zwei
Stellen: Nativ hält `SplashScreen.preventAutoHideAsync()` auf Modul-Ebene von `app/_layout.tsx`
den Splash, bis `useHydrateDevicePreferences` in `RootLayout` ihn einen Frame nach dem Hydrieren
freigibt. Auf jeder Plattform zeigt `gateLayout` bis dahin den Splash statt der Kinder, nur vor dem
ersten Mount des Navigators; nativ liegt er unter dem nativen Splash, auf Web ist er die einzige
Deckfläche. Das vorgerenderte HTML zeigt bis zum Laden des Skripts den hellen Splash
(ADR-073).

**Systemdialoge.** Dieselben Stellen melden die Wahl dem System, damit Datumsauswahl und Rückfragen
der App folgen und nicht dem Gerät: das Design über `Appearance.setColorScheme` (iOS und Android),
die Sprache auf Android über `systemLanguage.android.ts` und das lokale Expo-Modul
[modules/app-locale](../modules/app-locale). Auf iOS bekommt die Datumsauswahl ihre Sprache als Prop
(ADR-092).

**Maße.** `metro.config.js` setzt `inlineRem: 16`; ohne die Option rechnet NativeWind nativ mit
14, das Web ohnehin mit 16. Eine rem-Klasse ist damit auf iOS, Android und Web gleich groß. Radien
(px in `tailwind.config.js`) und Schriftgrößen (px-Tokens über `Text`) hängen nicht daran
(ADR-054).

**Schrift.** Inter in fünf Schnitten (400–800) aus dem npm-Paket `@expo-google-fonts/inter`, je
Plattform anders hergeholt:

- iOS und Android: zur Build-Zeit eingebettet über den Config-Plugin von `expo-font` in `app.json`.
  Wirkt erst nach Prebuild und neuem nativen Build; `useAppFonts()` aus `design-system/fonts.ts` ist
  dort ein No-op.
- Web: `useAppFonts()` aus `design-system/fonts.web.ts`, aufgerufen in `RootLayout`, lädt alle
  Schnitte in einem `useFonts`-Aufruf. Der statische Export schreibt `@font-face` und `preload` ins
  HTML; niemand wartet auf das Ergebnis, ein Fehlschlag lässt die Ausweichschrift stehen.

Den Schnitt wählt überall `fontFamily: "Inter"` plus `fontWeight` — Android über die XML-Font-Familie
aus dem Plugin, iOS über den Familiennamen in den Dateien, Web über die `@font-face`-Regeln; Namen je
Schnitt gibt es nicht. `Text` setzt `fontFamily.sans` als ersten Style-Eintrag, Preset (`hero`) und
Aufrufer überschreiben ihn. Was an `Text` vorbei rendert, setzt die Familie selbst: das `TextInput`
in `Field` und im Tag-Feld des Kinderprofils, das `<input>` in `DateTimePickerSheet.web`,
`tabBarLabelStyle` und `buildCalendarTheme`. Systemoberflächen (nativer Datumswähler,
`confirmDialog`) bleiben in der Systemschrift.

The tab bar (Dashboard · Kalender · Essen · Aufgaben · Familie) takes its labels from the `nav.*`
i18n keys and its colors from the semantic theme tokens via `useTheme()`; `DS.components.tabBar`
is the visual spec it follows, not a value read at runtime. Its height comes from `tabBarSize`:
the design's 72, taller on devices with a bottom system inset so that every tab stays 44 high
(ADR-054). The Voice FAB moves up by the same amount (`fabBottom`), keeping its design gap above the
bar.

## Routing

- `app/_layout.tsx` — root stack + providers
- `app/(tabs)/_layout.tsx` — bottom tab navigator with the 5 fixed tabs and the
  floating Voice FAB overlay
- `app/(tabs)/<name>.tsx` — re-exports the corresponding screen from
  `app-sections/(tabs)/<name>/<Name>Screen.tsx`
- `app/+not-found.tsx` — 404 fallback
- `app/+native-intent.tsx` — schreibt einen Einladungs- oder Auth-Link beim Kaltstart auf `/` um
  und lässt die App bei laufender App, wo sie ist. Den Einladungstoken merkt `initDeepLinkHandler`, wohin er führt,
  entscheidet `InviteLinkHost`: ohne Sitzung in die Registrierung, mit Familie in einen Dialog
  „Mit anderem Konto fortfahren", ohne Familie über `decideRoute` zum Beitritt (ADR-053). Den PKCE-Code aus
  dem Bestätigungs-Link löst derselbe Handler ein; gelingt das nicht und ist niemand angemeldet, sagt der
  Login, dass die E-Mail bestätigt ist (`emailConfirmed`, ADR-081). Den Reset-Code tippt man in „Passwort
  zurücksetzen“ ein; die Sitzung daraus hält `decideRoute` auf „Neues Passwort“ (ADR-076).

## State management

- **Zustand** — local/UI state. Each store sits next to its feature; the theme
  store lives in `design-system/themeStore.ts`, die gemerkte Design- und Sprachwahl des Geräts
  samt `hydrated` in `features/settings/devicePreferences.ts`.
- **TanStack Query** — server state (Supabase reads). Mounted in
  `app/_layout.tsx` with the defaults `retry: 1`, `staleTime: 30s`. Aufgaben und Wochenplan schalten
  dazu die eigene Wiederholung von postgrest-js ab, damit ihre Fehlerkarte nach etwa einer Sekunde kommt (ADR-093).

## Supabase

Der Client ([features/supabase/](../features/supabase/)) läuft über `@supabase/supabase-js` mit
AsyncStorage-Sitzung. Das Schema samt RLS-Policies liegt in `supabase/migrations/`, die
TypeScript-Typen in `features/supabase/database.types.ts` werden daraus generiert. Auth ist
E-Mail + Passwort mit strikter Bestätigungs-Mail, Passwort-Reset und einem Onboarding in fünf
Schritten mit Einladung über das Share-Sheet ([ADR-005](./decision-log.md)); welche Route ein
Nutzer sieht, entscheidet `features/auth/AuthGate`. Für alles, was die Datenbank berührt, gibt es
eine lokale Supabase im Docker als Testumgebung — gleich in Schema und Konfiguration, nie in Daten
([supabase/SETUP.md](../supabase/SETUP.md) §7, [ADR-044](./decision-log.md)).

`anon` hat auf keiner Tabelle in `public` ein Recht, eine Abfrage ohne Sitzung endet mit `42501`;
`authenticated` hat höchstens `select`, `insert`, `update` und `delete`, oft enger. Die
Familien-Queries hängen deshalb `enabled` an `useIsSignedIn()` und fragen ohne Sitzung gar nicht erst
ab ([ADR-059](./decision-log.md)). Für neue
Tabellen, die `postgres` anlegt, gilt dasselbe über die Default-ACLs; neue Funktionen und Sequenzen
in `public`, `private` und `pg_temp` sind für `anon` ebenfalls nicht erreichbar, `authenticated` und
`service_role` führen Funktionen aus ([ADR-060](./decision-log.md)). Ein pg_cron-Job
(`purge-expired-invitations`) löscht nachts abgelaufene, unbenutzte Einladungen über
`private.purge_expired_invitations()` ([ADR-053](./decision-log.md)). Geht die letzte Eltern-Zeile
einer Familie, löscht der Trigger `delete_orphaned_family` die Familie mit allem, was an ihr hängt
([ADR-072](./decision-log.md)).

## Kalender

`events.timezone` (IANA-Zone, Default `Europe/Berlin`, seit [ADR-033](./decision-log.md)) legt fest,
in welcher Zone die Wanduhrzeit eines Termins und seiner Wiederholungsregel gilt. Der Datenfluss:

```
events.timezone → rrule.ts (Regel läuft in Wandzeit) → echte Instants → Anzeige in der Zone des Lesers
```

[features/calendar/rrule.ts](../features/calendar/rrule.ts) wertet die Regel vollständig in dieser
Zone aus — `dtstart`, `until` und die Fenstergrenzen laufen als „floating" Zeit (Wandzeit in den
UTC-Feldern eines `Date`) durch `rrule`, das damit DST-frei rechnet, statt über die eigene
`tzid`-Option, die nur bei Prozess-Zeitzone UTC korrekt wäre.
[features/calendar/timezone.ts](../features/calendar/timezone.ts) übernimmt die Umrechnung an den
Rändern (`instantToFloating`/`floatingToInstant`) und liefert `occurrencesBetween`/`allOccurrences`
echte Instants zurück. Die Anzeige formatiert diese Instants mit lokalen `Date`-Gettern und rechnet
sie damit automatisch in die **Zone des Lesers** um, nicht in die des Termins — zwei Geräte in
verschiedenen Zonen zeigen denselben Termin also zu unterschiedlicher Ortszeit, aber zur selben
absoluten Zeit. Seit [ADR-034](./decision-log.md) trägt jede Occurrence deshalb **zwei** Datumsfelder
statt eines: `occurrenceKey` entsteht über `zonedDateKey(instant, row.timezone)` — in der Zone des
**Termins** — und ist der Persistenz-Schlüssel (`event_exceptions.occurrence_date`), der
Konflikt-Versionsvergleich, der Routing-Parameter `occ` und die Eingabe für die Scope-Arithmetik
(`applyEditScope`/`applyDeleteScope`); `occurrenceDate` bleibt das aus demselben Instant in der Zone
des Lesers abgeleitete Anzeigedatum. Ohne Override beziehen sich beide auf denselben Instant und
sind identisch, solange Gerätezone und Terminzone denselben Kalendertag sehen — fällt die
Tagesgrenze dazwischen, trennen sie sich auch ohne Override (ADR-034 Decision 4). Zusätzlich trennt
sie eine per Scope „Nur diesen" auf einen anderen Tag verschobene Occurrence, und dort war die
frühere Vermischung beider Rollen in einem Feld nicht harmlos (falscher Versions-Treffer,
wirkungslose Zweit-Exception, ins Leere laufende Einzel-Löschung). Seit
[ADR-035](./decision-log.md) kommt die Kandidatenmenge einer Serie deshalb aus **zwei** Quellen
statt einer: den Regel-Vorkommen aus `occurrencesBetween` **und** den Regel-Vorkommen jener
`modified`-Exceptions, deren Override-Intervall das Fenster schneidet — dedupliziert auf
`occurrenceKey` und nur, wenn ihr `occurrence_date` überhaupt ein Vorkommen der Regel ist. Ohne die
zweite Quelle war eine per Override auf einen anderen Monat verschobene Occurrence **an beiden
Daten unsichtbar**: am Regel-Datum verwirft sie der Fensterfilter, am neuen entsteht sie nie, weil
`rule.between(...)` nur Regel-Daten kennt. Zurückgegeben wird dabei das Regel-Vorkommen, nicht der
Override-Start — nur so läuft der Kandidat durch dieselbe Auflösung wie jedes andere Vorkommen und
trägt hinterher denselben Schlüssel, dasselbe Versions-Token und dieselbe Exception-Kennzeichnung.
Geladen wird über die RPC `events_in_range` ([queries.ts](../features/calendar/queries.ts)): Eine
Zeile kommt mit, wenn ihr eigener Bereich das Fenster berührt oder das Override-Intervall einer
`modified`-Exception (`private.override_instant`) das gepolsterte Fenster schneidet — damit auch
eine per Override weit verschobene Occurrence im Zielmonat erscheint ([ADR-058](./decision-log.md)).
Der Vertrag von `event_exceptions.override` liegt in
[features/calendar/override.ts](../features/calendar/override.ts): Titel, Notizen, Ort, Anfang, Ende
und `all_day`, das mit den Zeiten eine Einheit bildet ([ADR-035](./decision-log.md),
[ADR-085](./decision-log.md)). ADR-035 lässt
`eventLookupWindow` zusätzlich das Override-Intervall der angeforderten Occurrence abdecken, damit
eine weit verschobene Occurrence über ihren eigenen Link erreichbar bleibt.

Neue Termine bekommen ihre Zone von
[features/calendar/deviceTimeZone.ts](../features/calendar/deviceTimeZone.ts). Läuft das Handy nicht
in deutscher Zeit (`isAwayFromHome`), bietet das Anlegen „Hier / Zuhause“ an; „Zuhause“ liest die
eingetippte Wanduhrzeit über `toHomeTime` als deutsche Zeit und speichert `HOME_TIME_ZONE`
([features/calendar/homeTime.ts](../features/calendar/homeTime.ts)). Das Formular hält deshalb zwei
Bereiche: `range` ist, was die Felder zeigen, `resolved` sind die echten Zeitpunkte für Kollision,
Serie und Speichern. Termin-Detail und Bearbeiten nennen unterwegs zusätzlich die deutsche Zeit
([ADR-090](./decision-log.md)).

## Realtime

Änderungen an `events`, `event_exceptions`, `meal_plan_entries` und `tasks` gehen **nicht** über die
Publikation `supabase_realtime`, sondern über _Broadcast from Database_: Ein
`after`-Trigger ruft `realtime.broadcast_changes()` auf das private Topic
`family:<familyId>`, autorisiert durch eine RLS-Policy auf `realtime.messages`
gegen `current_family_id()`. Weil der Trigger die alte Zeile noch sieht, trägt
auch ein DELETE seine `family_id` und `event_id` — und ein Client hört
ausschließlich die eigene Familie (siehe [decision-log.md](./decision-log.md),
ADR-030, löst ADR-028 teilweise ab).

Client-seitig ist [features/realtime/](../features/realtime/) eine Sync-Schicht
**über** den Features: `subscribe`/`normalize`/`coalesce`/`reconnect` kennen
kein Feature, allein `dispatch.ts` bildet Änderungen auf Query-Keys ab.
`useFamilyRealtime()` läuft **einmal** in `ThemedStack` — nicht in
`useFamilyEvents`, der drei Aufrufer hat —, sammelt eingehende Änderungen 300 ms
und invalidiert dann gebündelt. Nach einem Verbindungsverlust lädt es den
Zustand nach (verpasste Broadcasts kommen nicht nach); hält der Verlust über
zehn Sekunden an, zeigen Dashboard, Kalender, Essen und Aufgaben
`<SyncNotice />`.

Die Zuordnung Tabelle → Query-Key liegt je Feature in einem Mapper
(`features/{calendar,meals,tasks}/realtimeKeys.ts`); Essen und Aufgaben
invalidieren ihre Wurzel (`mealKeys.plansRoot`, `taskKeys.familyRoot`), nicht
eine Woche oder `taskKeys.all`. Beide patchen den Query-Cache optimistisch, ein
Nachladen mitten im Schreibvorgang würde den Patch überschreiben: Darum trägt
jeder Schreib-Hook dieser Features die Wurzel als `mutationKey`, und
`useFamilyRealtime` stellt einen Schlüssel zurück, solange eine eigene Mutation
mit passendem `mutationKey` läuft — im Sammelfenster wie nach dem
Wiederverbinden, ohne Obergrenze. Die Aufteilung ist die reine Funktion
`splitByPendingMutations` in [coalesce.ts](../features/realtime/coalesce.ts).
Kalender-Mutationen haben keinen `mutationKey` und werden nie zurückgehalten
(siehe [ADR-065](./decision-log.md)). Aus demselben Grund lädt nach eigenen
Schreibvorgängen nur die zuletzt fertige Mutation einer Wurzel nach: Die Helfer
`invalidateTasks` und `invalidatePlans` überspringen das Nachladen, solange
eine weitere Mutation mit derselben Wurzel läuft ([ADR-066](./decision-log.md)).

## Schreibpfad Kalender

Eine Kalenderänderung ist **eine** Transaktion auf dem Server ([ADR-044](./decision-log.md)).
Der Client rechnet wie bisher: `applyEditScope`/`applyDeleteScope` in
[recurrence.ts](../features/calendar/recurrence.ts) entscheiden aus Master und Scope, was zu tun
ist, und schreiben in einen aufzeichnenden `EventOps`
([eventChange.ts](../features/calendar/eventChange.ts)). Die gesammelten Schritte gehen in einem
Aufruf an `public.apply_event_change`, zusammen mit der Basis-Version des Formulars und einer
Kennung pro Absicht:

```
Formular → applyEditScope → Schritte → apply_event_change(Kennung, Termin, Occurrence, Versionen, Schritte)
                                         └ verbucht Kennung · sperrt Master + Exception · vergleicht · schreibt
```

Der Server vergleicht die Version, bevor er etwas schreibt (`EF409` → Nachlese → Konfliktdialog),
und beantwortet eine schon verbuchte Kennung mit `already_applied`. Eine bearbeitete
Aufgabe speichert per Compare-and-Swap mit Nachlese ([ADR-036](./decision-log.md)), Anlegen
schreibt direkt; gelöscht wird über `public.delete_task`, Abhaken läuft ohne Compare-and-Swap, aber
mit 0-Zeilen-Guard ([ADR-059](./decision-log.md)). Bearbeiten, Löschen und Abhaken stehen hinter dem
injizierbaren `TaskOps`-Schnitt in
[features/tasks/mutations.ts](../features/tasks/mutations.ts); ein Löschkonflikt meldet sich als
Toast mit „Trotzdem löschen". Beide Funktionen laufen mit den Rechten des Aufrufers; RLS bleibt die
Grenze. Getestet wird die Datenbankseite gegen eine lokale Supabase
([supabase/SETUP.md](../supabase/SETUP.md) §7): pgTAP und Integrationstests mit zwei Clients über
`bun run test:db`.

„Dieser und folgende“ schneidet die Serie an der bearbeiteten Occurrence, die neue beginnt mit ihr.
Trägt die Occurrence einen Override, bleibt sie in der alten Serie: Die endet an ihrem Tag, die neue
beginnt am nächsten Regel-Termin (`nextOccurrenceAfter`) mit den Serienwerten aus `tailChanges`, nicht mit
dem Override. In beiden Fällen macht die neue Serie einen geänderten Starttag mit, samt Wochentag
(`ruleOnNewDay`), wenn die Regel nicht mehrere Wochentage hat; dann rückt nur die Occurrence. Warum:
[ADR-070](./decision-log.md), [ADR-085](./decision-log.md).

Bei `EF409` rechnet `showConflict` in [EventEditScreen.tsx](../app-sections/event/EventEditScreen.tsx)
die fremde Fassung aus der nachgelesenen Zeile und vergleicht drei Stände: geöffnet, eigen, fremd. „Alle
Termine“ vergleicht die Serie, „Nur diesen“ den Termin, „Dieser und folgende“ beides. Weicht nichts ab und
geht keine fremde Einzeländerung des Termins verloren, speichert der Screen still nach. Sonst öffnet er den
Konflikt-Dialog. Dessen Warnsatz zählt mit `lostExceptions`, wie viele Einzeländerungen `applyEditScope`
gegen die fremde Fassung löschte; dieselbe Zahl steht beim Regelwechsel im Formular
([ADR-086](./decision-log.md)).

Die Kollisionswarnung im Formular prüft bei einer Serie drei Monate: `previewSeries` in
[seriesPreview.ts](../features/calendar/seriesPreview.ts) rechnet die Termine wie unter „Alle Termine“ voraus.

Die Anzeige wartet nicht auf den Server: Ein Overlay über den Range-Queries (`visibleOccurrences` in
[optimisticEvents.ts](../features/calendar/optimisticEvents.ts)) legt Einträge der Arten `create`,
`update`, `series` und `delete` über die expandierten Occurrences. Ein Eintrag lebt, bis die
bestätigte Serverprojektion jeder Ansicht ihn überholt hat, nicht bis zum ersten Refetch
([ADR-051](./decision-log.md)). Bei „dieser und folgende“ auf einem Override zeigt es denselben Stand
wie der Schreibpfad; wandert der Tag in die Folgetermine mit, wartet die Anzeige auf den Server. Wo ein Patch der Occurrences nicht reicht, ersetzt `series` die
ganze Serie durch eine vorausgerechnete Masterzeile (`projectSeries` in
[seriesProjection.ts](../features/calendar/seriesProjection.ts)); warum das Overlay die
Occurrence-Ebene modelliert, steht in [ADR-027](./decision-log.md), warum die Serie ersetzt wird,
in [ADR-063](./decision-log.md).

## What's not here yet

See [decision-log.md](./decision-log.md) for the full out-of-scope list. The
short version: no recipe-import worker (gustar.io), no Stripe, no real
Voice/LLM, no Expo Notifications, no Edge Functions.

Supabase, the auth flow, onboarding and the settings screen have all landed
since this list was written (ADR-003, ADR-005, ADR-008); Realtime is wired as
far as the section above describes. Conflict-Detection (Issue #52) steht seit ADR-031: Ein Schreibvorgang prüft, ob die Zeile noch die Version hat, aus der das Formular stammt — bei Terminen seit ADR-044 der Server in derselben Transaktion, die schreibt. Hat jemand anderes inzwischen ein Feld geändert, das der eigene Schreibvorgang anders setzen würde, zeigt ein Dialog beide Fassungen nebeneinander — bei Terminen seit ADR-038 auch die Wiederholungsregel. Die Einzelheiten stehen in den ADRs 031, 036–038 und 044.
