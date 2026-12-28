# Eltern Flow AI — Project Structure

This is the canonical folder layout for the codebase. It is referenced by
`CLAUDE.md`. New screens, components, features, or types **must** go in the
folder named here — see `CLAUDE.md` for the "do not silently diverge" rule.

```
app/                     Expo Router routes — THIN re-export files; `_layout.tsx` holds navigator + providers, `+not-found.tsx` is its own screen
├─ _layout.tsx           Root stack + i18n-Init (Import) + providers (QueryClient · ThemeProvider · SafeArea · GestureHandler · ToastProvider) + <ConflictDialogHost /> + <InviteLinkHost /> + <ScopeSheetHost /> + initDeepLinkHandler() + useFlushPendingDeletes() + useFamilyRealtime() + useClearOnAccountChange() (ADR-089)
├─ (auth)/               Stack-_layout.tsx + login · register · check-email · reset-password · new-password
├─ (onboarding)/         Stack-_layout.tsx + [step].tsx → OnboardingStepScreen
├─ (tabs)/_layout.tsx    Bottom tab navigator (5 tabs) + Voice FAB overlay
├─ (tabs)/index.tsx      → Dashboard
├─ (tabs)/kalender.tsx
├─ (tabs)/essen.tsx
├─ (tabs)/aufgaben.tsx
├─ (tabs)/familie.tsx
├─ event/new.tsx          → EventCreateScreen
├─ event/[id].tsx         → EventDetailScreen
├─ event/edit/[id].tsx    → EventEditScreen
├─ task/new.tsx           → TaskCreateScreen
├─ task/edit/[id].tsx     → TaskEditScreen
├─ child/new.tsx · child/[id].tsx → ChildProfileScreen
├─ parent/[id].tsx        → ParentProfileScreen
├─ recipe/[id].tsx        → RecipeScreen
├─ settings.tsx           → SettingsScreen
├─ debug/realtime.tsx     → RealtimeDebugScreen (nur `__DEV__` verlinkt)
├─ meal/pick.tsx          → MealPickScreen (Rezept für einen festen Tag/Slot wählen)
├─ meal/schedule.tsx      → MealScheduleScreen (Tag/Slot für ein festes Rezept wählen)
├─ +not-found.tsx        NotFoundScreen, eigene Komponente statt Re-Export
└─ +native-intent.tsx    Einladungs- und Auth-Link beim Kaltstart → `/` (`redirectSystemPath`, ADR-053, ADR-076)

app-sections/            Real screen implementations
├─ (tabs)/<name>/<Name>Screen.tsx
├─ auth/                 Login · Registrieren · Passwort zurücksetzen · E-Mail bestätigen (ADR-005)
│                        · InviteLinkHost (Registrierung oder Kontowechsel für einen gemerkten Einladungstoken, ADR-053) · useClearOnAccountChange (räumt beim Kontowechsel, ADR-089)
├─ child-profile/        ChildProfileScreen
├─ debug/                Dev-Werkzeuge (Realtime-Debug) — Einstieg nur unter `__DEV__`
├─ event/                Termin anlegen/ansehen/bearbeiten · Scope-Auswahl (`pickScope` →
│                        ActionSheetIOS auf iOS, sonst scopeSheetStore · ScopeSheet · ScopeSheetHost, ADR-039)
├─ meal/                 Essen einplanen: Auswahl · Tag/Slot-Wahl · der gemeinsame Einplan-Ablauf
│                        (`runPlanning` · `useMealPlanning` — Allergie-Hinweis, Ersetzen-Dialog, ADR-043)
├─ onboarding/           5-Schritt-Onboarding: Familie · Partner einladen · erstes Kind (ADR-005)
├─ modals/
├─ parent-profile/       ParentProfileScreen
├─ recipe/               RecipeScreen · AllergyNotice (Karten je Warnstufe)
├─ settings/             SettingsScreen
├─ task/                 Anlegen/Bearbeiten von Aufgaben (Create · Edit · TaskForm)
└─ shared/               Geteilte Bausteine inkl. Formular-Primitives
   (DateTimePickerSheet · TypePicker · MemberPicker · Field · confirmDialog
   · Toast · useUndoableDelete · AllergenBadge · allergenLevels · recipeA11y · mealPlaceholder · SyncNotice · LoadErrorCard
   · conflictStore · ConflictDialog · ConflictDialogHost · newRequestId (Kennung pro Absicht, ADR-044)
   · DecorativeSwitch (Schalter als Anzeige in einer Schalter-Zeile, ADR-054)
   · submitLock (synchrone Sperre gegen Doppeltippen, ADR-071)
   · useScreenLock (eine Sperre pro Screen, frei bei Fokus, ADR-074)
   — von mehr als einem Tab benutzt)

design-system/           Handoff bundle + theming runtime
├─ colors.ts             Palette + brand aliases (HANDOFF — do not edit)
├─ typography.ts         Inter scale + named textStyles (HANDOFF)
├─ spacing.ts            space · radius · shadow · zIndex · motion (HANDOFF)
├─ themes.ts             lightTheme · darkTheme · themes (HANDOFF)
├─ components.ts         Variant SPECS for Button/Card/Pill/Field/FAB/… (HANDOFF — NOT React components)
├─ index.ts              DS barrel (HANDOFF)
├─ fonts.ts · fonts.web.ts  useAppFonts — nativ No-op (Inter eingebettet über app.json), Web lädt Inter per useFonts
├─ themeStore.ts         Zustand store for active theme
├─ ThemeProvider.tsx     Injects CSS vars + NativeWind vars from active theme
└─ ui/                   ← React component implementations (Claude-owned)
   ├─ Button.tsx · Card.tsx · Screen.tsx · Text.tsx · index.ts

features/                Cross-cutting feature logic
├─ i18n/                 react-i18next init + de.json + en.json
├─ auth/                 Session-Store · AuthGate · DeepLinkHandler · Familien-Queries und -Mutations
│                        · pendingInvite (gemerkter Einladungstoken) · decideInviteLink (was er bedeutet, ADR-053)
│                        · decideRoute (Route nach Sitzung und Familie, samt `segmentToGroup`)
├─ calendar/             Queries · Mutations · RRULE-Expansion · Reminder · Pending-Deletes · Optimistic-Overlay
│                        · rrule.ts (Vertrag: `occurrencesBetween`/`allOccurrences`, wertet in Wandzeit aus, ADR-033)
│                        · timezone.ts (Instant↔Wandzeit-Umrechnung, `zonedDayBounds`) · deviceTimeZone.ts (Zone des Handys)
│                        · homeTime.ts („hier" gegen „Zuhause") · homeTimeZone.ts (nur die Konstante)
│                        · override.ts (Vertrag von `event_exceptions.override`, ADR-035)
│                        · expand.ts (Occurrences aus zwei Kandidatenquellen: Regel + verschobene Exceptions, ADR-035)
│                        · realtimeKeys.ts (Änderung → Query-Keys, ADR-030)
│                        · version.ts (Versions-Token, schlüsselt auf `occurrenceKey`, ADR-034) · conflict.ts (Feldvergleich, ADR-031, samt Regel seit ADR-038)
│                        · rule.ts (der eine Regel-Vergleich — Exceptions löschen und Konflikt melden, ADR-038)
│                        · eventChange.ts (Schritte aufzeichnen, `apply_event_change` aufrufen, Fehler abbilden, ADR-044)
├─ realtime/             Sync-Schicht über den Features (ADR-030): Topic · Payload-Normalisierung
│                        · Kanal (privat, ein Topic pro Familie) · Sammelfenster · Reconnect-Regeln
│                        · Status-Store · dispatch (kennt die Feature-Mapper) · useFamilyRealtime
├─ tasks/                Queries · Mutations · Filter · Stats · Pending-Deletes
│                        · mutations.ts (TaskOps-Schnitt, reine updateTask/deleteTask: CAS beim Speichern, ADR-036; `delete_task` beim Löschen, ADR-044)
│                        · conflict.ts (Feldvergleich, ADR-031)
│                        · keys.ts (`taskKeys`, ohne Importe — ladbar unter `bun test`, ADR-065) · realtimeKeys.ts (Änderung → Query-Keys, ADR-065)
├─ children/             Kinderprofile
├─ meals/                Meal-Planner-Daten-Layer (Queries · JSONB-Normalisierung · Wochenlogik
│                        · Ausweichgericht-Auswahl)
│                        · mutations.ts (MealOps-Schnitt, Schutz über die gesehene `recipe_id`, ADR-043)
│                        · useMealMutations.ts (Hooks mit Wochen-Patch) · planningSteps.ts (Dialog-Abfolge)
│                        · realtimeKeys.ts (Änderung → Query-Keys, ADR-065)
│  └─ allergens/         EU-14-Vokabular · DE/EN-Begriffslisten · Zutaten-Klassifizierer · Urteil in Warnstufen (ADR-079) · Laktose-Hinweis (ADR-077)
├─ settings/             Design- und Sprachwahl pro Gerät (ADR-073): devicePreferences (Store mit `hydrated`,
│                        `chooseTheme`/`chooseLanguage`) · useHydrateDevicePreferences (liest beim Kaltstart, gibt den Splash frei)
│                        · systemLanguage (Sprache der Systemdialoge, nur `.android.ts` tut etwas, ADR-092)
├─ shared/               Feature-übergreifende Hooks + Typen (useToday · Translate
│                        · pendingDeletes — verzögerte Löschungen mit Undo-Fenster)
├─ sample-data/          Mock-Daten für noch nicht verdrahtete Screens (Copy aus `sample.*`)
├─ voice-assistant/      (placeholder)
├─ supabase/             client.ts (createClient + AsyncStorage session) · webCrypto.ts (Zufall und
│                        SHA-256 für PKCE, ADR-076) · rows.ts (`RowsResponse`,
│                        Listen-Antwort mit `data: null` ohne Body, ADR-066) + barrel
└─ notifications/        (placeholder)

scripts/                 Shell-Werkzeuge für CI und Repo-Pflege
├─ coderabbit-prepush.sh Pre-Push-Review gegen `main` (warn-only, derzeit deaktiviert)
├─ e2e.sh                E2E-Lauf in `e2e.yml`: Port-Weiterleitung, Installieren + Flow mit einer Wiederholung, Urteil (ADR-068)
├─ e2e.test.ts           Tests für `run` und `verdict`, Geräte, Maestro und Supabase als Stubs
├─ e2e-flow.test.ts      Tests für `.maestro/e2e/server.js` und die Kopplung von Flow-Frist, Workflow-Wert und App-Fenster
├─ native-build-key.sh   Schlüssel der Marke „nativ gebaut und gestartet" für `native-build.yml` (ADR-048, ADR-057)
├─ setup-labels.sh       legt die PR-Labels an, die Labeler und Renovate setzen
├─ startcheck.sh         Startcheck in `native-build.yml`: Maestro, Simulator-Boot, Installieren + Flow, Urteil (ADR-057)
└─ startcheck.test.ts    Tests für `run` und `verdict`, Geräte und Maestro als Stubs

.maestro/                Maestro-Flows
├─ startcheck.yaml       startet die Release-App, bestanden, sobald `login-screen` sichtbar ist (ADR-057)
└─ e2e/                  E2E-Lauf mit Konto gegen die lokale Supabase (ADR-068)
   ├─ flush.yaml         löscht eine Aufgabe, drückt Home, prüft den Flush vor Ablauf des Undo-Fensters
   ├─ login.yaml         meldet sich mit dem Seed-Konto an, für jeden Flow mit Konto
   └─ server.js          REST-Abfragen des Flows: Seed vorhanden, Zeile weg vor der Frist

modules/                 Lokale Expo-Module, per Autolinking eingebunden
└─ app-locale/           Android: Sprache der Systemdialoge (Kotlin, ADR-092)

plugins/                 Expo-Config-Plugins (in `app.json` eingetragen)
├─ withE2eCleartext.ts   erlaubt Klartext-HTTP im Android-Manifest, nur mit `ELTERNFLOW_E2E=1` (ADR-068)
└─ withE2eCleartext.test.ts Manifest mit und ohne Variable, in einer Kopie ohne `android/`

testing/                 Jest-Setup + renderScreen für Komponenten-Tests (*.jest.tsx, ADR-042)
├─ timeZone.{test,jest}.ts Wächter der festen Testzone `Europe/Berlin`, je Runner einer (ADR-066)
├─ tapTwice.ts           zwei Taps im selben Tick, für die Doppeltipp-Tests (ADR-071)
├─ focusEffect.ts        Mock von `useFocusEffect` für Jest, wiederholt den Effekt auf Abruf (ADR-071)
└─ wcag.ts               Kontrast und Farbabstand für Token-Tests

supabase/                Schema + lokale Supabase (ADR-044; Ablauf in SETUP.md)
├─ migrations/           Schema mit RLS — Dateinamen tragen die Versionen von live
├─ config.toml           lokaler Stack, spiegelt die Live-Konfiguration (Abweichungen kommentiert)
├─ seed.sql              drei Testkonten in zwei Familien, feste UUIDs
├─ templates/            Text der Reset-Mail, live von Hand im Dashboard eingetragen (ADR-076)
├─ parity.sql            Abgleich Schema + Konfiguration lokal ↔ live
└─ tests/                database/ (pgTAP) · integration/*.db.ts (zwei Clients) — `bun run test:db`

patterns/                Per-screen design docs (HANDOFF — required reading per screen)
├─ dashboard.md · dashboard-empty.md · login.md · onboarding.md
├─ meals.md · calendar.md · homework.md · child-profile.md · settings-voice.md
├─ parent-profile.md · reset-password.md · toast.md

docs/
├─ HANDOFF.md            Developer handoff overview (read first when onboarding)
├─ COPY.md               DE/EN copy decks per screen (i18n source of truth)
├─ ICONS.md              Icon list + stroke conventions
├─ README.md             Design-System-Überblick (Handoff-Bundle)
├─ architecture.md
├─ decision-log.md       ADRs (append new entries, don't rewrite history)
├─ roadmap.md            Abarbeitungsreihenfolge für docs/TODO.md (Blöcke + Blocker)
├─ TODO.md               Backlog: Lücken und vertagte Arbeit außerhalb des Scopes
├─ eltern-flow-ai-project-structure.md   dieser Baum
└─ development.md        Toolchain · Tests · CI · Renovate · MCP · CodeRabbit
```

## Path alias

Always import via `@/...` (mapped to the repo root in `tsconfig.json`).

```ts
import { Card } from "@/design-system/ui";
import { DashboardScreen } from "@/app-sections/(tabs)/dashboard/DashboardScreen";
import "@/features/i18n";
```

## Adding a new screen

1. Create the real screen in `app-sections/<area>/<name>/<Name>Screen.tsx`
2. Add a thin route file in `app/...` that re-exports it as `default`
3. If it needs strings, add them to BOTH `de.json` and `en.json`
4. Reach for `design-system/ui` and `app-sections/shared` first; only drop to raw RN when needed

## Adding a feature

1. Create `features/<feature-name>/`
2. Co-locate Zustand stores, hooks, helpers, and API clients
3. Export the public surface from an `index.ts`
4. Screens import from `@/features/<feature-name>`, never reach into internals
