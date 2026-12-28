# Decision log

## ADR-001 — Initial project setup (2026-05-18)

### Status

Accepted.

### Context

Bootstrapping the Eltern Flow AI codebase. CLAUDE.md fixed the tech stack at a
high level but left styling, state, and Voice wiring as "decide early".

### Decisions

1. **Expo SDK 54 + Expo Router 6 + React 19 + RN 0.81.** Newest stable line.
   Picks up SDK-pinned native modules via `bunx expo install`.
2. **NativeWind v4 + Tailwind 3.4.** Class-based styling matches the
   token-driven design-system; CSS variables let one Tailwind class react to a
   theme switch.
3. **Zustand + TanStack Query.** Zustand for UI/local state (e.g. active
   theme), TanStack Query for server state once Supabase is wired.
4. **Routing pattern: thin `app/` files re-exporting from `app-sections/`.**
   Keeps Expo Router's URL surface minimal while putting the real screens in
   `app-sections/` as CLAUDE.md requires.
5. **Three themes:** `warmLight` (default), `softDark`, `pastelBlue`. Designed
   to be swappable via the theme store; settings UI to come.
6. **Voice Assistant deferred.** FAB stub renders on every tab; provider
   choice (Claude / Grok / OpenAI) and STT wiring is a separate iteration.

### Consequences

- Tab labels are German (Dashboard, Kalender, Essensplanung, Hausaufgaben,
  Familie) per CLAUDE.md.
- The Tailwind `colors` map must stay in lock-step with
  `design-system/themes.ts`; both consume the same CSS variable names.
- `bun test` is wired to `jest-expo` (CLAUDE.md only specified the script
  name, not the framework).
- `package.json` `name` is `eltern-flow-ai` (lowercased + hyphenated)
  because npm package names cannot contain spaces; the user-facing app name in
  `app.json` is still `Eltern Flow AI`.

### Out of scope (for later ADRs)

- Supabase client + RLS-protected schema
- Auth + onboarding
- Edamam recipe integration with allergy filter
- Stripe subscriptions
- Real Voice + LLM provider choice
- Push notifications

## ADR-002 — Adopt handoff design system (2026-05-18)

### Status

Accepted. Supersedes parts of ADR-001 (themes, token shape, tab naming).

### Context

The full handoff bundle ([HANDOFF.md](./HANDOFF.md), `design-system/{colors,typography,spacing,themes,components,index}.ts`, [patterns/](../patterns/), [COPY.md](./COPY.md), [ICONS.md](./ICONS.md)) was dropped into the repo and replaces my ad-hoc scaffold tokens. The new tokens are deeper (scaled palettes, semantic theme roles, named text styles, component variant specs) and define a `DS` barrel + `themes` as the single import surface for all screen work.

### Decisions

1. **Tokens come from the handoff bundle, not invented locally.** All UI work imports from `@/design-system` (the `DS` barrel and named exports). The bundle's `*.ts` files are the source of truth — I never edit `colors.ts`, `typography.ts`, `spacing.ts`, `themes.ts`, `components.ts`, or `index.ts`.
2. **Two themes, not three.** `warmLight` / `softDark` / `pastelBlue` is replaced by `light` / `darkTheme`. The third theme variant was a placeholder and is gone.
3. **`design-system/components.ts` is the spec file (lowercase variant tokens).** My React component implementations moved from `design-system/components/` → `design-system/ui/` to avoid the name clash. Imports: `import { Button, Card, Screen, Text } from "@/design-system/ui"`.
4. **CSS variable names match the new theme keys.** `global.css`, `tailwind.config.js`, and `ThemeProvider` all reference `--bg`, `--card`, `--ink`, `--primary`, `--accent`, `--on-mint`, `--primary-soft`, `--line`, etc. The previous `--color-*` namespace is removed.
5. **i18n keys follow `docs/COPY.md`.** `nav.*`, `dash.*`, `auth.*`, `voice.*`, `onb.*`, `cal.*`, `meals.*`, `hw.*`, `child.*`, `set.*`. The German strings in `de.json` are the canonical copy; EN mirrors them.
6. **Tab routes renamed.** `essensplanung.tsx` → `essen.tsx`, `hausaufgaben.tsx` → `aufgaben.tsx`. The matching `app-sections/(tabs)/<name>/<Name>Screen.tsx` were renamed to `EssenScreen` / `AufgabenScreen`. New German labels per `components.tabBar`: Dashboard · Kalender · Essen · Aufgaben · Familie.
7. **Pattern-driven implementation.** Every screen build follows the matching `patterns/<screen>.md`. Foundation pass came first; Login is the first screen.

### Consequences

- CLAUDE.md still lists the old tab names (`Essensplanung`, `Hausaufgaben`). The handoff is the newer source — when these conflict, the handoff wins. CLAUDE.md should be updated by the user (it's their file).
- `app.name` is now `Eltern Flow` (no "AI") per COPY.md, even though HANDOFF.md and the project folder still say "Eltern Flow AI".
- Smoke test rewritten to assert the new theme shape (light/dark roles + DS barrel groups).
- 5 ESLint warnings remain on `design-system/index.ts` (`import/first`) because the handoff file intentionally puts `export *` before internal imports. Left as-is to avoid editing handoff files.

## ADR-003 — Supabase-Anbindung initialisiert (2026-05-28)

### Status

Accepted. Ergänzt ADR-001 (dort als "Out of scope" geführt).

### Context

Bevor Auth, Schema oder Realtime gebaut werden können, braucht das Projekt eine reproduzierbare Grundverdrahtung zu Supabase: ein leeres Cloud-Projekt, eine MCP-Verbindung für Iterations-Workflows, und einen Client der in Expo (iOS/Android/Web) funktioniert. Vorher war `features/supabase/` reiner Placeholder.

### Decisions

1. **Supabase-Projekt manuell im Dashboard angelegt** (eu-central-1, Free Tier). Keine Account-weiten Permissions für den MCP nötig — saubere Trennung.
2. **MCP via Supabases hosted HTTP-Server (`mcp.supabase.com`), project-scoped, read-write.** Konfig in `.mcp.json` (committed) — nur die URL mit `?project_ref=…`, keine Secrets. Authentifizierung läuft per OAuth-Flow (`claude /mcp` → Authenticate); der Token wird vom Claude-CLI verwaltet, nicht im Repo. Hosted statt lokalem `npx @supabase/mcp-server-supabase` gewählt: kein PAT-Management in der Shell, kein lokaler Node-Prozess pro Session, automatische Server-Updates.
3. **Client in `features/supabase/client.ts`.** `createClient` mit AsyncStorage für Session-Persistenz, `react-native-url-polyfill/auto` als Side-Effect-Import (RN hat kein vollständiges `URL`-Global), `detectSessionInUrl: false` (kein Browser-Redirect in RN). Barrel-Export via `features/supabase/index.ts`.
4. **ENV via `EXPO_PUBLIC_*`-Präfix in `.env.local`** (gitignored). Expo SDK 49+ bundlet diese Variablen automatisch in den Client. `.env.example` als committed Vorlage. App.json bleibt unverändert (kein `extra`-Block — `EXPO_PUBLIC_*` reicht). Verwendet wird der **publishable** Key (Supabase-Nachfolger von `anon` — gleiche Eigenschaften, neue Naming-Konvention); der legacy `anon`-Key funktioniert nur noch aus Kompatibilität, neue Projekte sollten direkt `publishable` nutzen. Der `secret` / legacy `service_role` Key landet **nie** im Mobile-Bundle (bypassed RLS).
5. **AsyncStorage statt SecureStore** für die anon-Session. Begründung: anon-JWT ist kein langlebiges Geheimnis (kurze Lebensdauer, refreshed automatisch), und SecureStore hat strenge Größenlimits (2 KB iOS Keychain item) die Supabase-Sessions sprengen können. Re-Evaluierung sobald Service-Role-Tokens oder PII direkt auf dem Gerät persistiert werden.

### Consequences

- Neue Dependencies: `@supabase/supabase-js`, `@react-native-async-storage/async-storage`, `react-native-url-polyfill`.
- Erster Bootstrap-Trigger: Import des Clients wirft hart, wenn ENV fehlt. Bewusst — verhindert dass spätere Auth-Calls mit kryptischen Netzwerk-Fehlern scheitern.
- Folge-ADRs nötig für: Auth-Flow (Email + OAuth?), Schema-Design (aus `sample-data/` ableiten), RLS-Policies, Realtime, Edge Functions, TS-Type-Generation.

### Out of Scope (für spätere ADRs)

- Schema, RLS-Policies, Auth-Flow, Realtime-Subscriptions, Edge Functions, generated TypeScript-Types.

## ADR-004 — DB-Schema für Family-Organizer (2026-05-29)

### Status

Accepted. Implementiert die Spec [docs/superpowers/specs/2026-05-29-supabase-schema-design.md](superpowers/specs/2026-05-29-supabase-schema-design.md).

### Context

Vor diesem ADR war das Supabase-Projekt leer (nur Auth + Client-Verdrahtung aus ADR-003). Auth-Flow, Login-Screen, oder irgendein Datenpfad waren blockiert bis das Kern-Schema steht. Brainstorming-Session hat die Architektur festgelegt; dieser ADR fasst die finalen Entscheidungen zusammen.

### Decisions (Kurzfassung — Details in der Spec)

1. **Login = pro Elternteil ein Auth-Account**, beide Eltern → gleiche `family_id`.
2. **Recurring Events via RRULE-Pattern** (eine Row, Vorkommen zur Laufzeit berechnet), Ausnahmen via `event_exceptions`.
3. **Events vs Tasks getrennt** — Events haben Zeit-Slot, Tasks nur Deadline.
4. **Lookup-Tabellen für Types** mit System-Defaults (`family_id IS NULL`) + Family-Custom.
5. **Reminders als eigene Tabelle** (n:1 zu events/tasks, mehrere Reminders pro Event möglich).
6. **Recipes als globaler Pool** mit `contains_allergens text[]` als source-of-truth für Filter (NICHT `diet_tags`).
7. **Dedup über Hash** (lower(title) + sorted(ingredients)).
8. **i18n via JSONB** für übersetzbare Felder — skalierbar ohne Schema-Migration.
9. **Allergien/Vorlieben** auf parents UND children dupliziert (pragmatisch statt Inheritance-Hierarchie).
10. **Mehrere Meal-Slots pro Tag** (breakfast/lunch/dinner/snack).
11. **RLS via `current_family_id()` Helper-Function**, `SECURITY DEFINER` RPCs nur für Onboarding (`create_family`, `accept_invitation`).

### Consequences

- 12 Tabellen + 2 RPCs + 1 Trigger; alle RLS-protected.
- TypeScript-Types generiert in `features/supabase/database.types.ts`; Client typisiert mit `createClient<Database>()`.
- Folge-Specs benötigt für: Auth-Flow (Login/Onboarding-Screens), gustar.io Edge Function (Cache-Hit + Allergen-Klassifizierung), Push-Notification-Pipeline (pg_cron + Expo Push).

### Out of Scope (für spätere ADRs)

- Realtime-Subscriptions, Cross-Family-Sharing, Soft-Delete, Storage-Bucket für Profilfotos.

## ADR-005 — Supabase Auth + Onboarding (Approach C) (2026-06-01)

### Status

Accepted. Ergänzt ADR-003 (Supabase-Anbindung) und ADR-004 (DB-Schema).

### Context

Supabase Auth, das 5-Step-Onboarding, der Reset-Password-Flow und der Partner-Invite waren als „Out of Scope" in ADR-001 markiert. Mit dem Spec-Doc [docs/superpowers/specs/2026-06-01-supabase-auth-design.md](./superpowers/specs/2026-06-01-supabase-auth-design.md) wurde der Plan dafür festgelegt; diese ADR fixiert die Architektur-Entscheidungen.

### Decisions

1. **Approach C — Incremental Real-Inserts.** Statt eines lokalen Onboarding-Drafts oder eines server-side `family_drafts`-Schemas committed Step 2 direkt via `rpc("create_family", …)`. Steps 3 + 4 sind optionale INSERTs gegen `family_invitations` und `children`. Step 5 ist eine read-only Recap. Begründung: Pattern Step 5 ist ohnehin kein Commit-Punkt, Approach C nutzt die bereits existierenden RPCs, bringt keine neue Migration mit und ist robust gegen App-Crashes.

2. **Strict Email-Confirm.** Supabase-Setting „Confirm Email" eingeschaltet. Zwischen Step 1 (`RegisterScreen` in `(auth)`) und Step 2 (`(onboarding)/2`) liegt der `CheckEmailScreen`, der dem User signalisiert, dass die Mail-Bestätigung pending ist. Deep-Link `elternflow://auth/confirm` verifiziert die OTP und löst über `onAuthStateChange` → `AuthGate` den Übergang zu Onboarding aus.

3. **V1 only Email + Password.** Magic-Link und Social-Logins (Google / Apple) sind als disabled-Buttons sichtbar mit `auth.soon`-Suffix. Reason: jeder Provider bringt eigene Iterationen mit (Cert / Console / Deep-Link-Setup, Apple Sign In ist auf iOS App Store Pflicht sobald irgendein Social-Provider live geht).

4. **Partner-Invite via Share-Sheet, nicht Edge Function.** Step 3 erzeugt eine `family_invitations`-Row (RPC) und öffnet `Share.share` (RN built-in) mit `elternflow://invite/<token>`. Server-Side-Mail ist out-of-scope (eigene Iteration mit Mail-Provider). Race-Condition zwischen zwei Klicks fängt der `FOR UPDATE`-Lock in `accept_invitation` ab; zweite Klick kriegt Postgres-Code `22023` → UI mapped auf `auth.error.linkExpired`.

5. **AuthGate als einziger Routing-Entscheider.** `<AuthGate>` im Root-Layout, gespeist von `useSession()` (Zustand-Store, von `features/calendar/sessionStore.ts` nach `features/auth/session.ts` migriert) und `useCurrentParent()` (TanStack-Query). Die Routing-Logik ist als pure Function `decideRoute(...)` extrahiert und exhaustiv getestet (9 State-Combos). Wichtige Subtlety: AuthGate wirft NICHT aus `(onboarding)` raus, wenn der `parents`-Row mid-flow (Step 2 → Step 3) entsteht — nur Step 5's explizites „Zum Dashboard" verlässt die Gruppe.

6. **AsyncStorage statt SecureStore für die Session.** Übernommen von ADR-003. Re-Evaluierung sobald PII direkt auf dem Gerät persistiert wird.

7. **Sample-Data-Fallback im Kalender entfernt.** AuthGate garantiert eine echte Supabase-Session, bevor `(tabs)` rendert. `features/calendar/sessionStore.ts` ist gelöscht (Move nach `features/auth/session.ts`); `cal.detail.requiresAuth`-Alert in EventDetailScreen entfällt. `features/calendar/sample.ts` bleibt als Smoke-Test-Artifact.

### Consequences

- Patches im Bestand: `app/_layout.tsx` (AuthGate + DeepLink-Init), `app/(tabs)/_layout.tsx` (unverändert, aber die Sample-Fallback-Pfade in `features/calendar/hooks.ts` raus), `app-sections/event/EventDetailScreen.tsx` (`requiresAuth`-Alert raus), `features/calendar/index.ts` (Session-Re-Exports raus), `patterns/onboarding.md` (Step 2 erweitert auf „Familienname + Dein Name + Avatar-Color"; „draft Family server-side" entschärft auf „Step 2 commited direkt"), `app-sections/shared/Icon.tsx` (neue Aliases `user`, `check-square`).
- Neuer Pattern-Doc: [patterns/reset-password.md](../patterns/reset-password.md) (im Spec war kein Reset-Pattern vorhanden).
- Dashboard-Settings nicht via Migration: separate Checkliste in [supabase/SETUP.md](../supabase/SETUP.md).
- Resume-nach-Abbruch-CTA auf Dashboard wurde bewusst nicht V1 — siehe [docs/TODO.md](./TODO.md).
- Neue Test-Infrastruktur: `bunfig.toml` + `bun.test.preload.ts` mockt RN + AsyncStorage + Expo-Router/Linking für Bun-Tests, weil die Module sonst beim Import unter Bun crashen.

## ADR-006 — CI/CD via GitHub Actions (2026-07-21)

### Status

Accepted. Erste CI/CD-Absicherung; ergänzt die bestehende CodeRabbit-Review-Schicht um mechanische Gates.

### Context

Bis dato gab es kein `.github/`-Verzeichnis und keine automatisierten Checks auf PRs — Qualität hing an lokalen Hooks (`lint-staged` pre-commit) und dem CodeRabbit-GitHub-Bot. Für die weitere Entwicklung braucht es reproduzierbare, PR-blockierende Gates. Spec: [docs/superpowers/specs/2026-07-21-ci-cd-github-actions-design.md](./superpowers/specs/2026-07-21-ci-cd-github-actions-design.md).

### Decisions

1. **Drei Workflows, alle `pull_request`-getriggert.** `ci.yml` (Quality + Web-Smoke-Build), `pr-labeler.yml` (Auto-Labels), `dependency-review.yml` (CVE-Gate). Kein `push`-Trigger auf `main` — main verlässt sich auf die PR-Gates davor.
2. **`ci.yml` als ein Job.** Steps in Reihenfolge: `format:check` → `lint` → `typecheck` → `bun test` → `bunx expo export --platform web` (Web-Smoke-Build zuletzt, teuerster Step), alle mit `if: ${{ !cancelled() }}`, sodass ein früher Fehler die späteren nicht verdeckt (volle Signalmenge). Ein Job statt der ursprünglich geplanten zwei parallelen (quality/build) — reine Vereinfachung, spart die duplizierten Setup-Steps. Supabase-Public-Env als Platzhalter im Workflow-`env:` (CI hat kein `.env.local`, der Client-Factory wirft sonst beim Modul-Load). **Typed-Routes-Caveat:** Expos `.expo/types` sind git-ignored und werden in CI nicht erzeugt (`expo export` generiert sie nicht, nur `expo start`), daher laufen type-aware Lint-Regeln in CI ohne die strikte `Href`-Union. Ein `as never`-Cast in `RegisterScreen` war überflüssig (die Route stand längst im `Href`-Union) und wurde entfernt — `no-unnecessary-type-assertion` hatte recht. Künftige `as`-Casts auf typisierten Routen vermeiden; siehe [docs/TODO.md](./TODO.md).
3. **Bun als CI-Runtime, gepinnt auf 1.3.10** + `bun install --frozen-lockfile`. Deckungsgleich mit lokaler Entwicklung, deterministisch.
4. **Labels aus Branch-Namen** via `actions/labeler@v5` mit `head-branch`-Regex (nicht dateipfad-basiert). Volles Conventional-Set (feat/fix/chore/docs/refactor/test). Label-Palette wird einmalig über `scripts/setup-labels.sh` angelegt.
5. **CVE-Schwelle `moderate`** in `dependency-review-action`, kein Lizenz-Gate. Balancepunkt zwischen Sicherheit und Rauschen. Setzt voraus, dass der **Dependency Graph** im Repo aktiviert ist (Settings → Code security and analysis) — bei diesem public Repo war er anfangs aus und musste einmalig manuell eingeschaltet werden (per Token/API nicht setzbar, 403).
6. **Least-Privilege-Permissions und Job-Timeouts** in allen drei Workflows; **Concurrency-Cancel und Dependency-Cache** nur in `ci.yml` (Labeler und Dependency-Review sind kurzlebige Jobs ohne Dependency-Install).

### Consequences

- Neue Dateien: `.github/workflows/{ci,pr-labeler,dependency-review}.yml`, `.github/labeler.yml`, `scripts/setup-labels.sh`.
- CodeRabbit-Verhältnis: CI macht die mechanischen Gates (lint/format/typecheck/test/build/CVE), CodeRabbit das inhaltliche Review. Der lokale CodeRabbit-pre-push-Hook bleibt deaktiviert.
- Follow-ups in [docs/TODO.md](./TODO.md): Actions auf Commit-SHA pinnen, Dependabot für Actions/Deps, Branch-Protection-Rule „Status-Checks required" auf `main` (Repo-Settings).

## ADR-007 — Dependency-Update Expo SDK 54 → 57 (+ Non-Expo-Deps) (2026-07-21)

### Status

Accepted. Hebt die Codebasis von einem 3-Major-SDK-Rückstand auf den aktuellen Stand. Spec: [docs/superpowers/specs/2026-07-21-expo-sdk-57-dependency-update-design.md](./superpowers/specs/2026-07-21-expo-sdk-57-dependency-update-design.md) · Plan: [docs/superpowers/plans/2026-07-21-expo-sdk-57-dependency-update.md](./superpowers/plans/2026-07-21-expo-sdk-57-dependency-update.md).

### Context

Das Projekt lag auf Expo SDK 54 (RN 0.81), während SDK 57 (RN 0.86) das aktuelle Stable war — drei Major-Versionen Rückstand. Zwei Rahmenbedingungen erleichterten den Sprung: der **CNG-Workflow** (`/ios` + `/android` gitignored, via `expo prebuild` regeneriert → kein nativer Code von Hand zu diffen) und dass die **New Architecture bereits aktiv** war. Der Web-Smoke-Build der CI deckt keinen nativen Code ab, daher wurde jede Stufe zusätzlich nativ (iOS + Android) verifiziert.

### Decisions

1. **Stufenweise 54→55→56→57, nie überspringen** (Expo-Empfehlung). Ein Branch (`chore/dependency-updates`), pro SDK-Stufe ein für sich grüner Commit als Rollback-Anker. Versions-Alignment ausschließlich über `bunx expo install --fix` — RN/React/reanimated/worklets/expo-\* nie von Hand pinnen.
2. **Volle Verifikation pro Stufe:** `format:check`/`lint`/`typecheck`/`bun test` + `expo export --platform web` + `expo-doctor` + nativer iOS- **und** Android-Build + manueller Flow-Smoke (Auth, 5 Tabs, Voice-FAB, Kalender, Theme, Plurale).
3. **Toolchain via mise** ([mise.toml](../mise.toml)): node 24 / bun 1.3.10 / **JDK 17**. Der System-Default JDK 26 ist zu neu für die Gradle-8.14.3-Wrapper (`Unsupported class file major version 70`); JDK 17 (RN-kanonisch) macht den Android-Build wieder grün. Zusätzlich **`RCT_USE_PREBUILT_RNCORE=0`** (`[env]`): SDK 55 aktiviert vorkompiliertes RN-Core, aber CocoaPods zog ein stale, versions-mismatchtes Binary (`React-Core-prebuilt 0.81.5` vs `0.83.6` Source → `RCTDevMenuConfiguration` „expected a type"). RN aus Source zu bauen umgeht das (Trade-off: langsamere iOS-Builds).
4. **SDK-bedingte Config-Migrationen:** `newArchEnabled` + `android.edgeToEdgeEnabled` seit SDK 55 aus dem app.json-Schema entfernt (New Arch unbedingt an); `splash` → `expo-splash-screen`-Plugin (SDK 56); TypeScript 6.0 (SDK 56) — `tsconfig.json` auf `paths` ohne `baseUrl` (TS5101) + explizites `types: ["bun-types","jest"]` (TS-6-Default ist `[]`); beim SDK-56-Install kamen über Expos Config-Plugin-Autolinking inerte Plugin-Einträge (`expo-status-bar`/`expo-font`) in die `app.json` — prop-los und damit No-Op, bewusst behalten.
5. **Non-Expo-Deps am Ende, gruppenweise** (eigene Commits): supabase-js 2.110.7, tanstack-query 5.101.4, zustand 5.0.14, date-fns 4.4.0, nativewind 4.2.6, prettier-plugin-tailwindcss 0.8.1; Majors **i18next 26 + react-i18next 17** und **react-native-url-polyfill 4** gebumpt (keine Breaking-Change-Treffer: nur `useTranslation`/`t()`, kein `<Trans>`, `compatibilityJSON: "v4"` bleibt gültig; `/auto`-Import unverändert). **Bewusst nicht angefasst:** `tailwindcss` bleibt v3 (v4 ist ein eigenes Projekt), `@react-native-async-storage/async-storage` ist Expo-managed (exakt 2.2.0).
6. **`test`-Script auf `bun test`** umgebogen (der echte Runner via `bunfig.toml`-Preload) — entkoppelt lokale/CI-Läufe von der jest-expo-Fragilität über die SDK-Bumps; `react-test-renderer` wird pro Stufe exakt an `react` gehalten (nicht Expo-managed).

### Consequences

- **Endstand:** Expo 57.0.7 · React Native 0.86.0 · React 19.2.3 · expo-router 57.0.7 · TypeScript 6.0.3 · NativeWind 4.2.6 · reanimated 4.5.0 / worklets 0.10.0. Alle Stufen nativ (iOS + Android) grün verifiziert.
- **Neue Datei:** [mise.toml](../mise.toml). CLAUDE.md um „Local toolchain (mise)" ergänzt + Tech-Stack auf SDK 57 gezogen.
- **Trade-off:** iOS baut RN aus Source (langsamer) — bewusst gegen den prebuilt-RN-Mismatch eingetauscht.
- **Follow-ups in [docs/TODO.md](./TODO.md):** `@expo/vector-icons` → scoped `@react-native-vector-icons/*` (SDK-56-Deprecation); Tailwind v3 → v4 (eigenes Projekt); `RCT_USE_PREBUILT_RNCORE=0` reaktivieren, sobald ein späteres SDK das prebuilt-RN-Core stabil ausliefert (schnellere iOS-Builds).

---

## ADR-008 — Kalender-V1 abgeschlossen: Reminder, Recurrence-Editor, Multi-Day (2026-07-28)

### Status

Accepted. Schließt die in [docs/TODO.md](./TODO.md) gesammelten Kalender-Lücken aus der Edit/Delete-Iteration (ADR-Vorlauf: [specs/2026-05-29-event-edit-delete-design.md](./superpowers/specs/2026-05-29-event-edit-delete-design.md)).

### Context

Nach der Edit/Delete-Iteration blieben vier Lücken offen: Reminder-Switches ohne Persistenz, keine Recurrence-Bearbeitung im Edit-Form, mehrtägige Termine in beiden Formularen gesperrt, und `rrule_count` über die UI gar nicht setzbar — womit der count-aware Forward-Split in [recurrence.ts](../features/calendar/recurrence.ts) nur theoretisch erreichbar war.

### Decisions

1. **Reminder an die bestehende `reminders`-Tabelle** ([features/calendar/reminders.ts](../features/calendar/reminders.ts)): Die zwei Switches (24 h / 1 h) schreiben `offset_minutes` 1440 bzw. 60. Die Tabelle hängt an `event_id` ohne `occurrence_date`, ein Switch gilt daher **für die ganze Serie** — bewusst kein Schema-Ausbau auf Verdacht. Enable ist ein einzelner `upsert` gegen den neuen Unique-Index `reminders_event_offset_uniq` ([20260728112100_reminders_unique_offset.sql](../supabase/migrations/20260728112100_reminders_unique_offset.sql)) — ein Statement, damit weder Doppel-Taps Zeilen stapeln noch ein Fehlschlag eine aktive Erinnerung halb entfernt zurücklässt. Kein Optimistic-Update — konsistent mit den übrigen Calendar-Mutations (invalidate-and-refetch); ein fehlgeschlagener Read sperrt die Switches statt „alles aus" zu behaupten.
2. **Recurrence-Änderungen laufen immer über die ganze Serie.** Ein neues `RecurrenceChanges` reist getrennt von `EventChanges` durch `applyEditScope`, weil letzteres zugleich das Per-Occurrence-Override-JSON ist, in dem rrule-Spalten keine Bedeutung haben. Liegt eine Rule-Änderung an, entfällt der Scope-Dialog: „nur diesen Termin" ist auf ein neues Wiederholungsmuster nicht sinnvoll beantwortbar. Ein echter Rule-Wechsel löscht zusätzlich **alle** `event_exceptions` des Events — sie sind auf die Occurrence-Daten der alten Regel geschlüsselt und würden sonst fremde Termine canceln. Der Delete läuft **vor** dem `updateMaster`: beide Calls sind nicht-transaktional, und ein Fehlschlag soll die alte Regel samt ihrer passenden Exceptions stehen lassen statt eine neue Regel mit veralteten Exceptions zu hinterlassen (dieselbe Schadensminimierung wie im Forward-Split-Pfad).
3. **Der Editor bleibt verborgen, wenn die gespeicherte Regel außerhalb der fünf V1-Optionen liegt** (`yearly`, `interval > 1`, beliebige Weekday-Sets). `rruleToRecurrence` gibt dafür `null` zurück, statt die Regel auf die nächstgelegene Option zu runden — Rendern des Radios würde sie beim nächsten Speichern still umschreiben. Damit bleibt [patterns/calendar.md](../patterns/calendar.md) („kein iCal-RRULE-Editor") gewahrt und importierte Regeln unbeschädigt.
4. **`rrule_count` als „Endet nach … Terminen"-Feld** in Create _und_ Edit — das macht den bereits implementierten count-aware Forward-Split erstmals über die UI erreichbar. Leeres Feld = unbegrenzt; alles außer einer Ganzzahl ≥ 1 wird als Fehler geflaggt statt still als „unbegrenzt" gespeichert. Ein gesetzter Count nullt `rrule_until` (`events_rrule_count_xor_until`).
5. **Multi-Day über getrennte Start-/End-Datumsfelder** statt eines eigenen Editors. Die Picker-Logik liegt pur und getestet in [features/calendar/dateRange.ts](../features/calendar/dateRange.ts) (Verschieben des Startdatums zieht das Enddatum um dieselbe Tages-Differenz mit), das Picker-Sheet als geteilte Komponente [DateTimePickerSheet](../app-sections/event/DateTimePickerSheet.tsx) — vorher war der Modal-Block in beiden Screens dupliziert.

### Consequences

- `CalendarOccurrence` trägt jetzt ein `rrule`-Objekt (Master-Regel), damit das Edit-Form ohne Zweit-Fetch hydrieren kann.
- `EventOps` wächst um `deleteAllExceptions`; `updateMaster` nimmt ein optionales drittes Argument.
- Neue Catalog-Keys (`cal.edit.fieldStartDate`/`fieldEndDate`/`error.invalidDateRange`/`recurrenceAppliesToAll`, `cal.create.fieldRecurrenceCount`/`recurrenceCountUnlimited`/`error.invalidCount`, `cal.detail.reminderError`); `cal.edit.fieldDate` und `cal.edit.error.multiDay` sind entfallen. Nachtrag in der designer-eigenen [docs/COPY.md](./COPY.md) steht aus → [docs/TODO.md](./TODO.md).
- **Follow-ups in [docs/TODO.md](./TODO.md):** Spanning-Rendering mehrtägiger Termine im Monatsraster, Conflict-Detection über Tagesgrenzen, Reminder-Zustellung (pg_cron + Edge Function), Voice-Add-Flow (weiter an der STT/LLM-Entscheidung).

---

## ADR-009 — Supabase-MCP authentifiziert per Personal Access Token statt OAuth (2026-07-28)

### Status

Accepted. Ersetzt den OAuth-Teil der MCP-Konfiguration aus ADR-004 (Supabase-Anbindung); die Server-URL und der Project-Scope bleiben unverändert.

### Context

Der Supabase-MCP-Server war dauerhaft „not connected". Die Diagnose zeigte: Der Endpoint ist erreichbar (`https://mcp.supabase.com/mcp` → `401`, erwartet) und `.mcp.json` war korrekt. Kaputt war der gespeicherte Credential: Im macOS-Keychain-Eintrag `Claude Code-credentials` lagen zwei `mcpOAuth`-Records für Supabase mit `clientId` + `clientSecret` (die Dynamic Client Registration lief also durch), aber **leerem `accessToken`**, ohne `refreshToken` und ohne `expiresAt` — der Token-Exchange am Localhost-Callback ist nie angekommen. Ein Probe-Request mit dem gespeicherten Token quittiert entsprechend mit `Format is Authorization: Bearer [token]`. Betroffen sind **alle** MCP-OAuth-Einträge der Maschine (Supabase ×2, Stripe, Expo), das Problem ist also der Flow, nicht der Anbieter. Ein Reconnect hilft nicht, weil der halbfertige Record wie ein gültiger aussieht.

### Decisions

1. **PAT-Header statt OAuth.** `.mcp.json` schickt `Authorization: Bearer ${SUPABASE_ACCESS_TOKEN}`; die hosted MCP-Server unterstützen das offiziell als Weg für Clients ohne (funktionierende) Dynamic Client Registration. Deterministisch, headless- und CI-tauglich, kein Browser-Roundtrip.
2. **Der Token bleibt aus dem Repo.** `.mcp.json` enthält nur den Platzhalter und wird weiter committet; der Wert liegt im bereits gitignorierten `.env.local` (`.gitignore: .env*.local`) und ist in `.env.example` dokumentiert.
3. **mise exportiert die Variable** ([mise.toml](../mise.toml) → `[env] _.file = ".env.local"`), weil Claude Code `${…}` aus der Prozess-Umgebung expandiert. mise überspringt eine fehlende Datei still, ein frischer Clone ohne `.env.local` bricht also nicht — nachgemessen, nicht angenommen. Nebeneffekt: Die `EXPO_PUBLIC_*`-Variablen landen ebenfalls in der Shell (unkritisch, sind ohnehin public).
4. **Die kaputten Keychain-Records bleiben vorerst liegen.** Ein konfigurierter Header hat Vorrang, und ein Rewrite des Credential-Blobs würde auch die claude.ai-Session mit anfassen — Aufräumen erst, wenn der PAT-Weg nachweislich damit kollidiert.

### Consequences

- Der PAT hat **Account-Reichweite** (nicht projekt-beschränkt) — schwergewichtiger als ein OAuth-Grant. Wer den Blast-Radius kleiner will, hängt `&read_only=true` an die MCP-URL; das kostet `execute_sql`-Schreibzugriff und `apply_migration`, was bei migrations-getriebenem Schema verkraftbar wäre. Bewusst nicht default gesetzt, um die bestehenden Fähigkeiten nicht stillschweigend zu beschneiden.
- Jeder Entwickler braucht einen eigenen Token aus <https://supabase.com/dashboard/account/tokens>; ohne ihn expandiert der Header leer und der Server bleibt unverbunden (gleiches Symptom wie vorher — deshalb steht der Hinweis in `.env.example`).
- Der OAuth-Flow selbst ist damit **nicht** repariert. Stripe- und Expo-MCP hängen weiter am selben Defekt.

---

## ADR-010 — Formular-Bausteine nach `app-sections/shared/`, Web-Zweig per Plattform-Datei (2026-08-11)

### Status

Accepted. Ergänzt die Kalender-Formularentscheidungen aus [ADR-008](#adr-008--kalender-v1-abgeschlossen-reminder-recurrence-editor-multi-day-2026-07-28), Decision 5 (geteiltes Picker-Sheet), und schließt die Tasks-Reihe ab.

### Context

Die Aufgaben-Formulare brauchen dieselben Bausteine, die bisher unter `app-sections/event/` lagen: Datums-/Zeit-Picker, Personen-Auswahl, Typ-Pills. Ein Import von `app-sections/task/` nach `app-sections/event/` würde zwei Features aneinanderkoppeln, die fachlich nichts teilen. Zusätzlich rendert `@react-native-community/datetimepicker` auf Web gar nicht (`Maximum update depth exceeded`, offener TODO-Eintrag seit der Multi-Day-Iteration) — damit wäre das neue Formular auf Web weder bedienbar noch per `bun run web` prüfbar.

### Decisions

1. **Drei Komponenten wandern nach `app-sections/shared/`.** `DateTimePickerSheet` verliert dabei seine Kalender-Typen und nimmt statt `RangeField`/`DateRange` ein `mode` plus `value`; die Range-Logik (welches Ende wird bearbeitet) bleibt als zwei Zeilen in den beiden Event-Screens, wo sie hingehört. `TypePicker` nimmt fertige `{id,label,color}`-Items entgegen, statt Slug-zu-Farbe und Slug-zu-Label selbst aufzulösen — die Auflösung ist pro Feature verschieden, die Pill-Darstellung nicht. `MemberPicker` zieht unverändert um.
2. **Der Web-Picker ist eine Plattform-Datei, kein `Platform.OS`-Zweig.** `DateTimePickerSheet.web.tsx` rendert `<input type="date">`/`type="time"` in derselben Modal-Hülle; Metro wählt sie automatisch, und das native Modul landet gar nicht erst im Web-Bundle. Der geteilte Props-Typ liegt in `DateTimePickerSheet.types.ts` — ein Import aus `./DateTimePickerSheet` würde auf Web auf die Web-Datei selbst auflösen.
3. **Kein Dringlichkeits- oder Status-Feld im Formular.** Die `tasks`-Tabelle hat für beides keine Spalte: Dringlichkeit wird in `features/tasks/stats.ts` aus `due_date` abgeleitet, Status ist `is_done` und gehört der Zeilen-Checkbox mit ihrer symmetrischen Drei-Spalten-Invariante. Ein Override wie in `patterns/homework.md` angedeutet bräuchte Migration plus zweite Wahrheitsquelle in der Sektionierung — nicht auf Verdacht.
4. **Ein `TaskForm` für beide Screens** statt der Kalender-Duplikation. Bei Terminen unterscheiden sich Create und Edit inhaltlich (Ganztägig-Switch, Kollisionshinweis, Scope-Dialog); bei Aufgaben ist der Feldsatz identisch, und zwei Kopien würden auseinanderdriften.
5. **`useTask` ist ein Selektor auf `useFamilyTasks`,** keine eigene Query. Ein `taskKeys.detail(id)`-Eintrag wäre eine zweite Kopie derselben Zeile, die von keiner der vier Mutations gepatcht würde.
6. **Bestätigung destruktiver Aktionen über `confirmDestructive`, Fehlermeldungen über `showAlert`.** `Alert` ist auf react-native-web für beide Fälle ein No-op — für den Ja/Nein-Dialog ebenso wie für eine reine Hinweis-Nachricht (z. B. eine fehlgeschlagene Löschung); ein Callback dahinter würde auf Web still nie feuern. `confirmDestructive` folgt der Promise-Form von `pickScope`, `showAlert` ist das dismissible Pendant ohne Ja/Nein-Wahl.

### Consequences

- `app-sections/event/{DateTimePickerSheet,TypePicker,MemberPicker}.tsx` existieren nicht mehr; beide Event-Screens importieren aus `@/app-sections/shared`.
- Datums- und Zeitauswahl funktionieren auf Web erstmals — für Aufgaben **und** Kalender. Der entsprechende TODO-Eintrag entfällt.
- Die Typ-Pills bekommen `hitSlop`, um bei 36 px Höhe auf 44 px Trefferfläche zu kommen, ohne die Optik des Handoff-Bundles anzufassen.
- Neue Catalog-Keys (`hw.add`, `hw.notFound`, `hw.create.*`, `hw.edit.*`, `hw.form.*`, `hw.delete.*`, `hw.type.*`, drei neue `hw.error.*`). Nachtrag in der designer-eigenen [docs/COPY.md](./COPY.md) steht aus → [docs/TODO.md](./TODO.md).
- `patterns/homework.md` beschreibt weiterhin kein Formular; die Screens folgen dem Kalender-Formularmuster. Abstimmung mit dem Designer steht aus → [docs/TODO.md](./TODO.md).

---

## ADR-011 — Aufgaben-Filter client-seitig, Überfällig als eigene Sektion (2026-08-12)

### Status

Accepted. Baut auf [ADR-010](#adr-010--formular-bausteine-nach-app-sectionsshared-web-zweig-per-plattform-datei-2026-08-11) auf und ergänzt den Aufgaben-Screen um eine Filter- und Sortier-Iteration.

### Context

Der Aufgaben-Screen zeigte alles, was im Query-Fenster lag, ohne Möglichkeit einzuengen. `useFamilyTasks` lädt alle offenen Aufgaben plus sieben Tage Erledigtes in genau einen Cache-Eintrag. `tasks` hat keine Prioritätsspalte; „Dringlichkeit" ist laut `patterns/homework.md` aus `due_date` abgeleitet.

### Decisions

1. **Gefiltert wird im Cache, nicht in der Query.** Der Filter ist eine reine Funktion (`features/tasks/filter.ts`) über die bereits geladenen Zeilen. Ein Filter im Query-Key hätte pro Chip-Tap einen Roundtrip gekostet, die Cache-Einträge vervielfacht und jede Mutation gezwungen, statt eines Eintrags alle Varianten zu patchen. Ein Hybrid (Status server-seitig) wurde verworfen, weil er zwei Orte schafft, an denen „was ist sichtbar" definiert ist.
2. **Die Fälligkeits-Chips sind überlappende Fenster, keine disjunkten Eimer.** `today` und `week` schließen Überfälliges ein, exakt wie die gleichnamigen Stat-Kacheln in `computeTaskStats`. Damit wird die Chip-Reihe zum Drilldown der Stat-Leiste, statt eine zweite Zählweise danebenzustellen. Das Prädikat liest nur `due_date`, unabhängig von `is_done`, damit auch „Erledigt + Diese Woche" definiert ist.
3. **Überfällige Aufgaben bekommen eine eigene Sektion, auch ungefiltert.** `groupTasksByDue` teilt offene Aufgaben jetzt in `overdue`, `today` und `upcoming`. Konsequenz: die Kachel sagt „3 Heute fällig", während die Liste „Überfällig 2" und „Heute fällig 1" zeigt. Bewusst in Kauf genommen — die Kachel zählt, was heute zu tun ist, die Sektionen erklären, warum. Die Alternative, die Überschrift nur bei aktivem Filter umzubenennen, hätte sie von einer Beschreibung des Inhalts zu einer Funktion des UI-Zustands gemacht. `TaskRow`s `urgent: boolean` wurde dafür zu `urgency: "none" | "today" | "overdue"`; beide dringenden Zustände tönen die Card `warning`, weil `Card`s `TintTone` kein `danger` kennt und `design-system/` Handoff-Bundle ist. Spiegelbildlich rendert `AufgabenScreen` die Sektion „Zuletzt erledigt" (`doneRecent`), sobald irgendein Filter aktiv ist, nicht nur unter dem Status-Filter „Erledigt" — sonst könnte eine vom Filter durchgelassene Zeile (z. B. Status „Alle" + Fälligkeit „Überfällig" auf eine gestern erledigte überfällige Aufgabe) in `doneRecent` landen und dort verschwinden, während der Screen „Keine Treffer" meldet. Im ungefilterten Default-Zustand bleibt die Sektion weiterhin weg, damit die Standardansicht nicht um eine Woche Historie wächst.
4. **`due_time` ist der Dringlichkeits-Tiebreaker.** Sortiert wird `due_date` asc → `due_time` asc (NULL ans Ende) → Titel → `id`. Ohne Prioritätsspalte ist „bis 8 Uhr abgeben ist dringender als irgendwann heute" die Bedeutung, die „dann Dringlichkeit" tragen kann. Nebeneffekt: die Reihenfolge bei gleichem Datum ist erstmals deterministisch. Die `id` schließt die Kette ab: ohne sie gäbe der Comparator bei gleichem Termin und gleichem Titel `0` zurück, und die stabile `Array.sort` übernähme die Reihenfolge der Query — die bei Gleichstand nicht festgelegt ist, zwei gleichnamige Aufgaben könnten also zwischen zwei Refetches die Plätze tauschen. Eine echte `tasks.priority`-Spalte (Migration, zwei Formularfelder, Types-Regen) wäre eine eigene Iteration und ohne Nutzersignal spekulativ.
5. **Der Filter lebt in einem Zustand-Store ohne `persist`.** Er überlebt Tab-Wechsel und den Weg ins Formular, wird beim App-Start zurückgesetzt. `useState` im Screen wäre nicht isoliert testbar; `zustand/middleware`-`persist` führt Hydration-Handling und einen Web-Zweig neu im Repo ein — und ein vor einer Woche gesetzter Kind-Filter würde eine unvollständige Liste zeigen, ohne dass erkennbar wäre, warum.

### Consequences

- `patterns/homework.md` kennt weder die Filterleiste noch mehr als drei Sektionen, und die zwölf neuen `hw.*`-Keys fehlen in `docs/COPY.md` — beides als Designer-Abstimmung in `docs/TODO.md`.
- `useTasksByChild` bleibt ungenutzt: ein Kind-_Filter_ ersetzt keine Kind-_Gruppierung_.

---

## ADR-012 — Context7-MCP im Projekt-Scope, API-Key optional (2026-08-13)

### Status

Accepted. Ergänzt [ADR-009](#adr-009--supabase-mcp-authentifiziert-per-personal-access-token-statt-oauth-2026-07-28) um einen zweiten MCP-Server; ersetzt keine Entscheidung daraus.

### Context

Der Stack ist an mehreren Stellen jünger als jedes Trainingswissen: Expo SDK 57 + Router 57, RN 0.86, React 19.2, TypeScript ~6.0, NativeWind v4, Reanimated v4 + Worklets. Genau dort entstehen die teuren Fehler — erfundene APIs, Migrationen auf eine Major-Version, die es so nie gab, Babel-Plugin-Reihenfolgen aus der Vorgänger-SDK. Context7 (Upstash) zieht Doku und Code-Beispiele versionsspezifisch aus den Quell-Repos und stellt sie über zwei Tools bereit: `resolve-library-id` und `query-docs`.

### Decisions

1. **Projekt-Scope in `.mcp.json`, nicht User-Scope.** Der Nutzen hängt am Stack dieses Repos, und der eingecheckte Eintrag gilt für jeden, der klont — genau wie beim Supabase-Server. Ein `claude mcp add --scope user` hätte den Server an die Maschine statt an das Projekt gebunden und wäre in keinem Review sichtbar. `enableAllProjectMcpServers: true` in `.claude/settings.local.json` ist dabei lokal und pro Entwickler; der Eintrag selbst trägt keine Freigabe.
2. **Hosted HTTP-Transport (`mcp.context7.com/mcp`), kein lokales `npx @upstash/context7-mcp`.** Ein stdio-Server bräuchte eine Node-Runtime neben der mise-Pinnung und einen weiteren Prozess pro Session. Der HTTP-Server ist derselbe Bautyp wie der Supabase-Eintrag — eine URL, ein optionaler Header.
3. **Der API-Key ist optional, mit `:-`-Default.** `"Authorization": "${CONTEXT7_API_KEY:-}"` expandiert bei nicht gesetzter Variable zu einem leeren Header; verifiziert, dass Context7 darauf mit `200` und vollständiger Tool-Liste antwortet (anonymes Rate-Limit). Ohne den Default würde eine fehlende Variable die Expansion scheitern lassen — für einen Server, der auch anonym nutzbar ist, wäre das ein selbstgebauter Ausfall. Unterschied zu ADR-009: der Supabase-Token ist Pflicht (kein anonymer Modus), deshalb steht dort kein Default.
4. **Kein `Bearer `-Präfix im Header-Template.** Context7 nimmt den rohen Key entgegen; das Präfix ins Template zu schreiben, würde bei leerer Variable ein `Authorization: Bearer ` senden — ein Header, der wie ein kaputter Token aussieht statt wie „keiner".
5. **Der Key liegt in `.env.local`, nicht in `~/.zshrc`.** Damit gilt dieselbe Kette wie für `SUPABASE_ACCESS_TOKEN` (mise `[env] _.file` → Shell → `.mcp.json`-Expansion), und es gibt genau einen Ort für Projekt-Secrets. Der Upstream-Plugin-README empfiehlt die Shell-RC-Variante; die würde den Key global setzen und aus dem `.env.example`-Vertrag herausfallen.

### Consequences

- Zwei neue Tools (`resolve-library-id`, `query-docs`) sind nach Claude-Code-Neustart verfügbar. Bis dahin bleibt die Session ohne sie — MCP-Server werden beim Start verbunden, nicht bei Config-Änderung.
- Ohne Key teilen sich alle Entwickler das Anonym-Kontingent. Wenn Doku-Abfragen anfangen zu limitieren, ist der Fix ein Key pro Entwickler in `.env.local` — keine Config-Änderung.
- `.mcp.json` ist damit nicht mehr Supabase-only; die Server-Tabelle in `CLAUDE.md` ist ab jetzt die Übersicht.
- Der als optional deklarierte `CONTEXT7_API_KEY` ist der erste Eintrag in `.env.example`, dessen Leerlassen ein gültiger Endzustand ist — der Kommentar dort sagt das explizit, damit ihn niemand als vergessene Konfiguration liest.

---

## ADR-013 — Renovate als gehostete App, Expo-Kompatibilität bleibt bei `expo install --fix` (2026-08-13)

### Status

Accepted. Löst den Dependabot-Follow-up aus [ADR-006](#adr-006--cicd-via-github-actions-2026-07-21)s Consequences ab — Renovate übernimmt dessen Scope (GitHub-Actions- und npm/Bun-Updates); ADR-006 bleibt darüber hinaus unverändert gültig.

### Context

Dependency-Updates liefen bisher vollständig manuell. Zwei Eigenschaften des Repos machen ein naiv konfiguriertes Renovate gefährlich statt hilfreich:

1. **Rund die Hälfte der Deps wird von Expo SDK 57 bestimmt, nicht von npm-latest.** `react-native 0.86.0` steht in der `package.json`, weil SDK 57 es so will. Ein Bump auf 0.87 ist kein Update, sondern ein Bruch — und die CI fängt ihn nicht, weil sie nur einen Web-Export baut, keinen Native-Build.
2. **`bun 1.3.10` steht mehrfach** (`mise.toml` und als `bun-version:`-Input in allen `.github/workflows/*.yml`), und der JDK-Pin auf 17 ist eine bewusste Entscheidung gegen neuere JDKs (Gradle 8.14.3 läuft nur auf JDK ≤ 24).

Renovate kennt die Expo-Kompatibilitätsmatrix nicht; sie liegt in `bundledNativeModules.json` im installierten `expo`-Paket und wird nur von `expo install --fix` gelesen.

### Decisions

1. **Gehostete Mend-App statt self-hosted Action.** Das Repo ist public, die App damit kostenlos: kein PAT als Secret, keine Actions-Minuten, kein Renovate-Image zu pflegen. Der einzige relevante Nachteil — kein Zugriff auf private Registries — trifft dieses Projekt nicht. Die Konsequenz prägt Entscheidung 3: `postUpgradeTasks` wird von `allowedCommands` gegated, und das ist eine **self-hosted-only Admin-Option**. Renovate kann in dieser Variante nicht selbst `expo install --fix` ausführen.
2. **Expo-verwaltete Pakete laufen `rangeStrategy: "in-range-only"` (Regel 3), mit einer paketbezogenen Ausnahme für `expo` selbst (Regel 4) — nicht auf einer Blocklist.** Renovate darf für die Expo-Gruppe nur Updates bauen, die die bereits in `package.json` stehende Range erfüllen: `~57.0.7` bekommt `57.0.9`, aber nie `58.x`; exakt gepinnte Pakete wie `react-native 0.86.0` bewegen sich gar nicht. Der Vorteil gegenüber einer Paketliste ist, dass Expo die Sicherheitsgrenze bereits selbst in die `package.json` geschrieben hat — die Regel bleibt korrekt, wenn das Projekt auf SDK 58 geht, ohne dass jemand eine Liste nachpflegt. Der Renovate-Validator verbietet aber, `rangeStrategy` und `matchUpdateTypes` in derselben Regel zu kombinieren (`rangeStrategy` wird ausgewertet, bevor der Update-Type feststeht — Renovate wüsste sonst nicht, wonach es überhaupt sucht). Ohne eine eigene Regel für `expo` würde Regel 3 einen Out-of-Range-Sprung (58.x, aber auch schon einen Minor wie 57.1.0 gegen `~57.0.7`) komplett verwerfen, bevor die Gate-Regel (Decision 3) ihn je zu Gesicht bekäme — der SDK-Sprung würde also nie gemeldet. Regel 4 setzt deshalb nur für `expo` `rangeStrategy: "update-lockfile"`, was sich für In-Range-Updates wie `in-range-only` verhält, für Out-of-Range aber auf `replace` zurückfällt und die Version tatsächlich in `package.json` vorschlägt — sichtbar für die Gate-Regel. Ein zweiter, unter Bun folgenreicher Punkt: „übernehmen" heißt hier **keinen** eigenen Lockfile-only-PR pro Paket. Renovates bun-Manager liest — anders als der npm-Manager — keine `lockedVersion` aus der Lockfile, sondern extrahiert nur `package.json`; ein In-Range-Patch wie `~57.0.7` → `57.0.9` taucht deshalb gar nicht als Einzel-Update auf. Aktuell gehalten werden diese Pakete stattdessen ausschließlich über die wöchentliche, automergte `lockFileMaintenance`. Preis der ganzen Regel: die exakt gepinnten Pakete bewegen sich ausschließlich über `expo install --fix`. Das ist gewollt, denn genau dort bricht ein eigenmächtiger Bump den ungeprüften Native-Build.
3. **Erkennung bei Renovate, Auflösung bei Expo.** Renovate meldet einen SDK-Sprung im Dependency Dashboard und öffnet — erst nach Checkbox (`dependencyDashboardApproval`) — einen PR, der **nur** das Paket `expo` hebt (Regel 6, `matchUpdateTypes: ["major", "minor"]`). `expo-sdk-sync.yml` triggert auf genau diesen PR (Guard: Autor `renovate[bot]`, Label `expo-sdk`, kein Fork), läuft `expo install --fix` und pusht das Ergebnis in denselben Branch. Damit kommt `react-native` genau dann dran, wenn Expo es zulässt. Die Regel matcht bewusst **auch** `minor`, nicht nur `major`: Regel 4s `update-lockfile` fällt nicht nur für einen SDK-Major (58.x) auf `replace` zurück, sondern für jedes Out-of-Range-Update — und bei der Tilde-Range `~57.0.7` ist ein Minor-Bump (z. B. `57.1.0`) per Definition immer out-of-range. Ohne `minor` in der Liste würde so ein Update `package.json` umschreiben, aber ohne `expo-sdk`-Label und ohne Dashboard-Freigabe — `expo-sdk-sync.yml` würde dafür nie feuern, ein halb migrierter Zustand könnte gemergt werden. Die verworfene Alternative — alle Expo-Pakete in einen gemeinsamen Major-Gruppen-PR — sieht gleichwertig aus, hätte aber jedes Paket auf npm-latest gehoben: steht `react-native 0.88` auf npm, während Expo 58 auf `0.87` festlegt, entsteht ein falscher PR.
4. **Automerge nur für devDependencies (minor+patch), GitHub-Actions und Lockfile-Maintenance.** Alles andere — prod-Deps, sämtliche Majors, alles Expo-nahe an den `package.json`-Ranges, die Toolchain — geht durch ein menschliches Review. Weil das Ruleset `main protection` ein Approval verlangt und Renovate sich nicht selbst approven kann, muss die App als Bypass-Actor eingetragen werden; `automergeStrategy: "rebase"` folgt aus `allowed_merge_methods` und `required_linear_history`. Ausdrücklich **nicht** gewählt wurde ein Auto-Approve-Workflow: der hätte das Ruleset formal intakt gelassen und die Review-Pflicht auf demselben Weg ausgehebelt, nur verdeckter. Ausnahme von „alles Expo-nahe geht durch Review": die _installierte_ Version jedes Expo-verwalteten Pakets mit Tilde-Range rückt über die automergte `lockFileMaintenance` (Decision 2) ohne menschlichen Blick in-range nach — akzeptiert, weil Expos eigener Semver-Vertrag genau diese In-Range-Bewegungen bereits abdeckt und die Sicherheitsgrenze (die Range selbst) unangetastet bleibt.
5. **Ein `customManagers`-Eintrag koppelt `bun-version:` in allen `.github/workflows/*.yml` an `mise.toml`.** Renovates `github-actions`-Manager fasst nur `uses:`-Zeilen an, keine `with:`-Inputs — ohne diesen Manager driftet `local == CI` beim ersten Bun-Update auseinander. Alle Fundstellen laufen über `matchDepNames: ["bun"]` (Regel 8) in einen gemeinsamen PR.
6. **`java` ist für Renovate deaktiviert (Regel 7).** Ohne diese Regel schlägt Renovate JDK 21/25 vor und öffnet genau den `Unsupported class file major version`-Bruch, den der Kommentar in `mise.toml` beschreibt.

### Consequences

- Die Config hat acht `packageRules`, nicht sieben wie ursprünglich geplant — Decision 2 brauchte eine zusätzliche, paketbezogene Regel, weil der Validator `rangeStrategy` und `matchUpdateTypes` nicht in derselben Regel erlaubt. Die Reihenfolge ist Teil der Semantik: spätere Regeln überschreiben frühere. Regel 3 (Expo, in-range) steht nach Regel 1 (devDeps), damit `jest-expo`, `eslint-config-expo`, `@types/react` und `react-test-renderer` ohne Automerge in der Expo-Gruppe landen; Regel 5 nimmt `react-native-calendars` und `react-native-url-polyfill` wieder aus Regel 3 heraus, die deren `/^react-native-/`-Regex fälschlich mitfängt. Wer Regeln umsortiert, ändert Verhalten.
- Der Sync-Push in `expo-sdk-sync.yml` läuft mit `GITHUB_TOKEN` und triggert daher keine neuen Workflow-Runs. Nach dem Sync-Commit ist der PR einmal zu schließen und wieder zu öffnen, damit die Gates über den vollständigen Diff laufen. Dieselbe Eigenschaft verhindert eine Endlosschleife aus Push → `synchronize` → Workflow → Push.
- Der Bypass-Actor senkt den Schutz von `main`: Renovate darf ohne Review mergen. Gemildert durch den engen Automerge-Umfang, dadurch dass Renovate den Branch-Status vor dem Merge selbst prüft, und dadurch, dass der CI-Job als Required Status Check nachgetragen wird — bis dahin blockte im Ruleset **kein** Status-Check einen Merge.
- `typescript` fällt bewusst nicht unter die Expo-Regel. Minor-Bumps werden automatisch gemergt, sobald `bun run typecheck` in der CI grün ist.
- Dependabot wird nicht parallel betrieben. `dependency-review.yml` bleibt bestehen und gated künftig auch Renovate-PRs.
- `.github/labeler.yml` bleibt unberührt: Renovate setzt seine Labels selbst, und `renovate/*`-Branches matchen keine der `head-branch`-Regeln. Zwei Label-Mechanismen auf denselben PRs wären eine Quelle stiller Konflikte.
- Der Config-Validator-Aufruf (`renovate-validate.yml`) erzwingt mit `renovate@latest` eine frische npx-Auflösung, statt ein bare `--package renovate` einen zwischengespeicherten Cache-Treffer wiederverwenden zu lassen — Letzteres zog während der Umsetzung lokal einen `renovate@37.440.7` von Juli 2024 und meldete einen korrekten Config-Wert fälschlich als ungültig. `@latest` ist dabei kein Versions-Pin: lokale Läufe und CI können weiterhin unterschiedliche Renovate-Versionen auflösen, nur eben keine veraltete aus einem stehengebliebenen Cache-Eintrag.

---

## ADR-014 — Allergen-Filter: EU-14-Vokabular, vierwertiges Urteil, Regelwerk als geteiltes TS-Modul (2026-08-14)

### Status

Accepted. Ergänzt [ADR-004](#adr-004--db-schema-für-family-organizer-2026-05-29) um das Allergen-Vokabular und löst Decision 5c dort nicht ab, sondern füllt sie aus: `contains_allergens` bleibt Source-of-Truth, bekommt hier aber erstmals eine definierte Code-Menge und einen Umgang mit dem Fall, dass sie leer ist.

### Context

`patterns/meals.md` formuliert die Regel absolut: „Never propose a meal containing an active allergy for any family member." Umgesetzt war davon nichts. Drei Befunde standen der naheliegenden Lösung — Schnittmenge zwischen `children.allergies` und `recipes.contains_allergens` — im Weg:

1. **`families.allergies` existiert nicht.** Allergien liegen auf `children` **und** `parents`, beide `text[]`.
2. **Die beiden Vokabulare decken sich nur bei `milk`.** Die App persistiert `peanuts | milk | eggs | gluten | soy | nuts`, der Migrations-Kommentar zu `contains_allergens` nennt Rezept-Codes wie `milk, egg, wheat`. `eggs ≠ egg`, `gluten ≠ wheat` — ein direkter Vergleich schlüge still fehl, und ein eiallergisches Kind bekäme Ei-Rezepte angezeigt.
3. **Niemand befüllt `contains_allergens`.** Die im Migrations-Kommentar beschriebene Klassifizierungs-Edge-Function existiert nicht, die Spalte hat `default '{}'`. Ein Filter, der nur die Spalte liest, gäbe für jedes importierte Rezept „sicher" zurück.

Befund 3 ist der folgenreiche: er macht aus einer Mapping-Aufgabe eine Klassifizierungsaufgabe.

### Decisions

1. **Vokabular auf die 14 EU-Pflichtallergene (VO 1169/2011 Anhang II), geschlossen, kein Freitext.** Die sechs Bestands-Keys sind eine echte Teilmenge und behalten ihre Schreibweise — anders als beim Backfill von 2026-06-04 ist das kein Datenmigrations-Fall, sondern eine reine Erweiterung um acht Keys. Freitext wurde verworfen, weil er genau dort ansetzt, wo Matching still scheitert: ein getipptes „Nüsse aller Art" findet keine Regel, und ein nicht gefundener Treffer ist ein False Negative. Das geschlossene Vokabular ist der Grund, warum das Regelwerk vollständig testbar ist. Preis: Exoten wie Fructose, Histamin oder Nickel bleiben unabbildbar.
2. **Das Regelwerk lebt als reines TS-Modul in `features/meals/allergens/`, ohne React- und ohne Supabase-Import.** Verworfen wurden eine Postgres-Funktion (Begriffslisten in SQL zu pflegen ist zäh, die Zutaten liegen als `jsonb`, und die Regeln wären im `bun test`-Runner nicht prüfbar — bei einem Sicherheitsfeature das entscheidende Gegenargument) und LLM-Klassifizierung als _alleinige_ Quelle (nicht deterministisch, also nicht testbar; kostet pro Rezept; der LLM-Provider ist laut CLAUDE.md nicht gewählt). Die spätere Edge Function importiert dieselbe Datei und wird damit zusätzliche Quelle für den `declared`-Kanal, nicht Ersatz: das deterministische Regelwerk bleibt Gegenprobe und Sicherheitsnetz.
3. **Vier Zustände statt Boolean: `safe` / `unsafe` (deklariert) / `caution` (aus Zutaten erschlossen) / `unverified`.** Ein Boolean kann „keine Allergene" nicht von „wir wissen es nicht" unterscheiden — beides wäre `true`. Die tragende Regel: **eine leere Deklaration wird nie zu `safe`**, sondern zu `unverified`. Die Heuristik kann Anwesenheit belegen, niemals Abwesenheit. Dasselbe gilt für eine Deklaration mit einem **unbekannten Code**: er könnte in einem fremden Vokabular genau das gesuchte Allergen benennen, also blockiert auch er `safe`. Die eine Ausnahme ist der ausdrückliche Marker `NO_ALLERGENS_CODE` (`'none'`) — er benennt kein Allergen, gilt aber als verstanden und macht damit „geprüft, nichts gefunden" überhaupt erst ausdrückbar. Gegenregel gegen Rauschen: eine Familie ohne hinterlegte Allergien bekommt immer `safe`, sonst stünde bei ihr überall „nicht geprüft". Und solange die Allergien der Familie noch laden oder ihre Abfrage fehlschlug, urteilt der Screen `unverified` statt `safe` — ein leeres `keys` sieht für das Urteil sonst aus wie „keine Allergien", und jedes Rezept blitzte unmarkiert auf, bevor es rot wird.
4. **Matching nach Sprache: Substring für deutsche Terme, Wortgrenze für kurze und englische.** Deutsch schreibt Komposita zusammen — `weizen` muss „Vollkornweizenmehl" finden, `hafer` muss „Haferflocken" finden. Pauschales Substring-Matching ist aber gefährlich: `ei` trifft **Reis** und **Weizen**, das englische `nut` trifft „nutmeg" und „coconut". Ergänzt um Negativlisten je Key, die drei Fallen entschärfen, die während der Umsetzung real auftraten: **Buchweizen** enthält `weizen`, ist aber glutenfrei; **Schweinefleisch** enthält `wein` und hätte Sulfite gemeldet; **Kokos-** und **Muskatnuss** sind keine Schalenfrüchte im Sinne der Kennzeichnung. Ein bloßer Term `mehl` wurde gestrichen — er hätte über „Mandelmehl", „Reismehl", „Maismehl" fast jedes Rezept als glutenhaltig markiert und die Kennzeichnung entwertet.
5. **Der Negations-Guard wirkt pro Term-Vorkommen, nicht pro Key.** Ein Key trifft, sobald mindestens ein nicht-negiertes Vorkommen übrig bleibt. Folge, und der Grund für diese Konstruktion: **`laktosefrei` hebt `milk` nicht auf.** Laktosefrei heißt gespaltener Milchzucker, nicht entferntes Milcheiweiß — ein milchallergisches Kind kann das nicht essen, ein laktoseintolerantes schon. Das Schema trennt beides bereits in `allergies` und `intolerances`; ein naiver `frei`-Guard hätte aus einer Sicherheits- eine Gesundheitslücke gemacht. Die Negation hebt außerdem nur den getroffenen Key auf: veganer Käse aus Cashews bleibt ein `nuts`-Treffer.
6. **Gefiltert wird clientseitig; `RecipeFilter.excludeAllergens` bleibt ungenutzt.** Serverseitiges Filtern über `not(…, "ov", …)` entfernte die Zeilen, statt sie auszugrauen — der Nutzer könnte „existiert nicht" nicht von „wurde gefiltert" unterscheiden. Nebeneffekt: die ohnehin nicht indexierbare negierte Overlap-Bedingung entfällt.
7. **Über allem: im Zweifel melden.** Ein False Positive kostet einen überflüssigen Hinweis, ein False Negative kostet mehr.

### Consequences

- **Die Begriffslisten sind ein lebender Korpus, kein fertiges Artefakt.** Sie decken den Startbestand ab und brauchen Nachschärfung an echten gustar.io-Daten. Jeder neue Term braucht einen Testfall, jeder False Positive einen `exclude`-Eintrag. Der Vollständigkeitstest bricht, sobald ein Key ohne Term oder ohne i18n-Label dasteht.
- **`unverified` dominiert, bis ein Klassifizierer läuft.** Das ist der bewusst gewählte, ehrliche Preis von Decision 3 — nicht ein Übergangsschaden, sondern die korrekte Aussage über die Datenlage.
- **Ein geprüftes Rezept ohne Fund hat keine saubere Ausdrucksform.** Ein Klassifizierer, der nichts findet, schreibt `{}` — ununterscheidbar von „nie klassifiziert". Überbrückt mit dem ausdrücklichen Marker `NO_ALLERGENS_CODE` (`'none'`): er benennt kein Allergen und trifft nie, zählt aber als bekannter Code und erlaubt damit `safe`. Sauber wäre eine eigene Spalte `allergens_classified_at timestamptz` — dann trüge der Zeitstempel „wurde geprüft" und das Array nur noch „das wurde gefunden". Bewusst nicht mitten in der Umsetzung nachgezogen, weil es `database.types.ts`, `JudgeableRecipe` und die Tests berührt; vermerkt in `docs/TODO.md`.
- **Die Chip-Reihe in Onboarding und Kinderprofil wird sichtbar dichter** (6 → 14 Optionen). Beide Screens brauchten keine Code-Änderung — sie mappen über `ALLERGY_KEYS`, das jetzt auf `ALLERGEN_KEYS` re-exportiert. `patterns/onboarding.md` und `patterns/child-profile.md` beschreiben noch sechs; mit dem Designer abzustimmen.
- **`intolerances` bleibt ungelesen.** Unverträglichkeiten sind medizinisch etwas anderes als Allergien — der Laktose-Fall in Decision 5 zeigt, dass die beiden Achsen nicht dasselbe Urteilsmodell teilen können.
- `features/children/allergies.ts` ist zur Re-Export-Schicht geworden; `AllergyKey` bleibt als Alias auf `AllergenKey` bestehen, damit die bestehenden Importpfade unverändert weiterlaufen.

## ADR-015 — Renovate: Expos Versionshoheit deckt beide Vorgabe-Kanäle ab (2026-08-14)

### Status

Accepted. Zwei verschiedene Verhältnisse zu [ADR-013](#adr-013--renovate-als-gehostete-app-expo-kompatibilität-bleibt-bei-expo-install---fix-2026-08-13), die nicht vermischt werden dürfen:

- **Korrektur der Umsetzung** von Decision 2. „Expo-verwaltete Pakete laufen `rangeStrategy: in-range-only`" gilt unverändert weiter — nur die Paketliste, die diese Absicht durchsetzen sollte, war unvollständig. Betrifft `@react-native-async-storage/async-storage`, `jest` und `@types/jest`.
- **Supersession** der ADR-013-Consequence „`typescript` fällt bewusst nicht unter die Expo-Regel. Minor-Bumps werden automatisch gemergt, sobald `bun run typecheck` in der CI grün ist." Für `typescript` gilt ab hier das Gegenteil: es steht in Regel 3, läuft `in-range-only` und wird nicht mehr automergt. ADR-013 bleibt unverändert stehen; diese Aussage dort ist ab 2026-08-14 überholt.

### Context

Am 2026-08-14 standen sieben Renovate-PRs offen. Drei davon wollten Pakete anheben, deren Version Expo SDK 57 ausdrücklich vorschreibt:

| PR  | Paket                                       | Vorschlag                                    | SDK 57 schreibt vor   |
| --- | ------------------------------------------- | -------------------------------------------- | --------------------- |
| #80 | `@react-native-async-storage/async-storage` | `2.2.0` → `3.1.1`                            | `2.2.0`               |
| #84 | `typescript`                                | `~6.0.3` → `~7.0.0`                          | `~6.0.3`              |
| #85 | `jest` / `@types/jest`                      | `~29.7.0` → `~30.4.0` / `29.5.14` → `30.0.0` | `~29.7.0` / `29.5.14` |

Alle drei waren in CI grün — was nichts beweist: `ci.yml` endet beim Web-Export, und `expo-doctor` läuft nur in `expo-sdk-sync.yml`, das mangels `expo-sdk`-Label korrekt übersprungen wurde. Bei async-storage v3 wäre der ungeprüfte Teil der größte gewesen: ein Native-Rewrite mit vendored `SharedAsyncStorage.xcframework` auf iOS, Room + KSP auf Android und umbenanntem TurboModule (`RNCAsyncStorage` → `RNAsyncStorage`).

Zwei getrennte Ursachen, beide in derselben Liste (Regel 3, `matchPackageNames`):

1. **Ein Scope-Muster traf nicht.** Gelistet waren `/^@react-native\//` und `/^@react-native-community\//`. Der Scope `@react-native-async-storage/` passt auf keines von beiden — nach `native` steht ein `-`, kein `/`. Das Paket lief dadurch komplett ungeregelt.
2. **Ein ganzer Vorgabe-Kanal fehlte.** Die Annahme hinter der Liste war, Expos Vorgaben stünden in `bundledNativeModules.json`. Das ist nur die Hälfte: die Toolchain — `jest`, `@types/jest`, `typescript`, `metro`, `babel-preset-expo` — liegt in `relatedPackages` der Versions-API. Diese Pakete tragen kein Expo-Namensmuster und fallen deshalb durch jedes Regex.

### Decisions

1. **Beide Kanäle sind normativ, und der Kommentar in `renovate.json5` benennt sie samt Abruf-URL.** `bundledNativeModules.json` (bzw. `api.expo.dev/v2/sdks/<version>/native-modules`) für Native-Module, `relatedPackages` aus `api.expo.dev/v2/versions/latest` für die Toolchain. Ohne diese Notiz sieht `typescript` in einer Liste namens „Expo-SDK-verwaltete Pakete" wie ein Versehen aus und wird beim nächsten Aufräumen gestrichen — die Lücke käme zurück. `bunx expo install --check` ist die schnellste Gegenprobe, weil es gegen genau diese beiden Quellen prüft.
2. **Die Scope-Muster werden zu `/^@react-native[-\/]/` zusammengezogen, statt den fehlenden Scope einzeln nachzutragen.** Ein Einzeleintrag hätte den konkreten PR erledigt und die Fehlerklasse gelassen: jeder künftige `@react-native-*`-Scope wäre erneut still durchgefallen. Breit fassen und Fehltreffer über Regel 5 herausnehmen ist außerdem exakt das Muster, das `/^react-native-/` hier bereits nutzt — die Config bekommt damit eine Konvention statt zwei.
3. **`jest`, `@types/jest` und `typescript` stehen namentlich in Regel 3.** Kein Muster kann sie fassen. Weil Regel 3 nach Regel 1 (devDeps, Automerge) steht, gewinnt sie — die drei landen ohne Automerge in der Expo-Gruppe, wie `jest-expo` und `@types/react` vorher schon.
4. **`typescript` wird bewusst gegen ADR-013 in die Expo-Regel gezogen.** ADR-013 hatte es ausgenommen mit der Begründung, ein grüner `bun run typecheck` gate den Bump ausreichend ab. Das Argument trägt nicht weit genug: `typecheck` prüft, ob **unser** Code unter der neuen TS-Version kompiliert, nicht, ob `jest-expo`, `babel-preset-expo` und die Expo-Typdefinitionen es tun — und genau die schreibt Expo mit `~6.0.3` fest. Ein automergter Minor hätte die `package.json`-Range auf `~6.1.0` gehoben und damit die Grenze verschoben, die Expo gesetzt hat; das ist dieselbe Klasse stiller Drift, die diese ADR sonst schließt. Der Preis ist real und wird hier ausdrücklich in Kauf genommen: eine neue TS-Minor-Version steht erst zur Verfügung, wenn ein SDK sie vorschreibt. Wer das anders gewichtet, nimmt `typescript` aus Regel 3 heraus — dann gilt wieder ADR-013s Fassung, und diese Decision ist die Stelle, an der die Abwägung steht.
5. **`react-test-renderer` bleibt in der Liste, obwohl SDK 57 es nicht mehr vorschreibt** (React 19 hat es deprecated; es steht in keinem der beiden Kanäle). Streichen würde es unter Regel 1 stellen und damit automergefähig machen — für ein Paket, das im Repo nirgends importiert wird und ohnehin schon direkte Dependency von `jest-expo` ist, wäre das mehr Bewegung statt weniger. Der Eintrag friert einen exakten Pin ein und kostet nichts. Aufräumen gehört an die Entscheidung über `@testing-library/react-native` (siehe `docs/TODO.md`), nicht hierher.

### Consequences

- **Die drei PRs schließt Renovate beim nächsten Lauf selbst.** `in-range-only` verwirft Out-of-Range-Updates vollständig, statt sie vorzuschlagen — sie werden nicht neu erzeugt. Manuelles Schließen ist unnötig und wäre sogar schlechter: ein per Hand geschlossener Renovate-PR gilt als dauerhaftes Ignore und würde einen später legitimen Bump ebenfalls unterdrücken.
- **Diese vier Pakete bewegen sich ab jetzt nur noch über `expo install --fix` bzw. `lockFileMaintenance`.** Für `typescript ~6.0.3` und `jest ~29.7.0` heißt das: Patches fließen in-range über die wöchentliche Lockfile-Pflege, ein Sprung auf TS 7 oder Jest 30 kommt erst mit dem SDK, das ihn vorschreibt. Das ist der bewusste Preis — dieselbe Logik wie bei `react-native` in ADR-013.
- **Die Liste bleibt wartungsbedürftig, und zwar bei jedem SDK-Sprung.** `relatedPackages` ist SDK-versioniert; SDK 58 kann Pakete aufnehmen oder entlassen. Der Abgleich gehört damit in die Nacharbeit von `expo-sdk-sync.yml` — vermerkt in `docs/TODO.md`.
- **Grüne CI bleibt für Native-Pakete ein schwaches Signal.** Diese ADR schließt die Lücke bei der Auswahl, nicht bei der Prüfung: ein Native-Bump, der es doch bis in einen PR schafft, wird von `format/lint/typecheck/test/web-export` weiterhin nicht bemerkt. Ein `expo-doctor`-Schritt auf jedem Dependency-PR wäre die eigentliche Absicherung — offen in `docs/TODO.md`.

## ADR-016 — Native-Build-Gate auf jedem PR, auf GitHub-Runnern statt EAS (2026-08-14)

### Status

Accepted. **Keine Supersession.** [ADR-013](#adr-013--renovate-als-gehostete-app-expo-kompatibilität-bleibt-bei-expo-install---fix-2026-08-13) (Decision 1) und [ADR-015](#adr-015--renovate-expos-versionshoheit-deckt-beide-vorgabe-kanäle-ab-2026-08-14) (letzte Consequence) haben diese Lücke jeweils benannt und offengelassen; beide Aussagen bleiben inhaltlich unverändert richtig. Diese ADR schließt sie — und geht über den dort vorgeschlagenen `expo-doctor`-Schritt hinaus, der nur Versionen vergleicht, statt zu bauen.

Zwei Faktenkorrekturen in `CLAUDE.md` und `mise.toml` gehören dazu (siehe Consequences). Die älteren ADRs bleiben dabei bewusst unangetastet: ihre Zahlen waren zum Zeitpunkt der Entscheidung korrekt.

### Context

`ci.yml` endete beim Web-Export. Das Repo hat diese Grenze zweimal protokolliert und zweimal nicht geschlossen — ADR-013 Decision 1 („die CI fängt ihn nicht, weil sie nur einen Web-Export baut, keinen Native-Build") und ADR-015 („Alle drei waren in CI grün — was nichts beweist"). Bei `@react-native-async-storage/async-storage` v3 wäre der ungeprüfte Anteil ein Native-Rewrite gewesen: vendored `SharedAsyncStorage.xcframework` auf iOS, Room + KSP auf Android, umbenanntes TurboModule. Nichts davon ist an einem Web-Bundle sichtbar.

Zwei Randbedingungen machen den Zuschnitt aus:

1. **Das Projekt fährt CNG** — `/ios` und `/android` sind gitignored. CI hat also kein Native-Projekt zum Bauen, sondern muss es mit `expo prebuild` erst erzeugen. Das ist kein Nachteil, sondern prüft den Config-Plugin-Pfad gleich mit.
2. **Das Repo ist öffentlich.** GitHub-Standard-Runner sind damit kostenlos und unbegrenzt — einschließlich macOS, für das private Repos den 10×-Multiplikator zahlen. Der übliche Kostenvergleich „macOS-CI ist teuer, nimm EAS" gilt hier nicht.

### Decisions

1. **Voller Compile beider Plattformen, blockierend auf jedem PR.** Verworfen wurden: nur `prebuild` + Dependency-Auflösung (findet Config-Plugin- und Versionskonflikte, aber keinen einzigen Compile-Fehler — genau die Klasse, die ADR-015 motiviert hat), Android-only (die iOS-Seite ist die mit der Vorgeschichte, siehe `RCT_USE_PREBUILT_RNCORE`), und Pfad-Filter auf Dependency-Dateien (fängt den Renovate-Fall, aber nicht handgeschriebenen Code, der ein Native-Modul neu importiert). Der Preis ist ausdrücklich in Kauf genommen und real: **jeder** PR wartet auf den iOS-Job, auch ein reiner Copy-Fix.

2. **GitHub-Runner statt EAS Build — als Gate.** EAS Free umfasst 15 iOS + 15 Android Builds pro Monat bei harter Obergrenze, **1 Concurrency** und einer Low-Priority-Queue, die regelmäßig 90+ Minuten wartet, bevor der Build startet. Auf ein blockierendes Per-PR-Gate übersetzt: 15 Pushes im Monat, iOS und Android nacheinander statt parallel, ~2 Stunden bis zur Rückmeldung — und das Kontingent wäre für echte Release-Builds aufgebraucht. Gate-tauglich würde das erst der Production-Plan zu $199/Monat. **EAS bleibt trotzdem vorgesehen, nur für die andere Hälfte:** Credential-Verwaltung, signierte Artefakte, TestFlight, Store-Submit. Dafür passen 15+15 im Monat genau, weil niemand 15 Releases im Monat schneidet. Die Trennlinie ist damit **Korrektheitsprüfung → GitHub, Auslieferung → EAS**, nicht „entweder/oder".

3. **Drei Jobs, parallel, ohne `needs:` untereinander.** Da Runner-Minuten gratis sind, ist Wartezeit die einzige Währung: `max()` statt `sum()`. Ein `needs: bundle` hätte drei Minuten Fail-Fast erkauft und dafür im Erfolgsfall — dem Normalfall — dieselben drei Minuten auf jeden PR addiert.

4. **Der `bundle`-Job ist eine eigenständige Prüfung, kein Vorlauf.** Er baut das **native** Metro-Bundle, das sonst nirgends entsteht. Der Web-Export löst `DateTimePickerSheet.web.tsx` auf; das native Geschwister `DateTimePickerSheet.tsx` ([ADR-010](#adr-010--formular-bausteine-nach-app-sectionsshared-web-zweig-per-plattform-datei-2026-08-11)) wird von ihm nie kompiliert. Die beiden Compile-Jobs schließen die Lücke ebenfalls nicht, weil Debug-Varianten JS gar nicht bundeln, sondern zur Laufzeit von Metro laden. Heute ist es genau eine Datei — die Plattform-Datei ist aber ein etabliertes Muster dieses Repos, und die Prüfung kostet drei Minuten auf Linux.

5. **Die Toolchain kommt aus `mise.toml` (via `jdx/mise-action@v4`), und beide Pins werden zusätzlich explizit geprüft.** Eine zweite Kopie der Pins in YAML hätte gedriftet: `mise.toml` ist das Dokument, das der Entwickler-Shell die JDK-Version vorgibt, und ein künftiger Wechsel auf JDK 21 muss CI mitnehmen. Der Assertion-Schritt ist trotzdem nötig, weil beide Fehlerbilder nach einem Projektfehler aussehen statt nach Toolchain-Drift: ein falsches JDK meldet `Unsupported class file major version`, und ein nicht durchgereichtes `RCT_USE_PREBUILT_RNCORE` fällt **still** auf `1` zurück. Letzteres ist der gefährlichere Fall — `ios/Podfile` Zeile 19 leitet den Wert per `||=` aus einem `Podfile.properties.json`-Key ab, den dieses Projekt nicht setzt; ohne die Variable baut CI also gegen vorkompiliertes RN-Core, während jede Entwicklermaschine aus dem Quellcode baut. `ci.yml` bleibt unverändert bei `oven-sh/setup-bun` — es braucht weder JDK noch die iOS-Variable, und ein laufender grüner Workflow wird nicht ohne Anlass umgebaut.

6. **iOS baut unsigniert für den Simulator (`CODE_SIGNING_ALLOWED=NO`).** Damit braucht das Gate kein Zertifikat, kein Provisioning-Profil, kein einziges GitHub-Secret und keinen Expo-Account. Die gestellte Frage ist „kompiliert das Projekt", nicht „ist das installierbar" — Letzteres ist Decision 2s EAS-Hälfte. Nebeneffekt: der Workflow läuft unverändert auf Forks, weil er auf nichts Geheimes zugreift.

7. **Kein ccache — zwei Anläufe, beide messbar wirkungslos, Konfiguration wieder entfernt.** Die ursprüngliche Fassung dieser Decision hieß „ccache ist Voraussetzung, nicht Optimierung" und behauptete, `USE_CCACHE=1` drücke den From-Source-Build „in den ~15-Minuten-Bereich". Das war eine **ungeprüfte Schätzung**, und drei Läufe haben sie widerlegt (Messwerte in den Consequences). Was bleibt, ist die Erkenntnis, warum es nicht trug: RNs Wrapper (`react-native/scripts/xcode/ccache-clang.sh`) endet auf `exec $CCACHE_BINARY clang "$@"`. Erreicht `CCACHE_BINARY` den Compiler-Prozess nicht, degradiert die Zeile **still** zu plain clang — der Build wird grün, und nichts wird gecacht. Genau das ist passiert, in beiden Varianten (Step-`env:` und zusätzlich als `xcodebuild`-Build-Setting): `ccache --show-stats` meldete keine einzige „Cacheable call", `/tmp/ccache` und `~/Library/Caches/ccache` blieben beide leer. **Die Konfiguration ist deshalb entfernt statt „vorsichtshalber" stehengelassen** — `brew install ccache`, ein Cache-Step, drei Umgebungsvariablen, zwei Build-Settings und der Statistik-Step, zusammen rund 50 Zeilen. Toter Code, der wie eine Optimierung aussieht, ist schlechter als gar keine: er lädt dazu ein, die Laufzeit für „schon optimiert" zu halten. Wer es erneut versucht, **belegt zuerst, dass `CCACHE_BINARY` beim Compiler ankommt**, und baut erst danach die Cache-Steps drumherum.

8. **`--build-cache` bei Android bleibt, obwohl sein Nutzen unbewiesen ist.** Gradles Build-Cache ist per Default aus; ohne das Flag konserviert der `~/.gradle/caches`-Step nur heruntergeladene Dependencies, nicht kompilierte Ausgaben — und der teure Teil liegt in `android/build`, das `prebuild --clean` jeden Lauf löscht. Das lokale Cache-Verzeichnis (`~/.gradle/caches/build-cache-1`) fällt unter den bestehenden Cache-Step, das Flag kostet also eine Zeile und keine zusätzliche Konfiguration. Anders als bei ccache ist die Wirkung hier **unbewiesen, nicht widerlegt**; ein wirkungsloses Flag richtet keinen Schaden an, während eine 50-zeilige wirkungslose Apparatur es tut. Gedämpfte Erwartung: `externalNativeBuild`-Tasks (CMake/NDK) sind grundsätzlich nicht cachebar und dürften bei RN 0.86 mit New Architecture den Großteil ausmachen.

### Consequences

- **`mise.toml` ist ab jetzt CI-relevant.** Wer dort einen Pin ändert, ändert das Verhalten von `native-build.yml` mit. Das ist der Zweck, verdient aber den Hinweis im Datei-Kopf, der dort jetzt steht. Renovates Ausnahme für `java` ([ADR-013](#adr-013--renovate-als-gehostete-app-expo-kompatibilität-bleibt-bei-expo-install---fix-2026-08-13)) wird damit noch wichtiger, nicht weniger.
- **Die neuen Checks müssen einmalig von Hand in die Branch-Protection.** Ein Workflow wird nicht dadurch zum Required Check, dass er existiert. Bis das eingetragen ist, ist das Gate ein Vorschlag.
- **Zwei Faktenkorrekturen in den Ist-Zustands-Dokumenten.** `CLAUDE.md` und `mise.toml` nannten den Gradle-Wrapper `8.14.3` mit „läuft nur auf JDK ≤ 24"; das SDK-57-Template liefert `9.3.1`, das auf JDK 17–25 läuft (JDK 26 braucht Gradle 9.4+). Die **Schlussfolgerung** hielt — der Maschinen-Default 26 scheitert weiterhin, der 17er-Pin bleibt richtig —, nur die Zahlen waren aus der Zeit vor dem SDK-Sprung. Ebenso stand dort Bun `1.3.10`, während `mise.toml`, `ci.yml` und `expo-sdk-sync.yml` längst `1.3.14` pinnen. Und das `CLAUDE.md`-Zitat des Podfiles (`ENV['RCT_USE_PREBUILT_RNCORE'] ||= '1'`) unterschlug den Ternär und damit den zweiten, eincheckbaren Kanal. **ADR-006, ADR-007 und ADR-013 behalten ihre Zahlen** — sie waren zum Entscheidungszeitpunkt korrekt, und ein Decision-Log ist kein Ist-Zustands-Dokument.
- **`jdx/mise-action` ist eine neue Action-Abhängigkeit.** Sie fällt unter Renovates Automerge-Regel für GitHub-Actions (ADR-013) und bleibt damit ohne Handarbeit aktuell.
- **Was weiterhin ungeprüft bleibt:** dass die App _startet_ (kein Simulator-/Emulator-Lauf), dass ein Release-Build durchgeht (Debug ≠ Release: kein Minify, kein ProGuard/R8, kein gebündeltes JS), dass ein signiertes Artefakt entsteht, und dass sie auf echter Hardware läuft. Das Gate beweist „kompiliert", nicht „funktioniert". Die nächste sinnvolle Stufe wäre ein Smoke-Start im Simulator; sie steht in `docs/TODO.md`, nicht hier.
- **Der iOS-Job bestimmt die PR-Dauer.** Wenn das im Alltag stört, ist der erste Hebel nicht, den Job zu entfernen, sondern ihn auf Pfad-Filter umzustellen (die in Decision 1 verworfene Variante) — dann ist bewusst zu entscheiden, welche Änderungsklassen ungeprüft durchlaufen dürfen.
- **Gemessene Laufzeiten (PR #92, drei Läufe):**

  | Job     | `05c6b1d` (kalt) | `c29052f` | `91e03f1` (Cache-„Fixes") |
  | ------- | ---------------- | --------- | ------------------------- |
  | iOS     | 37m42s           | 36m30s    | 30m12s                    |
  | Android | 17m47s           | 19m10s    | 16m35s                    |
  | Metro   | 1m49s            | 1m46s     | 1m15s                     |

  **Diese Zahlen belegen keine Verbesserung.** Im dritten Lauf wurde auch der Metro-Job 29 % schneller — an dem nichts geändert wurde und der weder ccache noch Gradle-Cache berührt. Das ist der Maßstab für Runner-Varianz in diesem Repo, und vor diesem Hintergrund sind iOS' 17 % und Androids 14 % nicht den Änderungen zuzuschreiben. Wer künftig Cache-Arbeit bewertet, braucht **mehrere Läufe pro Variante** oder eine unveränderte Kontrollgröße wie den Metro-Job — ein einzelner Vorher/Nachher-Vergleich trägt hier nicht.

- **Der ccache-Fehlschlag war zweimal als Erfolg getarnt.** Erst meldete der Statistik-Step „Cache size (GB): 0.0 / 1.0" — vollkommen korrekt für `/tmp/ccache` und dabei irreführend, weil er verschwieg, dass anderswo hätte geschrieben werden können. Nach dem Erweitern auf beide Kandidatenverzeichnisse war die Antwort eindeutig: **beide leer, null „Cacheable calls"**. Die Lehre ist allgemeiner als ccache: eine Diagnose, die nur den erwarteten Ort prüft, bestätigt die eigene Annahme statt sie zu testen. Der Build war in allen Fällen grün — ein stiller Fallback auf plain clang bricht nichts, er kostet nur Zeit.

- **Damit ist ~30–37 Minuten der reale Preis dieses Gates**, und Decision 1 ist die Stelle, an der er verhandelt wird. Wenn das im Alltag stört, ist der Hebel der Pfad-Filter — nicht weitere Cache-Versuche. Zwei Anläufe haben dort nichts gebracht, und beide kosteten pro Iteration einen vollen CI-Lauf.

---

## ADR-017 — Vierter Slot-Tab im Essen-Tab, bewusste Abweichung von `patterns/meals.md` V1 (2026-08-25)

### Status

Accepted. **Keine Supersession.** [ADR-014](#adr-014--allergen-filter-eu-14-vokabular-vierwertiges-urteil-regelwerk-als-geteiltes-ts-modul-2026-08-14) bleibt unberührt — es geht hier um Slots, nicht um Allergene.

Die Entscheidung weicht von einem Dokument des Handoff-Bundles ab und wurde deshalb ausdrücklich freigegeben, statt still umgesetzt. `patterns/meals.md` selbst bleibt **unangetastet**: es gehört dem Designer, und CLAUDE.md erlaubt Claude nicht, es zu ändern. Die Divergenz zwischen Pattern (drei Tabs) und Implementierung (vier) ist stattdessen in [docs/TODO.md](./TODO.md) vermerkt und dort vom Designer nachzuziehen — oder zurückzudrehen.

### Context

Das `meal_slot_enum` der Migration führt vier Slots: `breakfast`, `lunch`, `dinner`, `snack`. `groupByDay` legt bewusst alle vier in jeden der sieben Tage. `patterns/meals.md` V1 spezifiziert dagegen genau drei Tabs — „Abendessen · Mittag · Frühstück".

Solange der Essen-Tab auf Sample-Daten lief, war das kein Konflikt, sondern eine offene Frage: der Layer führte `snack` mit, nichts schrieb ihn, niemand vermisste ihn. `docs/TODO.md` hielt sie unter „`snack` hat im Screen keinen Platz" mit dem Zusatz „Beim Screen-Wiring mit dem Designer klären".

Mit dem echten Wochenraster wurde daraus ein Konflikt. `useMealPlans` lädt `snack` mit, `groupByDay` legt ihn in jeden Tag, und kein Tab zeigte ihn: ein `snack`-Eintrag wäre **geladen, aber unsichtbar** — und Unsichtbarkeit ist an der Oberfläche nicht von „nicht geplant" zu unterscheiden. Ein Nutzer, der nichts sieht, schließt nicht auf einen fehlenden Tab, sondern auf eine leere Woche.

Heute ist der Fall unerreichbar, weil der Meals-Layer rein lesend ist — der einzige Zugriff auf `meal_plan_entries` ist ein `select`. Er wird erreichbar, sobald die Mutationen kommen oder der KI-Planer die Woche füllt, und dann still.

### Decisions

1. **Der Essen-Tab rendert vier Slot-Tabs**, `snack` hinten angehängt: Abendessen · Mittag · Frühstück · Snack. Die Reihenfolge der ersten drei bleibt die des Patterns.

2. **`patterns/meals.md` bleibt unverändert.** Ein Handoff-Dokument aus der Implementierung heraus umzuschreiben, würde die Eigentumsgrenze aus CLAUDE.md auflösen — auch dann, wenn die Änderung inhaltlich richtig wäre. Die Nachführung ist eine Aufgabe für den Designer und steht als solche in `docs/TODO.md`.

3. **Copy: „Snack" in beiden Sprachen** (`meals.tabs.snack`). Das deutsche „Zwischenmahlzeit" wäre die reinere Übersetzung, aber klinisch statt warm — und mit 16 Zeichen in einer Leiste, die sich jetzt vier Labels teilt, praktisch nicht zu setzen. Auch dieser Key fehlt noch in der designer-eigenen `docs/COPY.md`.

4. **Nicht gewählt: `snack` an der Persistenzgrenze herausfiltern.** Der zweite Vorschlag aus dem Review scheiterte nicht an der Freigabe, sondern an der Sachlage — es gibt keine Schreibgrenze, an der zu filtern wäre. `MealPlanDay.slots` ist über `meal_slot_enum` typisiert, und die noch fehlenden Mutationen brauchen den Slot. Das Problem war nie, dass `snack` in den Daten liegt, sondern dass die UI ihn verschwieg.

### Consequences

- **Die Slot-Leiste wird eng.** Vier Labels teilen sich die Zeile, die vorher drei trug; „Abendessen" ist mit 11-px-Caption das längste. Gegenmaßnahmen: `px-1` statt `px-2`, `numberOfLines={1}` gegen den Umbruch in eine zweite Zeile (der die Höhen der Nachbarn mitzöge) und `adjustsFontSizeToFit`. **Am Gerät ungeprüft** — auf iOS skaliert `adjustsFontSizeToFit` zuverlässig, unter Android ist die Unterstützung dünner. Wenn die Leiste kippt, ist die nächste Stufe eine horizontal scrollbare Chip-Reihe, und das ist wieder eine Designer-Entscheidung.

- **`snack` ist erreichbar, aber nie voreingestellt.** Der Startwert kommt aus `slotForTime`, dessen Rückgabetyp `snack` ausschließt — die Behaviour-Rule des Patterns („vor 11 Frühstück, 11–15 Mittag, sonst Abendessen") kennt ihn nicht. Das ist richtig so: eine Tageszeit, zu der „Snack" die naheliegende Antwort ist, gibt es nicht. Der Tab wird also nur durch Tippen aktiv.

- **Die 44×44-Regel bleibt gewahrt.** `minHeight: 44` liegt auf dem `Pressable`, nicht auf dem Text; die schmalere Innenabstände ändern die Höhe nicht.

- **Der Rückweg ist billig.** Fällt die Designer-Entscheidung gegen den vierten Tab, ist es ein Eintrag in `SLOT_TABS` und ein Copy-Key — plus die Frage, was dann mit geschriebenen `snack`-Zeilen geschieht. Diese Frage ist mit dieser ADR nicht beantwortet, sondern nur vertagt: sie wird fällig, wenn die Mutationen kommen.

## ADR-018 — Der Meal-Hero zeigt den Wochenplan, nicht einen KI-Vorschlag: warnen statt verstecken, Alternative deterministisch (2026-08-25)

### Status

Accepted. **Keine Supersession.** [ADR-014](#adr-014--allergen-filter-eu-14-vokabular-vierwertiges-urteil-regelwerk-als-geteiltes-ts-modul-2026-08-14) bleibt die Quelle des Urteilsmodells; diese ADR fügt ihm den ersten Verbraucher hinzu, der auf ein Urteil hin **handelt**, statt es nur anzuzeigen.

### Context

Der „Was essen wir heute?"-Hero des Dashboards lief als letzte Fläche des Screens auf Sample-Daten (`mealPick` — „Spaghetti mit Tomatensauce", Emoji `🍝`, Begründung „Ben liebt Nudeln · keine Allergien · 20 Min."). `useTodaysMeal` lag seit der Meals-Iteration fertig daneben und hatte keinen Aufrufer.

Drei Dinge standen der bloßen Verdrahtung im Weg:

- **Das Badge behauptete eine Auswahl.** „Passt perfekt zu deiner Familie" (`dash.meal.badge`) ist die Ansage eines KI-Vorschlags. Was `useTodaysMeal` liefert, ist dagegen die Zeile, die eine Familie selbst in ihren Wochenplan geschrieben hat. Dieselbe Beobachtung hatte die Rezept-Detailansicht bereits zum Entfernen desselben Keys geführt (`docs/TODO.md`).
- **Die Header-Aktion „Neu" (`dash.meal.refresh`) hatte nie einen Handler.** Sie meint „anderer Vorschlag" und setzt damit einen Vorschlagsmechanismus voraus, den es nicht gibt.
- **`patterns/meals.md` verlangt „Never propose a meal containing an active allergy".** Ein Wochenplan-Eintrag ist aber kein Vorschlag: er steht schon da, und er kann ein Familien-Allergen enthalten, weil ihn niemand gegen die Allergien geprüft hat.

Dazu kommt eine harte Grenze: der Meals-Layer ist rein lesend (`docs/TODO.md`). Es gibt keine Mutation, die eine geplante Mahlzeit austauschen könnte.

### Decisions

1. **Der Hero zeigt den Slot der aktuellen Uhrzeit — inklusive Frühstück.** `useTodaysMeal` wird unverändert übernommen, samt seiner Timer- und `AppState`-Nachführung an den Slot-Grenzen (11:00 · 15:00 · Mitternacht). Die naheliegende Verengung auf „nur Mittag/Abend" hätte eine zweite Slot-Regel neben `slotForTime` aufgemacht und die Frühstückszeile des Wochenplans auf dem Dashboard unsichtbar gemacht — genau der Fehler, den [ADR-017](#adr-017--vierter-slot-tab-im-essen-tab-bewusste-abweichung-von-patternsmealsmd-v1-2026-08-25) für `snack` vermieden hat.

2. **Das KI-Badge weicht dem Slot-Label, „Neu" der Aktion „Alle ansehen".** Die Karte trägt jetzt `meals.tabs.{breakfast,lunch,dinner}` mit Besteck- statt Sparkles-Icon, der Section-Header `action.seeAll` mit Ziel `/essen`. `dash.meal.badge`, `dash.meal.reasonExample` und `dash.meal.refresh` entfallen ersatzlos aus beiden Katalogen: Sie beschreiben eine Fläche, die es so nicht mehr gibt, und ein Key ohne Aufrufer ist Copy, die niemand pflegt. Kommt der KI-Picker (V2/V3 des Patterns), kommen sie mit ihm zurück — dann an einen echten Vorschlag gebunden.

3. **Warnen, nicht verstecken.** Trifft die geplante Mahlzeit ein Familien-Allergen, zeigt die Karte sie trotzdem — mit `AllergenBadge` und der Ansage aus `recipeA11yLabel`, identisch zu Wochenraster und Rezept-Browser. Eine geplante Mahlzeit zu unterschlagen, wäre an der Oberfläche nicht von „nichts geplant" zu unterscheiden, und der Nutzer verlöre genau die Information, wegen der er handeln müsste.

4. **Die Alternative wird nur bei `unsafe` und `caution` angeboten und nur aus `safe`-Kandidaten gezogen.** `pickAlternative` filtert über `isRecipeSafeForFamily` — der schmale Boolean, den ADR-014 ausdrücklich für „die KI-Vorschlagslogik" vorgesehen hat und der bis hierher aufruferlos war. `unverified` fällt damit als Kandidat heraus: Wer wegen eines Allergen-Treffers ausweicht, darf nicht auf einem ungeprüften Rezept landen — die Heuristik kann Anwesenheit belegen, nie Abwesenheit. Aus demselben Grund löst ein `unverified`-Urteil auch keinen Vorschlag aus: daraus einen Wechsel abzuleiten hieße, ein Urteil zu behaupten, das nicht gefällt wurde.

5. **Die Auswahl ist geseedet, nicht zufällig.** `pickAlternative` hasht `<Kalendertag>-<Slot>` (FNV-1a) und indiziert damit die nach `id` sortierte Kandidatenliste. `Math.random` zeigte bei jedem Re-Render des Dashboards ein anderes Gericht; die Sortierung vor dem Zugriff hält den Vorschlag außerdem stabil, wenn `fetchRecipes` seine Zeilen in anderer Reihenfolge liefert. Der Vorschlag steht damit für die Dauer der Mahlzeit fest und wechselt an derselben Grenze, an der auch der Slot wechselt.

6. **Der Vorschlag verlinkt, er ersetzt nicht.** „Anderer Vorschlag" öffnet `/recipe/[id]` der Alternative. Ohne `meal_plan_entries`-Mutation wäre ein Button, der den Plan zu ändern verspricht, tote UI — dieselbe Begründung, mit der die Rezept-Detailansicht ihren „Zum Essensplan hinzufügen"-Button bis heute nicht hat.

7. **Lade- und Fehlerfall rendern nichts.** Die Leer-Karte („Noch nichts geplant") ist eine Aussage über den Wochenplan und darf nicht fallen, bevor die Antwort da ist — dieselbe Zurückhaltung, die die Terminliste darüber schon übt.

### Consequences

- **Der Rezept-Pool wird nur bei einem Treffer geladen.** `useMealAlternative` trägt ein `enabled`-Tor; ohne Allergen-Treffer stellt das Dashboard keine zusätzliche Abfrage. Der Query-Key ist derselbe, den der Rezept-Browser bei leerer Suche benutzt (`mealKeys.recipes(normalizeRecipeFilter({}))`) — wer vorher im Essen-Tab war, bekommt den Vorschlag ohne Netzaufruf. Der Preis: der Pool ist auf `DEFAULT_RECIPE_LIMIT` (50) begrenzt, die Alternative wird also aus den 50 jüngsten Rezepten gezogen, nicht aus allen.

- **Drei Bausteine sind nach `app-sections/shared/` gewandert:** `AllergenBadge`, `recipeA11yLabel` und der Platzhalter-Emoji (`MEAL_PLACEHOLDER_EMOJI`, vorher zweimal als `FALLBACK_EMOJI` dupliziert). Der Auslöser ist die Richtung der Abhängigkeit: ohne den Umzug importierte der Dashboard-Ordner aus dem Essen-Tab.

- **`features/sample-data` verliert `mealPick` und `MealPick`.** Das Dashboard liest damit alles außer `familyName` und `tomorrowPrep` aus echten Zeilen.

- **`docs/COPY.md` wurde nachgezogen**, obwohl es dem Designer gehört: Drei Keys sind entfallen, drei neue (`dash.meal.empty.*`) dazugekommen, und die englische Fassung von `dash.meal.question` wurde von „What's for dinner today?“ auf „What are we eating today?“ neutralisiert — der Header steht jetzt über Frühstück, Mittag und Abendessen, die deutsche Fassung war bereits neutral (CodeRabbit-Finding). Begründung: Ein Copy-Deck, das Keys führt, die es nicht mehr gibt, ist schlechter als eines, das nachgeführt wurde. Die deutschen Fassungen sind von uns formuliert und gehören gegengelesen.

- **Der Vorschlag bleibt ein Notausgang, kein Planer.** Er kennt weder Vorlieben noch Abneigungen, weder Zubereitungsdauer noch Vorrat — nur „sicher für diese Familie". Der Meal-Picker aus V2/V3 des Patterns bleibt offen und muss, wenn er kommt, `isRecipeSafeForFamily` mitbenutzen statt die Regel ein drittes Mal zu formulieren.

---

## ADR-019 — „Morgen vorbereiten" zeigt Aufgaben und Termine von morgen, nicht abgeleitete Handlungen (2026-08-25)

### Status

Accepted. Keine Supersession. Ergänzt [ADR-018](#adr-018--der-meal-hero-zeigt-den-wochenplan-nicht-einen-ki-vorschlag-warnen-statt-verstecken-alternative-deterministisch-2026-08-25) um die letzte Sample-Data-Fläche des Dashboards.

### Context

Die „Morgen vorbereiten"-Karte war die letzte Fläche des Dashboards auf Mock-Daten (`tomorrowPrep` — „Schwimmsachen für Mia einpacken", „Geschenk für Lisas Geburtstag (Sa.)", „Leo: Englisch-Vokabeln üben"). Beide Datenquellen lagen bereits verdrahtet daneben: `useFamilyTasks` lädt ohnehin alle offenen Aufgaben, `useFamilyEvents(today)` deckt den Monat ±7 Tage ab und enthält morgen damit immer.

Der Verdrahtung standen drei Dinge im Weg:

- **`patterns/dashboard.md` beschreibt etwas anderes, als sich bauen lässt.** Dort steht „actionable items the AI extracted from tomorrow's events (pack swim kit, prep lunchbox, etc.)" — eine Ableitung, die vom Termin „Schwimmen" auf die Handlung „Schwimmsachen einpacken" schließt. Genau das ist der Mock. Der LLM-Provider dafür ist nicht gewählt (`CLAUDE.md`, „Deferred to later iterations").
- **Die Karte hat eine Quelle mehr als die Terminliste darüber.** Aufgaben und Termine in einer Liste heißt: eine gemeinsame Reihenfolge, obwohl nur eine der beiden Quellen überhaupt eine Uhrzeit garantiert (`tasks.due_time` ist nullable, `events.start_at` nicht).
- **Der Deckel bei drei Zeilen macht die Reihenfolge zur Sichtbarkeitsfrage.** Weder `fetchFamilyTasks` noch `expandEvents` garantiert eine stabile Reihenfolge unter Gleichständen — ohne feste Regel entschiede der Zufall, welche Zeile in den Overflow rutscht, und die Karte tauschte zwischen zwei Renders ihren Inhalt.

### Decisions

1. **Die Karte zeigt Rohdaten, nicht Abgeleitetes.** Aufgaben mit `due_date` von morgen (offen, `is_done = false`) und die Termin-Segmente, die auf den morgigen Tag malen — Titel unverändert übernommen. Das ist die ehrliche Vorstufe dessen, was das Pattern beschreibt: eine erfundene Handlungsanweisung („Schwimmsachen einpacken") wäre von einer echten nicht zu unterscheiden und würde als KI-Leistung gelesen, die niemand erbracht hat. Dieselbe Zurückhaltung wie bei `dash.meal.badge` in [ADR-018](#adr-018--der-meal-hero-zeigt-den-wochenplan-nicht-einen-ki-vorschlag-warnen-statt-verstecken-alternative-deterministisch-2026-08-25). Kommt der Provider, ersetzt die Ableitung den Titel — die Auswahl der Zeilen bleibt dieselbe.

2. **Die Sortierregel wird von der Terminliste geliehen, nicht neu erfunden.** `buildTomorrowPrep` übernimmt den `rank` aus [features/calendar/day.ts](../features/calendar/day.ts): Zeitloses zuerst, dann chronologisch. „Zeitlos" umfasst dabei drei Fälle — ganztägige Termine, Fortsetzungstage mehrtägiger Termine und Aufgaben ohne `due_time`. Die Alternative, Aufgaben und Termine als getrennte Blöcke zu zeigen, hätte die Karte nach Datenherkunft gegliedert statt nach dem, was der Nutzer fragt („was kommt morgen zuerst?").

3. **Der Gleichstand wird bis zum Ende aufgelöst: Uhrzeit → Termin vor Aufgabe → Titel → Key.** Die letzten beiden Stufen sind keine Kosmetik, sondern die Voraussetzung des Deckels (siehe Context). Der Termin steht vor der Aufgabe, weil er der feste Punkt ist: Ein Termin um 9:00 findet um 9:00 statt, eine Aufgabe „fällig 9:00" kann davor erledigt werden.

4. **Die Uhrzeit steht in der Meta-Zeile, nicht in einer Zeitspalte — die Karte reicht `EventRow` bewusst nicht durch.** `patterns/dashboard.md` gibt der Prep-Sektion eine leichtere Form als der Terminliste, und die 72px-Zeitspalte von `EventRow` stünde bei jeder Aufgabe ohne `due_time` leer. Ein Füllwort dafür („Ganztägig" für eine Aufgabe) hieße, den ganzen Tag zu behaupten, wo nur „ohne feste Zeit" gemeint ist. Die neue `PrepRow` setzt stattdessen „16:30 · Mia · Besorgung" unter den Titel und lässt weg, was fehlt.

5. **Zeilen führen ins Detail, „+X weitere" in den Tab.** Aufgabe → `/task/edit/[id]`, Termin → `/event/[id]?occ=…` — dieselbe Navigation wie in der „Heute"-Liste direkt darüber. Die Overflow-Zeile führt in den Aufgaben-Tab, sobald im verborgenen Rest **eine** Aufgabe steckt, sonst in den Kalender: Eine Aufgabe ist das, was man abhaken kann, ein Termin nur das, was stattfindet. `overflowTarget` ist `null`, solange es keinen Rest gibt — ein Vorgabewert für einen Fall, den niemand anspringt, wäre eine Behauptung ohne Bedeutung.

6. **`buildTomorrowPrep` importiert an den Barrels vorbei.** `@/features/calendar` zieht über `hooks.ts` den ThemeProvider und damit NativeWind herein, `@/features/tasks` über `queries.ts` den Supabase-Client; beides scheitert unter `bun test` beim Modul-Load. Die reine Funktion importiert deshalb aus `@/features/calendar/day` und `@/features/tasks/palette` direkt — dieselbe Trennung, die [day.test.ts](../features/calendar/day.test.ts) schon voraussetzt.

### Consequences

- **Kein zusätzlicher Roundtrip.** `useFamilyTasks` teilt sich seinen Query-Key (`taskKeys.family(doneSince)`) mit dem Aufgaben-Tab und `useFamilyEvents(today)` sein Monatsfenster mit dem Kalender-Tab. Das Dashboard stellt für die Karte keine eigene Abfrage.

- **Die Karte schweigt im Lade- und Fehlerfall.** Sie hängt an zwei Queries und rendert gar nichts, solange eine von beiden lädt oder scheitert, statt „Für morgen ist nichts vorzubereiten" zu behaupten, bevor die Antwort da ist — [ADR-018](#adr-018--der-meal-hero-zeigt-den-wochenplan-nicht-einen-ki-vorschlag-warnen-statt-verstecken-alternative-deterministisch-2026-08-25), Decision 7 für die Meal-Karte, hier ein drittes Mal. Damit teilt sie auch deren offene Designer-Frage: Der Nutzer erfährt nicht, dass etwas schiefging (`docs/TODO.md`).

- **`taskIconFor` schließt eine Lücke zwischen Seed und Icon-Map.** `task_types.icon` seedet `shopping-bag` für `besorgung`, ein Name, den [app-sections/shared/Icon.tsx](../app-sections/shared/Icon.tsx) nicht führt — `Icon` hätte dafür stillschweigend `null` gerendert. Die Funktion spiegelt `eventIconFor` (kanonischer Slug zuerst, dann der Name aus der Zeile, dann ein neutraler Fallback) und steht damit auch jedem künftigen Aufrufer zur Verfügung, der ein Aufgaben-Icon braucht. Anders als dort liegen die Tabellen als `Map` vor: `task_types.slug` ist bei familieneigenen Typen frei wählbar, und ein Objekt-Literal gäbe für `"toString"` seinen geerbten Member heraus — dieselbe Falle, gegen die sich `taskTypeColorFor` in derselben Datei schon mit einer `typeof`-Prüfung sichert (CodeRabbit-Finding).

- **`features/sample-data/dashboard.ts` entfällt ersatzlos**, mitsamt dem Typ `PrepItem`. Das Dashboard liest damit alles außer `familyName` aus echten Zeilen; die Sample-Data-Kachel-Töne (`mint`/`orange`/`warn`) weichen der Typ-Farbe aus der Datenbank, getönt wie in `EventRow`.

- **Fünf neue Copy-Keys sind von uns formuliert**, nicht vom Designer: `dash.tomorrow.{empty,more}` und `dash.a11y.{prepTask,prepEvent,prepMore}`. `patterns/dashboard.md` spezifiziert für die Prep-Sektion weder einen Leer- noch einen Overflow-Zustand. Alle fünf sind in `docs/COPY.md` nachgetragen, obwohl das Deck dem Designer gehört — dieselbe Abwägung wie bei `dash.meal.empty.*` in [ADR-018](#adr-018--der-meal-hero-zeigt-den-wochenplan-nicht-einen-ki-vorschlag-warnen-statt-verstecken-alternative-deterministisch-2026-08-25): ein Deck, das die Keys der App nicht führt, ist schlechter als eines, das nachgeführt wurde. Der erste Anlauf hatte nur die drei a11y-Labels eingetragen und die zwei sichtbaren Strings dem Designer überlassen; die Trennung hielt der eigenen Praxis des Repos nicht stand (CodeRabbit-Finding am PR). Als gegenzulesen in `docs/TODO.md` vermerkt.

## ADR-020 — Sample-Daten lesen ihre Copy aus `sample.*` und bekommen `Translate` injiziert, statt das globale `t` zu greifen (2026-08-25)

### Status

Accepted. Keine Supersession. Schließt die letzte Locale-Kopplung, die [ADR-019](#adr-019--morgen-vorbereiten-zeigt-aufgaben-und-termine-von-morgen-nicht-abgeleitete-handlungen-2026-08-25) mit „das Dashboard liest alles außer `familyName` aus echten Zeilen" offengelassen hat.

### Context

Zwei Fixture-Flächen trugen deutsche String-Literale: `SAMPLE_SEEDS` in [features/calendar/sample.ts](../features/calendar/sample.ts) (13 Termine mit Titel und Ort) und [features/sample-data/family.ts](../features/sample-data/family.ts) (Schule, Klasse, Lieblings- und Nicht-Lieblingsessen, Familienname). Genau **ein** String daraus rendert heute: `familyName` im Dashboard-Untertitel — ein EN-Nutzer las dort „Familie Becker · Monday, 3 August". Der Rest ist Fixture für Smoke-Tests.

Ein Detail hat den Zuschnitt bestimmt und war vorher nirgends notiert: **i18nexts modul-globales `t` gibt vor `i18n.init()` `undefined` zurück** — nicht den Key, nicht den `defaultValue`. Wer es in einem `bun test` ohne i18n-Setup aufruft, bekommt ein `undefined` in einem als `string` typisierten Feld, ohne Fehler.

### Decisions

1. **Eigener Top-Level-Namespace `sample.*` statt Einsortieren in `cal.*` / `child.*`.** 38 Keys (`family`, `school`, `grade`, `food`, `event`, `location`). Fixture-Copy neben Produkt-Copy im selben Namespace hätte beim Lesen der Kataloge nicht mehr unterscheidbar gemacht, was ausgeliefert wird und was nur QA-Material ist.

2. **`Translate` wird als Parameter übergeben, nicht als Modul-Global importiert** ([features/shared/translate.ts](../features/shared/translate.ts)). Verworfen wurde die naheliegende Variante, `typeLabelsForSlug` in [features/calendar/palette.ts](../features/calendar/palette.ts) zu kopieren und `import { t } from "i18next"` zu nehmen: das hätte den `undefined`-Fall aus dem Context in jede neue Fixture getragen. Als Nebeneffekt folgen die Fixtures jetzt einem Sprachwechsel, statt beim Import einzufrieren. Der Parameter ist **pflicht**, nicht optional mit Global-Fallback — ein Default hätte die Falle nur versteckt. Deshalb steht er vorn: `getSampleOccurrences(translate, now?)`.

3. **`typeLabelsForSlug` bleibt beim globalen `t`.** Es muss `labelDe` **und** `labelEn` gleichzeitig füllen, was ein einsprachiges `t` nicht kann. Die Inkonsistenz ist bewusst und in `docs/TODO.md` vermerkt; die Lösung wäre ein `getFixedT`-Paar, nicht Dependency-Injection.

4. **`sampleParents` bleibt eine Konstante.** Auf einem `Parent` ist nichts Copy — Name, Kurzform, E-Mail und Farbe lesen sich in jeder Sprache gleich. Ein `Translate`-Parameter, den die Funktion nie benutzt, wäre Ritual.

5. **Die 38 Keys kommen nicht in [docs/COPY.md](./COPY.md) — anders als bei [ADR-018](#adr-018--der-meal-hero-zeigt-den-wochenplan-nicht-einen-ki-vorschlag-warnen-statt-verstecken-alternative-deterministisch-2026-08-25) und [ADR-019](#adr-019--morgen-vorbereiten-zeigt-aufgaben-und-termine-von-morgen-nicht-abgeleitete-handlungen-2026-08-25).** Das Deck führt Sample-Daten in zwei ausdrücklich **einsprachigen** Abschnitten („Sample family (German plausibility)", „Sample event titles (German)") und beschreibt sie als QA-Fixtures — es gibt dort also kein DE/EN-Paar zum Nachführen, und die Copy-Tabellen darüber sind nach Screens gegliedert, zu denen eine Fixture nicht gehört. Die DE-Werte sind aus dem Deck übernommen; die EN-Werte sind von uns und in `docs/TODO.md` als gegenzulesen vermerkt. Das ist eine Abweichung von der Nachführ-Praxis der beiden Vorgänger-ADRs und deshalb hier begründet statt still gelassen.

6. **`features/sample-data/calendar.ts` ersatzlos gelöscht**, mitsamt dem Typ `CalendarDayCell`. `monthGridMay2026`, `monthLabelDe`/`En`, `yearLabel` und `selectedDayDe`/`En` hatten seit der Kalender-Verdrahtung keinen Aufrufer mehr. Tote deutsche Literale zu übersetzen wäre Arbeit an Code gewesen, der nie rendert — zumal `monthLabelDe`/`monthLabelEn` die Zweisprachigkeit ohnehin schon von Hand nachgebaut hatten.

### Consequences

- **`features/shared/` führt jetzt auch einen Typ**, nicht nur Hooks; die Beschreibung in `CLAUDE.md` ist entsprechend nachgezogen.
- **Zwei neue Testdateien**, [features/calendar/sample.test.ts](../features/calendar/sample.test.ts) und [features/sample-data/family.test.ts](../features/sample-data/family.test.ts). Beide initialisieren über `createInstance()` einen eigenen i18next gegen die **echten** Kataloge — damit prüfen sie nicht nur die Verdrahtung, sondern auch, dass jeder der 38 Keys in **beiden** Katalogen existiert: ein fehlender Key gibt bei i18next den Key selbst zurück, und darauf laufen die Assertions. Kein globaler i18n-Zustand, also keine Reihenfolge-Abhängigkeit zwischen Testdateien.
- **Zwei Invarianten sind jetzt festgeschrieben**, die vorher nur zufällig galten: `eventId` und der Zeitplan hängen nicht an der Sprache. Ohne sie hätte ein späterer Umbau die Ids aus dem Titel bauen können, was eine in DE geöffnete Detail-Route in EN ins Leere hätte laufen lassen.
- **Eine Abweichung vom Deck wurde nebenbei repariert:** der Code führte Leos Schule als „Gymnasium Goethe", `docs/COPY.md` als „Goethe-Gymnasium". Das Deck gewinnt.
- **`getSampleOccurrences()` ohne Argumente kompiliert nicht mehr.** Aufrufer gab es keine; künftige müssen ein `t` reichen.
- **Ein Katalog-Gate ist dabei abgefallen** ([features/i18n/catalogs.test.ts](../features/i18n/catalogs.test.ts)), und zwar aus einem Fehlschlag heraus: der erste Anlauf prüfte „kein Key bleibt unaufgelöst" durch ein `t` — was einen **fehlenden EN-Key nicht sieht**, weil `fallbackLng: "de"` ihn still auf Deutsch rendert. Ein absichtlich gelöschter EN-Key ist genau so durch die Tests gerutscht. Die vier Assertions vergleichen deshalb die JSON-Dateien **strukturell** statt über i18next: gleiche Key-Menge in beiden Sprachen, kein leerer Wert, dieselben `{{platzhalter}}` je Key, und `sample.*` in beiden vorhanden. Sie gelten für alle 456 Keys, nicht nur die 38 neuen — beim Schreiben war der Katalog bereits paritätisch, das Gate hält den Zustand jetzt fest. Jede Assertion ist gegen einen eingebauten Defekt geprüft worden, nicht nur gegen den grünen Ist-Zustand — was sich gelohnt hat: die Leer-Prüfung verglich zuerst `{ ...deFlat, ...enFlat }`, wo Englisch jeden gemeinsamen Key überschreibt und damit einen leeren **deutschen** Wert hinter einem gefüllten englischen versteckt. Sie läuft jetzt pro Sprache getrennt (CodeRabbit-Finding). Aus demselben Lauf stammt, dass [features/calendar/sample.test.ts](../features/calendar/sample.test.ts) die Titel-Listen vollständig festnagelt statt drei Stück zu stichproben — ein Seed, der auf einen falschen, aber existierenden `titleKey` zeigt, löst sauber auf und wäre sonst durchgerutscht.

---

## ADR-021 — Offene Einladungen zeigen ihre Restlaufzeit, nicht eine Empfänger-E-Mail (2026-08-27)

### Status

Accepted. Keine Supersession. Baut auf der Invite-Iteration auf, die `family_invitations` und die „eine offene Einladung pro Familie"-Invariante ([20260611140000_invitations_one_pending_per_family.sql](../supabase/migrations/20260611140000_invitations_one_pending_per_family.sql)) eingeführt hat.

### Context

Die Aufgabenstellung für die Familien-Übersicht lautete wörtlich „Liste der offenen Einladungen mit **E-Mail** + Status". Beim Umsetzen kollidierte das mit zwei Fakten, die vorher nirgends zusammen notiert waren:

1. **`family_invitations` hat keine `email`-Spalte.** Die Tabelle führt `token`, `family_id`, `created_by`, `expires_at`, `used_at`, `created_at` — mehr nicht ([20260529091002_onboarding_rpcs.sql](../supabase/migrations/20260529091002_onboarding_rpcs.sql)).
2. **Die App verschickt keine Mail.** `useInvitePartner` erzeugt einen Token, baut `elternflow://invite/{token}` und übergibt an das native Share-Sheet. Welcher Kanal und welcher Empfänger daraus werden, entscheidet der User im Share-Sheet — die App erfährt es nie.

Eine `email`-Spalte wäre also eine reine Notiz gewesen: ein Feld, in das der User eine Adresse tippt, an die _er selbst_ danach in einer anderen App die Nachricht schickt. In der Liste hätte sie ausgesehen wie eine Zustellbestätigung für etwas, das nie zugestellt wurde.

Zugleich war das bestehende statische `Eingeladen`-Pill als „Status" wertlos — es hatte genau einen möglichen Wert, weil die Query ohnehin nur annehmbare Einladungen liefert.

### Decisions

1. **Keine `email`-Spalte, keine Migration.** Die Karte identifiziert die Einladung über das, was die App tatsächlich weiß: dass eine offene existiert und wie lange sie noch gilt.

2. **Status wird aus `expires_at` abgeleitet, nicht gespeichert.** Neu ist [features/auth/inviteStatus.ts](../features/auth/inviteStatus.ts) mit `inviteExpiry(expiresAt, nowIso) → { daysLeft, isUrgent }` — rein, damit die „läuft in n Tagen ab"-Copy ohne Uhr und ohne DB testbar ist, gleiche Bauart wie `pickReusableInvite` in [inviteSelection.ts](../features/auth/inviteSelection.ts). **Tage runden auf:** 4 Tage und 23 Stunden lesen sich als „5 Tage", nie als „4" — das Label soll die verbleibende Zeit nie kleiner darstellen, als sie ist. Ein unparsebarer oder vergangener Zeitstempel fällt auf `0` zurück statt `NaN` in die UI zu lassen.

3. **Die Query-Prädikate bleiben unverändert** (`used_at is null and expires_at > now()`), es kommt nur ein `order by created_at desc` dazu. Verworfen wurde, abgelaufene Einladungen mitzuladen, um dem Status mehr Werte zu geben: `useCreateInvitation` räumt abgelaufene Zeilen beim nächsten Anlegen ohnehin weg, eine „Abgelaufen"-Karte mit „Neu generieren"-Button hätte also nur dupliziert, was der „Partner einladen"-Button schon tut.

4. **„Neu generieren" ist ein `force`-Flag auf `useCreateInvitation`, keine zweite Mutation.** Ohne `force` bleibt die Reuse-Abkürzung; mit `force` fällt die bestehende Zeile in denselben Delete, den der Code für abgelaufene Zeilen schon hatte — dieses Zurückziehen **ist** die Regeneration. Ein eigener Hook hätte die Race-Behandlung (`23505`) und die Index-Vorarbeit dupliziert. Regenerieren öffnet immer das Share-Sheet: ein rotierter Link, den niemand gesehen hat, wäre nutzlos.

5. **Widerrufen löscht die Zeile, statt `used_at` zu stempeln.** Ein widerrufener Token ist kein eingelöster. Löschen gibt den partiellen Unique-Index sofort frei, sodass die Familie unmittelbar neu einladen kann; ein `used_at`-Stempel hätte den Slot dauerhaft belegt und `accept_invitation` eine Einlösung vorgespielt, die nie stattfand.

6. **Der untere Button heißt „Einladung erneut teilen", solange eine offene Einladung existiert.** Er tat das schon vorher — `useCreateInvitation` gibt die bestehende Einladung zurück, statt eine neue anzulegen —, nannte es aber „Partner einladen". Nur das Label folgt jetzt dem Verhalten; es kommt keine vierte Aktion dazu.

7. **Die neuen `familie.*`-Keys stehen nicht in [docs/COPY.md](./COPY.md).** Dasselbe Muster wie bei `familie.invitePending` und `familie.invitedPill`, die dort ebenfalls fehlen, während der Rest des `familie`-Blocks gelistet ist. Das Deck gehört dem Designer und ist für uns off-limits; die Keys sind zum Nachtragen in `docs/TODO.md` vermerkt.

### Consequences

- **Die „Liste" ist per DB-Invariante höchstens ein Eintrag.** Der partielle Unique-Index lässt genau eine unbenutzte Einladung pro Familie zu. Der Code rendert trotzdem über `.map()`, damit ein späteres Aufheben der Invariante (mehrere Eingeladene, etwa Großeltern) nur die Migration kostet und nicht den Screen.
- **Die Einladungskarte ist eine eigene Datei** ([app-sections/(tabs)/familie/PendingInviteCard.tsx](<../app-sections/(tabs)/familie/PendingInviteCard.tsx>)). `FamilieScreen` rendert damit weiter Sektionen und hält die Handler, statt Karten-Innenleben zu tragen.
- **Beide Aktionen brauchen keinen manuellen Refresh.** `useCreateInvitation` und `useRevokeInvitation` invalidieren beide `["family", familyId, "invitations"]`; die Liste zieht sich selbst nach.
- **Das Delete lehnt sich an eine RLS-Policy, die es schon gab** (`invitations: delete own family`) — plus `.eq("family_id", …)` als Gürtel-und-Hosenträger, wie bei `useDeleteChild`.
- **Der Tag-Zähler kann um Stunden veralten**, wenn der Tab lange offen bleibt: er rechnet beim Rendern gegen `new Date()` und hat keinen eigenen Timer. Bei sieben Tagen Laufzeit ist das folgenlos; ein `useToday`-Trigger wäre Maschinerie für ein Label, das niemand minutengenau liest.
- **Wer später doch adressierte Einladungen will**, braucht drei Dinge zusammen: eine `email`-Spalte, ein Feld im Invite-Flow und einen echten Versandweg (Edge Function oder `mailto:`) — sonst kehrt genau das Zustellbestätigungs-Missverständnis aus dem Context zurück. Als Follow-up in `docs/TODO.md` notiert.

---

## ADR-022 — Mehrere offene Einladungen gleichzeitig: der „eine pro Familie"-Index fällt (2026-08-27)

### Status

Accepted. Supersedes parts of [ADR-021](#adr-021--offene-einladungen-zeigen-ihre-restlaufzeit-nicht-eine-empfänger-e-mail-2026-08-27) — konkret Decision 4 (`force`-Flag auf `useCreateInvitation`), Decision 6 (Label „Einladung erneut teilen" am unteren Button) und die Consequence „Die ‚Liste' ist per DB-Invariante höchstens ein Eintrag". Decisions 1, 2, 5 und 7 aus ADR-021 gelten unverändert weiter — insbesondere bleibt es bei **keiner** `email`-Spalte. **Decision 3 gilt nur noch im Ergebnis**, nicht in der Begründung: abgelaufene Einladungen werden weiterhin nicht mitgeladen, aber das Argument dafür — „`useCreateInvitation` räumt abgelaufene Zeilen beim nächsten Anlegen ohnehin weg" — ist mit Decision 2 hinfällig; dieses Aufräumen gibt es nicht mehr (siehe Consequences).

### Context

ADR-021 hat die „eine offene Einladung pro Familie"-Invariante aus [20260611140000](../supabase/migrations/20260611140000_invitations_one_pending_per_family.sql) als gegeben hingenommen und nur ihre Konsequenz notiert. Beim Benutzen fiel auf, dass sie ein Produktproblem ist, kein Detail:

- **`parents` hat nie ein Limit gehabt.** Kein Count-Constraint, `family_id` ist ein gewöhnlicher FK; einzig `auth_user_id` ist unique (ein Parent-Row pro Account). Eine Familie darf beliebig viele Erwachsene führen.
- **Ein Token gilt für genau eine Person.** `accept_invitation` selektiert `used_at is null` und stempelt beim Beitritt ([20260529091002](../supabase/migrations/20260529091002_onboarding_rpcs.sql)).
- **Der Index koppelte beides zu einer Warteschlange.** Einladen → annehmen lassen → nächste einladen. Großeltern oder Babysitter waren damit nicht parallel erreichbar, obwohl das Schema sie problemlos trägt.

Sichtbar wurde das erst durch ADR-021 Decision 6: solange der untere Button „Partner einladen" hieß, sah es aus, als ginge eine zweite Einladung — der Tap teilte in Wahrheit denselben Link erneut. Das ehrliche Label „Einladung erneut teilen" hat die Lücke offengelegt, nicht verursacht.

### Decisions

1. **Der partielle Unique-Index fällt** ([20260827080254](../supabase/migrations/20260827080254_invitations_allow_multiple_pending.sql)). Nichts sonst hat die Invariante getragen: `accept_invitation` prüft ein Token auf eigene Merkmale (unbenutzt, nicht abgelaufen, `for update` gesperrt) und hat nie angenommen, dass es nur eines gibt.

2. **`useCreateInvitation` legt immer an.** Die Reuse-Abkürzung entfällt ersatzlos — sie war die Antwort auf „jeder Tap erzeugt einen neuen Link", und diese Antwort gibt jetzt die UI: Erneut-Teilen ist eine eigene Aktion auf der Karte, Anlegen heißt ausdrücklich „eine weitere Person einladen". Damit ist auch die `23505`-Race-Behandlung gegenstandslos.

3. **`pickReusableInvite` und `features/auth/inviteSelection.ts` sind gelöscht**, samt Testdatei. Einziger Aufrufer war die entfallene Abkürzung. Gleiche Linie wie bei `features/sample-data/calendar.ts` in [ADR-020](#adr-020--sample-daten-lesen-ihre-copy-aus-sample-und-bekommen-translate-injiziert-statt-das-globale-t-zu-greifen-2026-08-25): toter Code wird entfernt, nicht aufbewahrt.

4. **„Neu generieren" wird eine eigene Mutation statt eines Flags — und läuft über eine RPC.** Das ADR-021-`force`-Flag konnte die Aufgabe nicht mehr leisten: es hätte „alle unbenutzten löschen" bedeutet und damit fremde, lebende Einladungen mitgerissen. Rotieren ist aber zwei Schreibvorgänge (alten Token zurückziehen, neuen anlegen), und die gehören in **eine** Transaktion: ein Client, der zwischen erfolgreichem Delete und fehlgeschlagenem Insert die Verbindung verliert, ließe die Familie sonst mit einer Einladung weniger zurück, ohne etwas, wogegen sich ein Retry richten könnte. Deshalb `regenerate_invitation(p_token)` als `security definer`-Funktion — dieselbe Bauart wie `accept_invitation`, das aus demselben Grund Insert und Update bündelt. Sie gibt den neuen Token zurück (uuid, wie die beiden bestehenden RPCs), nicht die Zeile: mehr braucht der Aufrufer nicht, denn zum Teilen genügt der Token und die Liste zieht sich über die Invalidierung ohnehin neu. Delete-then-insert statt Update, weil `token` der Primärschlüssel ist. **Die Familien-Zuordnung prüft die Funktion selbst** gegen `current_family_id()`, weil `security definer` an RLS vorbeiführt (CodeRabbit-Finding).

5. **`useInvitePartner` trennt Anlegen und Teilen.** `send()` erzeugt und teilt, `shareToken(token)` teilt einen bestehenden Link ohne Mutation. Vorher konnte der Hook nur „erzeugen und teilen" — für eine Liste, in der jede Zeile ihren eigenen Link hat, reicht das nicht.

6. **Widerrufen wird zum Icon-Button in der Kartenkopfzeile**, die Aktionszeile behält zwei volle Labels. Drei deutsche Labels nebeneinander („Erneut teilen", „Neu generieren", „Widerrufen") überleben 360 px bei größeren Schriftskalierungen nicht. Der Icon-Button ist 44 × 44, trägt ein `accessibilityLabel` und liegt weiterhin hinter `confirmDestructive` — die Bestätigung ist der Schutz, nicht das Label.

### Consequences

- **Die Migration muss auf dem Supabase-Projekt ausgeführt werden, bevor das Feature trägt** — sie enthält beides, den Index-Drop und `regenerate_invitation`. Bis dahin scheitert die zweite Einladung einer Familie am alten Index mit `23505` (die Race-Behandlung, die das früher abgefangen hat, ist mit Decision 2 entfallen), und „Neu generieren" läuft in einen Fehler „function does not exist".
- **Der Index-Drop ist ein gewöhnlicher `drop index`, kein `concurrently`.** `DROP INDEX CONCURRENTLY` darf nicht in einem Transaktionsblock laufen, und der Migrations-Runner umschließt jede Datei mit genau einem. Der `ACCESS EXCLUSIVE`-Lock liegt auf einer Tabelle mit einer Handvoll Zeilen pro Familie — das Fenster ist keins. (CodeRabbit hat `concurrently` vorgeschlagen; hier bewusst abgelehnt statt still übergangen.)
- **Migration und Typen sind gegen das Projekt gefahren.** Der Index ist weg, `regenerate_invitation` steht, und `database.types.ts` trägt den Eintrag aus dem Generator (`Args: { p_token: string }` / `Returns: string`) statt von Hand. Zwei Proben liefen dabei mit, jeweils selbst-zurückgerollt: zwei offene Einladungen für dieselbe Familie werden angenommen (vorher `23505`), und ein Aufruf ohne passende `current_family_id()` wird mit `22023` abgewiesen — die Familien-Grenze aus Decision 4 hält also auch ohne RLS.
- **Die Datei heißt lokal `20260827080254_…`**, weil `apply_migration` den Versionsstempel selbst vergibt; der lokale Name folgt dem entfernten, damit ein späteres `supabase db push` sie nicht für unangewendet hält. (`20260814120000_seed_recipes.sql` trug dieselbe Abweichung aus einem früheren Lauf; sie wurde am 2026-09-01 nachgezogen — die Datei heißt seitdem `20260814084006_seed_recipes.sql`.)
- **Abgelaufene Einladungen werden nicht mehr aufgeräumt.** Der alte Create-Pfad löschte sie, weil der Index den Slot sonst blockiert hätte; ohne Index gibt es keinen Zwang mehr, und „alle unbenutzten löschen" wäre jetzt aktiv falsch. Die Zeilen sind unsichtbar (die Query filtert sie), sammeln sich aber an — als Follow-up für einen pg_cron-Job in `docs/TODO.md` notiert.
- **Onboarding Step 3 legt jetzt bei jedem Tap eine Einladung an** statt die bestehende erneut zu teilen. Folgenlos, weil der Screen bei Erfolg sofort zu Step 4 navigiert und der Button währenddessen über `canSend` gesperrt ist.
- **Der Familie-Tab kann eine echte Liste zeigen.** Der Screen rendert schon vorher über `.map()`, es war also nur die DB, die ihn auf einen Eintrag beschränkt hat.
- **Der Index-Drop allein hätte kein Typen-Regenerat gebraucht** — ein Index ist in `database.types.ts` nicht abgebildet. Die RPC aus Decision 4 dagegen schon: `regenerate_invitation` steht dort unter `Functions` und wird in [familyMutations.ts](../features/auth/familyMutations.ts) typisiert aufgerufen.

## ADR-023 — Onboarding-Resume ist eine Karte auf dem Dashboard, kein Redirect (2026-08-28)

### Status

Accepted. Löst die Consequence „Resume-nach-Abbruch-CTA auf Dashboard wurde bewusst nicht V1" aus [ADR-005](#adr-005--supabase-auth--onboarding-approach-c-2026-06-01) ein; alles andere aus ADR-005 gilt unverändert, insbesondere Approach C und die AuthGate-Regel, dass nur Step 5 die Onboarding-Gruppe verlässt.

### Context

Nur Step 2 committet (ADR-005, Approach C): `rpc("create_family")` legt Familie und `parents`-Zeile an, Step 3 (Partner einladen) und Step 4 (erstes Kind) sind optionale INSERTs. Wer die App dazwischen schließt, hat damit alles, was [decideRoute](../features/auth/decideRoute.ts) prüft — `hasParent` ist wahr —, und landet beim nächsten Start auf `(tabs)`.

`patterns/onboarding.md` und [patterns/dashboard-empty.md](../patterns/dashboard-empty.md) fangen diesen Fall auf dem Papier mit dem Willkommens-Screen ab. Im Code trägt das nicht: `app/(tabs)/index.tsx` rendert seit den Live-Daten immer `DashboardScreen`, `DashboardEmptyScreen` ist von keiner Route gemountet, und seine beiden CTAs hatten nicht einmal einen `onPress`. Der abgebrochene User sah also drei Leer-Karten („Tagsüber alles ruhig", „Noch nichts geplant", „Für morgen ist nichts vorzubereiten") und nirgends einen Hinweis, dass die Einrichtung offen ist.

### Decisions

1. **Eine Karte auf dem Dashboard, kein Redirect zurück in den Flow.** Der naheliegende Griff wäre gewesen, `decideRoute` um „hat Familie, aber kein Kind → `/(onboarding)/4`" zu erweitern. Das hätte den User bei jedem App-Start zurück in einen Flow gezwungen, den er zweimal aktiv verlassen hat — Step 3 und Step 4 haben beide ein „Überspringen" —, und die Skips damit zu Fragen gemacht, die nie aufhören. Die Karte bietet den Rest an, statt ihn einzufordern.

2. **Die Entscheidung liegt in einer reinen Funktion** ([onboardingResume.ts](../features/auth/onboardingResume.ts) — `onboardingResumeStep`), neben `decideRoute` und nach demselben Muster: Eingaben rein, Schritt oder `null` raus, Tests ohne React. Sie liegt in `features/auth/` und nicht im Dashboard-Ordner, weil sie den Onboarding-Zustand der Familie beschreibt und nicht das Layout eines Screens — der Familie-Tab könnte dieselbe Frage stellen.

3. **Step 3 hat Vorrang vor Step 4.** Der frühere offene Schritt gewinnt, weil das die Richtung des Flows ist: wer bei 3 einsteigt, läuft über „Später einladen" ohnehin nach 4 weiter. Der umgekehrte Einstieg (erst das wertvollere Kinderprofil) würde Step 3 dauerhaft überspringen, denn aus Step 4 führt kein Weg zurück.

4. **Eine offene Einladung zählt als erledigter Step 3.** Geprüft wird `parents`-Zweitzeile **oder** offene Einladung, nicht nur der beigetretene Partner. Sonst hätte die Karte einen User, der eingeladen hat und auf die Antwort wartet, unbegrenzt weiter zum Einladen aufgefordert — der offene Schritt liegt dort beim Eingeladenen. Der Zähler kommt aus `useFamilyPendingInvitations`, das schon auf unbenutzt + nicht abgelaufen filtert, teilt sich also Query-Key und Prädikat mit dem Familie-Tab.

5. **Kein Wort, solange eine der vier Quellen nicht geantwortet hat.** `parentId`, `parents`, `childCount` und `pendingInviteCount` sind alle nullable; fehlt eines, ist das Ergebnis `null`. Dieselbe Zurückhaltung wie bei den Leer-Karten des Dashboards (ADR-019): „Du bist noch nicht fertig" ist eine Behauptung über die Familie, und ein Aufblitzen bei jedem Start wäre für eine vollständig eingerichtete Familie schlicht falsch. Weil ein Query-Fehler `data` ebenfalls `undefined` lässt, deckt dieselbe Prüfung beide Fälle ab. Dieselbe Zurückhaltung greift, wenn die eigene Zeile nicht in `parents` steht: die RLS-Policy dort ist `family_id = current_family_id()` und `current_family_id()` liest genau diese Zeile — sie kann nicht legitim fehlen, und wenn sie es tut, beschreiben Parent- und Familien-Antwort verschiedene Familien. (CodeRabbit-Finding.)

6. **Kein Wegklicken.** Die Karte verschwindet, sobald der Schritt erledigt ist — und wer sie nicht will, kann sie ignorieren. Ein Dismiss bräuchte einen persistierten Zustand (Spalte oder lokaler Store) für eine Karte, die es maximal zweimal im Leben eines Accounts gibt.

7. **Die Karte steht über der ersten Sektion, nicht in ihr.** Die Leer-Karten von „Heute", Meal-Hero und „Morgen vorbereiten" beschreiben einen Tag, die Fortsetzen-Karte den Zustand des Accounts. Sie bleiben deshalb alle stehen — `patterns/dashboard.md` verlangt ausdrücklich „Don't hide sections; replace content" —, und die Kollision wird über die Rangordnung aufgelöst: die Fortsetzen-Karte ist die einzige `variant="solid"`-CTA in Sicht, der Meal-Hero trägt `soft`.

8. **`DashboardEmptyScreen` bleibt liegen, seine CTAs zeigen aber auf dieselben Ziele.** Beide Oberflächen beschreiben denselben Zustand; zwei verschiedene Antworten auf „wo geht die Einrichtung weiter?" wären ein Widerspruch, der erst auffiele, wenn der Screen wieder gemountet wird. Gelöscht wird er nicht — er ist die Implementierung eines Handoff-Patterns, und ob das Pattern künftig die Karte beschreibt oder der Screen eine Route bekommt, entscheidet der Designer (als Follow-up in [docs/TODO.md](./TODO.md) notiert).

### Consequences

- **Der Push in die Onboarding-Gruppe ist unkritisch.** `decideRoute` gibt für `hasParent: true` + `currentGroup: "onboarding"` bereits `null` zurück — die Carve-out aus ADR-005 wirkt hier in die andere Richtung und verhindert, dass der AuthGate den User sofort wieder auf `(tabs)` schiebt. Der Zurück-Pfeil der `OnboardingShell` führt über `router.back()` aufs Dashboard, Step 5 schließt mit `router.replace("/(tabs)")` ab.
- **Wer über die Karte bei Step 3 einsteigt und weiterläuft, sieht in Step 4 „Dein erstes Kind", auch wenn schon Kinder existieren.** Das ist der bestehende Flow — Step 5 verlinkt mit „Weiteres Kind anlegen" auf denselben Screen —, keine neue Eigenart. Ein zustandsabhängiger Titel wäre eine Copy-Änderung im Deck des Designers.
- **Eine vierte Query auf dem Dashboard.** `useFamilyPendingInvitations` teilt Key und Cache mit dem Familie-Tab; auf dem Dashboard wird davon nur `length` gelesen.
- **Die Karte spricht von „Einrichtung", nicht von „Onboarding".** Das Wort kommt in keiner Nutzer-Copy der App vor (`onb.*` sagt „Lass uns deine Familie einrichten"), und die Marken-Stimme ist warm und deutsch. Die Button-Labels sind bewusst die bestehenden `dash.empty.addChild` / `dash.empty.invite` — dieselben zwei Aktionen wie im Empty-State, und zwei Übersetzungen für denselben Satz driften auseinander.

## ADR-024 — Toast aus dem Design-Kanvas importiert: Spezifikation und Pattern jetzt, Implementierung später (2026-08-28)

### Status

Accepted. Ergänzt das Handoff-Bundle um eine Komponente, die es dort bisher nicht gab; berührt keinen bestehenden ADR.

### Context

Der Design-Kanvas („familyflow ai", Sektion **10 · Toast-Komponente") führt eine Toast-Komponente, die im Repo fehlte: `screens/toasts.jsx` mit Spezimen und drei In-Kontext-Artboards, die CSS-Regeln in `styles.css`, und ein fertiger `toast`-Block in der dortigen `design-system/components.ts`. Alle übrigen Screens der Sektion sind hier bereits gebaut — der Toast war das einzige offene Stück.

Übernommen wurde deshalb genau dieser eine Baustein, und zwar als **Handoff**, nicht als Code: Spezifikation und Pattern-Doc, wie sie für jeden anderen Screen auch vorliegen. Die React-Komponenten folgen in einer eigenen Iteration.

### Decisions

1. **Der `toast`-Block wandert unverändert in [design-system/components.ts](../design-system/components.ts)** — an dieselbe Stelle wie im Design-Projekt (zwischen `mealHero` und `statusBar`), mit denselben Feldern: `base`, `icon`, `title`, `message`, `action`, `close`, `progressBar`, `variants`, `solid`, `stack`, `timing`, `a11y`. Die Datei gehört zum Handoff-Bundle; sie wird hier auf ausdrückliche Anforderung erweitert, nicht umgeschrieben.

2. **Zwei Radius-Referenzen sind beim Import korrigiert worden.** Der Quell-Block schrieb `radius: radius.lg` mit dem Kommentar `// 18` und `radius: radius.sm` mit `// 10`. Beides trifft nicht zu: die TS-Skala führt `lg = 12`, `sm = 8`, und 18 bzw. 10 heißen dort `"2xl"` und `md`. Ursache ist eine Namenskollision mit der Prototyp-CSS, die `--r-lg: 18px` definiert — die CSS-Variable und der TS-Token teilen den Namen, nicht den Wert. Maßgeblich ist der Pixelwert, den Kommentar **und** `styles.css` (`border-radius:var(--r-lg)` bzw. `10px`) übereinstimmend belegen; übernommen wurden daher `radius["2xl"]` und `radius.md`. Ein Kommentar an der Stelle hält den Grund fest, damit die Korrektur beim nächsten Abgleich nicht als Abweichung zurückgedreht wird.

3. **Die drei Farbrollen sind auf unsere Theme-Namen gezogen.** Der Quell-Block nannte `var(--success-100)` / `var(--danger-100)` / `var(--mint-100)` — die Palettenstufen der Prototyp-CSS. Unsere Themes führen dieselben Flächen als semantische Rollen (`--success-soft`, `--danger-soft`, `--primary-soft`), und die Tailwind-Klassen lesen genau die. Ebenso `--ink-3` → `--ink-tertiary`. Das ist eine Übersetzung, keine Entscheidung gegen das Design: die Werte sind dieselben, nur unter dem Namen, den ein Implementierer hier tatsächlich verwenden kann.

4. **`stack.zIndex` ist ergänzt.** Der Quell-Block beschrieb die Stapel-Geometrie (`insetX`, `top`, `bottom`, `gap`, `max`), ließ die Ebene aber offen; die Prototyp-CSS setzt `z-index:30`, was in unserer Skala nichts bedeutet. `zIndex.toast` (70) existiert in [spacing.ts](../design-system/spacing.ts) seit jeher ungenutzt und sagt genau das Richtige: über Tab-Bar (10) und Mic-FAB (20), unter dem Voice-Overlay (80).

5. **[patterns/toast.md](../patterns/toast.md) ist neu geschrieben, nicht importiert.** Das Design-Projekt hat für den Toast kein Pattern-Doc — die anderen neun Sektionen haben eines. Der Inhalt stammt vollständig aus Spezimen, CSS und Spec-Block; die Form folgt den bestehenden Pattern-Docs (Goal · Anatomy · Variants · States · Accessibility).

6. **Die Touch-Target-Abweichung ist im Pattern benannt, nicht stillschweigend übernommen.** Das Design zeichnet den Schließen-Knopf mit 24×24 und den Aktions-Button mit 28 px Höhe; Non-Negotiable 4 in [CLAUDE.md](../CLAUDE.md) verlangt 44×44. Aufgelöst wird das wie überall sonst in der App — sichtbare Größe behalten, Trefferfläche auf 44 wachsen lassen, wie `SectionHeader` es vormacht (und ausdrücklich **nicht** über `hitSlop`, das `Pressable` auf react-native-web ignoriert). Das Pattern schreibt beides hin, damit die Umsetzung nicht zwischen Design und Non-Negotiable wählen muss.

7. **Kein `toast.*`-i18n-Namespace.** Toast-Copy gehört der Funktion, die den Toast auslöst, und liegt damit in `cal.*`, `meals.*`, `auth.*` und so weiter. Die Copy im Spezimen ist Anschauungsmaterial, keine App-Copy — sie wandert nicht in die Kataloge und nicht in [docs/COPY.md](./COPY.md).

### Consequences

- **Es gibt noch keinen Toast in der App.** `DS.components.toast` ist über den Barrel (`export * from "./components"`) sofort lesbar, aber `Toast` und `ToastStack` existieren nicht — bewusst so bestellt. Als Follow-up in [docs/TODO.md](./TODO.md) notiert, zusammen mit der offenen Frage, ob der Stack pro Screen montiert wird (wie im Pattern beschrieben) oder als Provider im Root-Layout.
- **[docs/ICONS.md](./ICONS.md) führt jetzt `x`.** Der Schließen-Knopf ist das erste Element im Bundle, das ein Kreuz braucht; Feather liefert es unter demselben Namen. Der Alias fehlt noch im `LucideAlias`-Union von [Icon.tsx](../app-sections/shared/Icon.tsx) — er kommt mit der Implementierung, damit kein Alias ohne Verbraucher im Typ steht.
- **Die drei Icon-Glyphen des Toasts sind schon da.** `check`, `warning` (→ `alert-triangle`) und `sparkle` (→ `sparkles`) stehen in ICONS.md und im Alias-Union; der Import fügt dem Vokabular nichts hinzu außer dem Kreuz.
- **Das `error`-Timing ist eine Verhaltenszusage, kein Styling.** `autoDismissMs.error: null` heißt: Fehler-Toasts verschwinden nie von selbst. Wer den Vertrag später in eine Komponente gießt, darf daraus keinen Default-Timeout machen — der Toast trägt die Aktion, die den Fehler behebt.

## ADR-025 — Toast: ein Wirt im Root-Layout, ein Store ohne Context, Ort nach Icon-Abhängigkeit (2026-08-28)

### Status

Accepted. Setzt die Spezifikation aus [ADR-024](#adr-024--toast-aus-dem-design-kanvas-importiert-spezifikation-und-pattern-jetzt-implementierung-später-2026-08-28) um und beantwortet die dort offen gelassene Trägerfrage. Weicht in einem Punkt bewusst von [patterns/toast.md](../patterns/toast.md) ab (Decision 2).

### Context

Seit ADR-024 liegen `DS.components.toast` und das Pattern vor, Komponenten nicht. Der Auftrag: eine zentrale Toast-Komponente mit Provider, `useToast()`, den drei Varianten, beiden Positionen und Auto-Dismiss.

### Decisions

1. **Die Dateien liegen in `app-sections/shared/`, nicht in `design-system/ui/`.** Der Toast braucht vier Glyphen, und `Icon` wohnt in `app-sections/shared/`. `design-system/` importiert nirgends aus `app-sections/` — diese Richtung wäre eine Umkehrung der Schichtung. Das Repo hat den Fall längst entschieden, nur nie aufgeschrieben: `Pill`, `Field` und `TopBar` haben ebenfalls einen Spec-Block im Bundle und liegen trotzdem in `app-sections/shared/`, weil sie Icons brauchen. In `design-system/ui/` sitzt genau das, was ohne Icon auskommt (`Button`, `Card`, `Screen`, `Text`). Der Auftrag nannte `components/Toast.tsx` — ein Verzeichnis, das es hier nicht gibt und das mit `design-system/components.ts` kollidieren würde (siehe Namenskollisions-Notiz in CLAUDE.md).

2. **Ein Wirt im Root-Layout statt eines Stapels pro Screen.** Das Pattern beschreibt `ToastStack` als _innerhalb_ des Screens positioniert. Umgesetzt ist ein einzelner `ToastProvider` über dem Navigator, weil ein Toast den Screenwechsel überleben muss, der ihn ausgelöst hat: „Termin gespeichert" erscheint, während der Nutzer schon zurücknavigiert. Ein Stapel pro Screen ginge mit dem Screen verloren — genau in dem Moment, für den der Toast gedacht ist. Die Geometrie aus dem Pattern bleibt unverändert, sie misst nur gegen das Fenster statt gegen den Screen. **Preis:** native `formSheet`-Screens hostet react-native-screens in einem eigenen ViewController, ein von dort ausgelöster Toast landet darunter (als Follow-up notiert; derselbe Mechanismus zwingt `ThemeProvider` zu seinen `nativeVars`).

3. **Kein React-Context — der Store liegt auf Modulebene.** `useToast()` liest direkt aus dem Zustand-Store, wie `useThemeStore`/`ThemeProvider` es vormachen. Folge: der Hook funktioniert auch in Bäumen, die der Provider nicht umschließt, und ein vergessener Provider führt zu unsichtbaren Toasts statt zu einem geworfenen Fehler. Das ist hier die richtige Richtung — ein Toast ist Beiwerk; eine Fehlermeldung, die den Screen zum Absturz bringt, weil die Fehlermeldung nicht angezeigt werden kann, wäre grotesk.

4. **Die Entscheidungslogik ist rein und getestet, der Store ist die dünne Hülle.** `resolveDuration`, `enqueue` und `buildToast` sind Funktionen ohne React und ohne `react-native`-Import — damit laufen sie unter Bun ohne die Mocks aus `bun.test.preload.ts`. Dieselbe Aufteilung wie `selectStatus`/`useSessionStore` in [features/auth/session.ts](../features/auth/session.ts).

5. **Ein Toast mit Aktion läuft nie ab — unabhängig von der Variante.** Das Pattern sagt das für Fehler; `resolveDuration` zieht die Regel eine Ebene höher, weil die Begründung nicht an der Variante hängt: der Countdown nähme dem Nutzer genau den Knopf weg, wegen dem der Toast da ist. Ein ausdrücklich übergebenes `durationMs` gewinnt weiterhin über beides.

6. **Der Stapel verdrängt den ältesten, nicht den neuesten.** Bei `max: 2` fällt der dritte Toast nicht weg, sondern schiebt den ersten hinaus. Das jüngste Ereignis ist das, auf das der Nutzer gerade reagiert.

7. **Die Trefferflächen sind 44, die Optik bleibt beim Design.** Schließen-Knopf und Aktions-Button tragen ihre gezeichnete Größe (24 bzw. 28) in einer 44er-`Pressable`; beim Schließer holt ein negativer Rand von 10 die Optik zurück an die Design-Position, ohne die Fläche zu beschneiden — das Padding von 13 trägt sie. Kein `hitSlop`, aus dem Grund, den `SectionHeader` schon nennt: `Pressable` ignoriert es auf react-native-web.

8. **`Animated` aus React Native, nicht Reanimated.** Ein Opazitäts- und Versatz-Übergang über `useNativeDriver` braucht keine Worklets; Reanimated ist zwar im Stack, hat aber bis heute keinen Aufrufer im Repo, und der erste sollte ein Fall sein, der es wirklich braucht. Der Wert entsteht über ein lazy `useState` statt `useRef`, weil `react-hooks/refs` den `.current`-Zugriff während des Renderns verbietet — und der Wert fließt in den Style.

### Consequences

- **Auf Web sichtbar geprüft, nicht auf Simulatoren.** Ein temporärer Auslöser im Login-Screen (dem einzigen Screen ohne Session-Zwang) hat beide Positionen, alle drei Varianten, Aktion, Schließer und Auto-Dismiss in Light **und** Dark gezeigt; der Auslöser und die dafür umgestellte Theme-Vorgabe sind zurückgenommen, beide Dateien stehen wieder exakt auf `main`. Native Simulatoren blieben außen vor: ohne Aufrufer im Produktcode gäbe es dort nichts zu sehen, und ein iOS-Build kostet rund eine halbe Stunde für dieselbe Aussage. Die drei Metro-Bundles (web, ios, android) laufen als Gegenprobe durch.
- **Ein neuer i18n-Key: `action.close`.** Der Schließer ist ein Glyph ohne Text und braucht ein Label. Er steht bei den geteilten Aktions-Labels, nicht in einem `toast.*`-Namespace — den gibt es bewusst nicht (ADR-024, Decision 7).
- **`x` ist jetzt im `LucideAlias`-Union** von [Icon.tsx](../app-sections/shared/Icon.tsx) und hat mit dem Schließer seinen Verbraucher — die Bedingung, unter der ADR-024 den Alias aufgeschoben hatte.
- **`solid` und der Timer-Balken fehlen weiterhin.** Beide stehen in der Spezifikation, waren aber nicht Auftragsumfang; als Follow-up notiert. `solid` hat ohnehin nur einen vorgesehenen Anlass, und den gibt es noch nicht.
- **Noch ruft niemand `useToast()`.** Die Komponente steht bereit, die erste echte Verwendung ist eine eigene Iteration mit eigener Copy.

## ADR-026 — Rückgängig nach dem Löschen: verzögern statt wiederherstellen (2026-08-31)

### Status

Accepted. Erster echter Aufrufer von [ADR-025](#adr-025--toast-ein-wirt-im-root-layout-ein-store-ohne-context-ort-nach-icon-abhängigkeit-2026-08-28)s Toast-Komponente — löst deren offen gelassene Consequences ein (Timer-Leiste, erster Aufrufer). Keine Supersession.

### Context

Gelöschte Termine und Aufgaben sollen sich für einen kurzen Moment zurückholen lassen. Der Auftrag nannte drei Zutaten: eine verzögerte Delete-Mutation, einen Toast mit „Rückgängig"-Aktion, und beim Rückgängig ein Abbrechen der Mutation samt Wiederherstellung des lokalen Zustands.

Zwei Annahmen darin halten der Realität nicht stand. „Lokalen Zustand wiederherstellen" setzt voraus, dass etwas passiert ist, das sich zurücknehmen ließe — bei einer Mutation, die nie gefeuert hat, gibt es nichts wiederherzustellen. Schwerer wiegt: Beim Kalender ist „ein Delete" keine einzelne Operation, sondern drei. `applyDeleteScope` schreibt je nach gewähltem Scope eine Exception, kürzt die RRULE oder löscht die Master-Zeile ([recurrence.ts](../features/calendar/recurrence.ts)). Keine der drei ließe sich verlässlich zurück-mutieren — eine rückgängig gemachte RRULE-Kürzung bräuchte die exakte Regel von vorher, eine rückgängig gemachte Exception die gelöschte Zeile samt ihrer alten Id zurück. Eine Mutation, die nie feuert, muss dagegen nicht zurückgenommen werden. Das ist der Kern des gewählten Ansatzes (Decision 1).

Gebaut wurde dafür ein gemeinsamer Store (`features/shared/pendingDeletes.ts`) mit einem `AppState`-Hook (`useFlushPendingDeletes.ts`), je ein Feature-Selektor mit eigenem Cast und eigenem Filter für Termine (`features/calendar/pendingDeletes.ts` mit `usePendingEventDeletes`/`withoutPendingDeletes`, dazu `undoDeleteMessage.ts` für die Serien-Toast-Message als reine, mit injiziertem `Translate` getestete Funktion — Muster aus [ADR-020](#adr-020--sample-daten-lesen-ihre-copy-aus-sample-und-bekommen-translate-injiziert-statt-das-globale-t-zu-greifen-2026-08-25)) und Aufgaben (`features/tasks/pendingDeletes.ts` mit `usePendingTaskIds`/`withoutPendingTaskDeletes`, dem Geschwister der Kalender-Funktion), sowie ein Aufruf-Hook, der beides mit dem Toast verbindet (`app-sections/shared/useUndoableDelete.ts`). Der [Toast](../app-sections/shared/Toast.tsx) aus ADR-025 bekommt hier seinen ersten Aufrufer — das erlaubt an zwei Stellen eine saubere Entscheidung statt eines Kompromisses mit Bestandsverhalten (Decisions 8 und 9).

### Decisions

1. **Verzögern statt Wiederherstellen.** Ein Re-Insert nach dem Löschen scheidet aus drei Gründen aus: Er bräuchte neue Ids, verlorene Reminder- und Exception-Zeilen ließen sich nicht zurückholen, und bei einer Serie ist er praktisch nicht rekonstruierbar, weil `applyDeleteScope` je nach Scope eine Exception schreibt, die RRULE kürzt oder die Master-Zeile löscht (siehe Context). Statt zu löschen und bei Bedarf wiederherzustellen, wird die Mutation erst nach Ablauf des Fensters ausgeführt — bis dahin ist nichts passiert, was rückgängig zu machen wäre.

2. **Verstecken statt Cache-Manipulation.** Der Store hält, was „im Fenster" ist; die beiden Listen-Hooks (`useFamilyEvents`, `useFamilyTasks`) filtern es heraus. Rückgängig entfernt den Eintrag — es gab nie eine Cache-Änderung, die zurückzunehmen wäre. Die naheliegende Alternative — optimistisch aus dem Cache patchen, einen Snapshot merken, bei Undo zurückschreiben — scheitert am Kalender: Der Range-Cache hält **Master-Zeilen**, keine Occurrences. Ein `scope: "this"`-Delete auf einer Serie müsste eine synthetische Exception in die gecachte Zeile schreiben, damit `expandEvents` die Occurrence fallen lässt — also Server-Semantik im Client nachbauen. Dazu überholt jeder Refetch im Fenster den Snapshot, und das Undo schriebe veraltete Daten zurück.

3. **`target: unknown` mit einem Cast pro Feature.** Ein typisiertes Union in `features/shared` müsste `EditScope` aus `features/calendar` importieren und damit die Abhängigkeitsrichtung umdrehen (`features/tasks` importiert bereits `features/shared`). Eine generische Store-Fabrik pro Feature wäre voll typisiert, bräuchte aber eine Registry, damit `flush()` alle Instanzen erreicht — mehr Maschinerie als der eine Cast wert ist. `kind` ist der Diskriminator, der ihn absichert; jedes Feature macht ihn genau einmal, in seinem eigenen Selektor — `usePendingEventDeletes` in `features/calendar/pendingDeletes.ts`, `usePendingTaskIds` im gleichnamigen Modul unter `features/tasks/`.

4. **Der Timer gehört dem Store, nicht dem Toast.** Der Toast bekommt `durationMs` und zeichnet den Countdown, ist aber reine Darstellung. Hinge der Commit am Toast-Lebenszyklus, entschiede die Stapel-Obergrenze (`stack.max: 2`) mit darüber, ob eine Löschung stattfindet — ein dritter Toast verdrängt den ältesten, und mit ihm die Löschung.

5. **`flush` läuft nur auf `background`, nicht auf `inactive`.** Wechselt die App in den Hintergrund, werden alle offenen Löschungen sofort committet. Das **verengt** den App-Kill-Fall, beseitigt ihn aber nicht: `flush()` stößt die Requests nur an und hält die App nicht am Leben — iOS suspendiert kurz nach `applicationDidEnterBackground`, und `commit()` wartet auf ein nacktes `fetch` ohne Background-Task. Ohne den Listener bliebe das Fenster dagegen vollständig offen: Ein App-Kill verschluckte die Mutation, das Item wäre lokal weg und käme beim nächsten Refetch kommentarlos zurück. Der `AppState`-Listener reagiert dafür ausdrücklich nur auf `background`, nicht auf `inactive`: Auf iOS tritt `inactive` auch beim Herunterziehen des Kontrollzentrums, bei einer eingehenden Anruf-Einblendung und in der App-Switcher-Vorschau auf. Dort zu committen nähme dem Nutzer das Undo-Fenster weg, ohne dass er die App tatsächlich verlassen hätte. **Auf Web hängt der Listener gar nicht erst ein.** `react-native-web` kennt nur `active` und `background` und bildet `visibilitychange → hidden` direkt auf `background` ab — Tab-Wechsel, Fenster minimieren und Bildschirmsperre sind dort also genau das, wovon `inactive` auf iOS ausgenommen wurde. Ein Tab-Wechsel für zwei Sekunden hätte das Undo-Fenster geschlossen und die Löschung committet; die Begründung dieses Absatzes trägt auf Web damit nicht, und `useFlushPendingDeletes` kehrt dort um, bevor es registriert.

6. **Der Bestätigungsdialog bleibt, Undo kommt dazu.** Bewusste Produktentscheidung gegen die übliche Lesart, nach der eine Undo-Möglichkeit die Bestätigung ersetzt. Beim Serientermin wählt der Dialog ohnehin den Umfang (dieser / ab hier / alle) und lässt sich deshalb nicht ersatzlos streichen; und ein zweiter Ausstieg schadet bei einer Löschung nicht. Die Kosten sind ein zusätzlicher Tap, den der Bestand schon hatte.

7. **Fünf Sekunden statt der 3200 ms aus dem Pattern.** Die 3200 ms, die das Toast-Pattern für die `success`-Variante nennt, gelten für eine Bestätigung, die man nur zur Kenntnis nimmt. Hier muss der Nutzer den Toast bemerken, lesen, hinlangen und treffen — während der Screen sich unter ihm bereits gewechselt hat, weil sofort zurücknavigiert wird.

8. **Variante `success`, nicht `info` — wegen des Glyphs.** `info` trägt in `Toast.tsx` das `sparkles`-Icon, und Funkeln ist in dieser Designsprache an KI vergeben. Eine Löschbestätigung mit KI-Icon wäre falsch; `check` (die `success`-Variante) sagt korrekt „was du wolltest, ist passiert".

9. **Bewusste Pattern-Abweichung: Ein Toast mit Aktion läuft hier ab.** Die Pattern-Regel aus ADR-025 (Decision 5) lautet „ein Toast mit Aktion läuft nie ab", weil der Countdown sonst dem Nutzer den Knopf wegnähme, wegen dem der Toast da ist. Hier gilt das Gegenteil: Das Ablaufen **ist** die Semantik — der Toast sagt dem Nutzer, wie lange die Ausstiegsluke offen ist. Der Aufruf übergibt `durationMs` deshalb ausdrücklich, und der explizite Wert gewinnt ohnehin laut Regel 1 in `toastStore.ts`.

10. **Ein Druck auf die Toast-Aktion schließt den Toast.** [Toast.tsx](../app-sections/shared/Toast.tsx) rief bis hierher nur `entry.action.onPress`; der Toast bliebe nach „Rückgängig" stehen, obwohl seine Frage beantwortet ist. Weil dieses Feature der erste Aufrufer der Komponente ist (siehe Context), wird das zum **Standardverhalten** statt zu einem Flag — es gibt keine Aktion, nach der ein Stehenbleiben richtig wäre, und ein Schalter mit genau einer sinnvollen Stellung ist keine Option, sondern eine Falle. Geschlossen wird über `close()`, also mit Ausblend-Animation, nicht über `dismiss()`. Die Entscheidung steht hier und nicht nur im Code-Kommentar, weil sie eine **geteilte** Komponente dauerhaft festlegt und damit jede künftige Toast-Aktion bindet, die nichts mit dem Löschen zu tun hat.

11. **`useEvent` wird ausdrücklich nicht gefiltert.** Der Detail-Fetch mit eigenem Query-Key (`calendarKeys.one`) kennt die offenen Löschungen nicht — direkt darüber wirbt `useFamilyEvents` damit, dass es sie herausfiltert. Am Code liest sich diese Asymmetrie wie ein Versehen; sie ist keins. Ihn mitzufiltern hieße, den Detail-Screen für die Dauer des Fensters auf „nicht gefunden" zu werfen, obwohl der Nutzer ihn gerade verlässt — erreichbar wäre der Zustand ohnehin nur per Deep Link auf einen Termin, den man in derselben Sitzung eben gelöscht hat. Bei Aufgaben stellt sich die Frage nicht: `useTask` ist ein Selektor **auf** `useFamilyTasks` und filtert deshalb automatisch mit.

### Consequences

- **Die Bestätigungs-Copy war unwahr geworden und wurde korrigiert.** `cal.delete.confirmBody` und `hw.delete.confirmBody` sagten „Diese Aktion kann nicht rückgängig gemacht werden." — seit diesem Feature stimmt das nicht mehr. Beide Keys stehen **nicht** in [docs/COPY.md](./COPY.md) (nur `child.deleteConfirmMsg` führt dort dieselbe Aussage, für ein Profil, das dieses Feature nicht anfasst) — das Handoff-Bundle bleibt also unangetastet.
- **Der Fehlerfall meldet jetzt per Toast statt per `Alert`.** Schlägt die verzögerte Mutation fehl, steht der Nutzer längst auf einem anderen Screen; ein `Alert.alert` fünf Sekunden später wäre ein Überfall. Stattdessen verschwindet der Pending-Eintrag (das Item ist im selben Moment wieder da) und ein `error`-Toast mit den bestehenden Keys `cal.delete.error`/`hw.delete.error` erscheint. Fehler-Toasts laufen nie ab.
- **`cal.delete.deleting`/`hw.delete.deleting` sind entfallen**, zusammen mit den `isPending`-Guards und der Deaktivierung an beiden Löschknöpfen (`EventDetailScreen`, `TaskEditScreen`): `deleteMutation.isPending` wird nie mehr sichtbar wahr, weil der Screen weg ist, bevor die Mutation überhaupt startet.
- **Die Timer-Leiste ist nachgezogen, `solid` weiterhin nicht.** `progressBar` stand seit ADR-024 in `DS.components.toast` und in `patterns/toast.md`, war aber nicht Teil von ADR-025. Beim Undo ist der Countdown zum ersten Mal funktional statt dekorativ — er sagt, wie lange „Rückgängig" noch greift. `solid` bleibt offen, weil sein einziger vorgesehener Anlass (der Allergie-Konflikt im Essensplaner) weiterhin aussteht.
- **Meal-Plan-Einträge sind mangels Mutationen außen vor.** `features/meals/` hat keine einzige Mutation — es gibt dort noch gar kein Löschen, also auch nichts, das rückgängig zu machen wäre. Das ist eine bewusste Abgrenzung, kein offener Punkt.
- **Die Konflikt-Prüfung im `EventCreateScreen` zieht automatisch mit.** Weil der Filter in `useFamilyEvents` sitzt und nicht im Screen, zählt ein Termin im Löschfenster dort nicht mehr als Konflikt. Dasselbe gilt fürs Dashboard, das denselben Hook liest.
- **Eine neue Testdatei sichert die Grundannahme des Features ab.** `features/tasks/mutateAsyncSurvivesUnmount.test.ts` hält direkt gegen `@tanstack/query-core` fest, dass `mutateAsync` seinen `onSettled`-Callback auch nach dem Unsubscribe (dem Unmount-Ersatz) noch ausführt — genau der Zustand, in dem sich der auslösende Screen befindet, wenn der Fünf-Sekunden-Timer abläuft. Bräche ein künftiger Dependency-Bump diese Garantie, wäre der Fehler lautlos: Das Item ist zu diesem Zeitpunkt nur lokal versteckt (der Pending-Delete-Filter blendet es aus) und käme beim nächsten Refetch kommentarlos zurück — ohne Fehler, ohne Log, ohne Toast.

## ADR-027 — Optimistische Kalender-Updates: ein Occurrence-Overlay auf der Anzeige, keine Cache-Patches (2026-08-31)

### Status

Accepted. Baut auf dem Undo-Fenster aus [ADR-026](#adr-026--rückgängig-nach-dem-löschen-verzögern-statt-wiederherstellen-2026-08-31) auf: Löschen zeigt sich dort bereits sofort. Hier kommen Anlegen und Bearbeiten dazu. Keine Supersession.

### Context

Alle drei Kalender-Mutationen liefen bislang auf invalidate-and-refetch: `useCreateEvent`, `useUpdateEvent` und `useDeleteEvent` werfen ihr `invalidateQueries` in `onSuccess` und warten auf den Refetch. `docs/TODO.md` führte das seit der Kalender-V1 (ADR-008) als offenen Punkt.

Zwei Annahmen des Auftrags hielten der Realität nicht stand. **Löschen ist bereits sofort** — seit ADR-026 blendet `useFamilyEvents` einen Termin im Undo-Fenster aus, das Ziel ist dort auf anderem Weg erreicht. Und ein `onMutate`, das den Cache patcht, trifft nicht, was die UI zeigt: Der Query-Cache hält **Master-Zeilen**, die Oberfläche zeigt **Occurrences**, und dazwischen liegt `expandEvents`.

Im Haus gibt es dazu eine Gegen-Präzedenz: `useCreateTask`s Docstring lehnt Optimismus für das Anlegen ausdrücklich ab, mit drei Gründen — erfundene Id, fehlende gejointe Typ-Zeile, ein Rollback, der dem Nutzer das gerade Angelegte wieder wegnimmt. Zwei dieser Gründe entfallen beim Kalender (Decision 4).

Umgesetzt wurde ein kalender-eigener Store (`features/calendar/optimisticEvents.ts`, `useOptimisticEventsStore`) mit zwei Eintragsarten — `create` (eine synthetische Master-Zeile) und `update` (Event-Id, Occurrence-Datum, Scope, `EventChanges`) —, zwei reinen Anwendungsfunktionen (`applyOptimisticChanges`, `withOptimistic`) und einer Komposition (`visibleOccurrences`), die das Overlay mit dem bestehenden Pending-Delete-Filter aus ADR-026 verkettet. Verdrahtet ist das in `useCreateEvent` (`features/calendar/createMutation.ts`) und `useUpdateEvent` (`features/calendar/mutations.ts`); `EventCreateScreen.tsx` und `EventEditScreen.tsx` schließen jetzt sofort und melden einen Fehlschlag per Toast.

### Decisions

1. **Anzeige modellieren, nicht Speicherung.** Das Overlay liegt auf dem expandierten Occurrence-Strom, nicht auf den gecachten Master-Zeilen. Die Alternative — `onMutate` mit `setQueriesData` über alle `calendarKeys.range`-Einträge, wie `patchTaskCaches` es bei den Aufgaben tut — scheiterte an derselben Stelle wie beim Löschen: Um eine Änderung an _einer_ Occurrence sichtbar zu machen, müsste eine `event_exceptions`-Zeile synthetisiert werden, für `forward` die Serie gespalten — die Client-Nachbildung von `applyEditScope`, die ADR-026 Decision 2 für `applyDeleteScope` bereits verworfen hat. Dazu überholt jeder Refetch im offenen Fenster einen Snapshot-basierten Rollback.

2. **`useDeleteEvent` bleibt unangetastet.** Das Ziel ist dort bereits erfüllt: Ein gelöschter Termin verschwindet sofort, weil das Undo-Fenster aus ADR-026 ihn ausblendet. Ein `onMutate` nachzurüsten brächte keine sichtbare Verbesserung und holte die verworfene Client-Nachbildung zurück.

3. **Näherung statt Exaktheit bei Serien — aber nur, solange sie sichtbar zurechtrückt.** Die optimistische Anzeige muss gut aussehen, nicht dem entsprechen, was der Server schreibt; der Refetch korrigiert innerhalb einer Sekunde. Konkret nicht abgedeckt: eine per Exception verschobene Occurrence im `forward`-Fall — das Overlay vergleicht aufgelöste Daten, der Server rechnet auf Regel-Daten. Dieselbe Divergenz ist für den Lösch-Filter bereits in `docs/TODO.md` notiert; sie ist selbstheilend und kostet nur ein sichtbares Zurechtrücken.

   **Die Grenze dieser Näherung zog die Schluss-Review** (`all`/`forward` mit geändertem **Datumsanteil**). Der Server schreibt `changes.start_at` per `updateMaster` in `events.start_at` — und das ist `dtstart` der RRULE, die ganze Serie wandert also mit. Das Overlay kann nur die Tageszeit neu verankern und lässt jedes Occurrence-Datum stehen. Nachgerechnet an einer monatlichen Serie am 5., verschoben auf den 7.10.: Das Overlay zeigt `[09-05, 10-05, 11-05]`, der Refetch liefert `[10-07, 11-07, 12-07]`. Das ist kein Zurechtrücken mehr, sondern die Anzeige der **Nicht-Änderung genau der Eigenschaft, die der Nutzer geändert hat** — „Elternabend verschiebt sich auf den 7." → Datum ändern → „Alle Termine", und im Kalender steht alles unverändert. Der Nutzer hält das Speichern für fehlgeschlagen, eine Sekunde später springt die Serie. Deshalb bekommt dieser Fall **gar keinen** optimistischen Eintrag; entschieden wird das in `canApplyOptimistically` (`features/calendar/optimisticEvents.ts`), einer reinen Funktion neben `applyOptimisticChanges`, damit die Fallunterscheidung ohne React testbar ist. Die frühere Formulierung „jede Occurrence bekommt die neue Tageszeit und **behält ihr Datum**" (Spec §2.3) stimmte nur für eine reine Uhrzeit-Änderung und ist dort korrigiert.

4. **Anlegen ist hier optimistisch machbar, anders als bei Aufgaben.** Von den drei Gründen in `useCreateTask`s Docstring entfallen zwei: Die gejointe Typ-Zeile ist da — der Anlegen-Screen ruft `useEventTypes()` ohnehin, `onMutate` liest sie warm aus dem Query-Cache —, und der Rollback nimmt dem Nutzer nichts, weil der Fehler-Toast die Eingaben hält und erneut schickt (Decision 5). Es bleibt die erfundene Id. Sie kommt aus einer **Modul-Sequenz** (`optimistic-<n>`), nicht aus Formularwerten — eine naheliegende Alternative, eine deterministische Id aus Startzeit und Typ, kollidierte real: Der Anlegen-Screen setzt beide Felder beim Öffnen auf feste Defaults (09:00, Typ `family`), zwei schnell hintereinander angelegte Termine trugen dieselbe Id und kollidierten im React-Key (`${eventId}-${occurrenceDate}-${date}`) von `KalenderScreen` und `DashboardScreen` — eine der beiden Occurrences verschwand bis zum Refetch. Die Sequenz-Id lebt ohnehin nur Sekundenbruchteile; eine Kollision über einen App-Lauf hinweg gibt es nicht.

5. **Der Fehler-Toast kommt aus dem Screen, nicht aus dem Hook, und nicht aus einem Per-Call-Callback.** `features/*` darf nicht aus `app-sections/*` importieren, wo `useToast()` liegt. Und ein Per-Call-`onError` liefe nie: Das Sheet ist unmontiert, bevor die Mutation antwortet, und TanStack Query ruft Per-Call-Callbacks dann nicht mehr — festgehalten in `features/tasks/mutateAsyncSurvivesUnmount.test.ts`. Beide Screens rufen deshalb `mutateAsync(vars).catch(…)` in einer Closure, die den Unmount übersteht, und die Retry-Aktion des Toasts schickt dieselben `vars` erneut. Derselbe Bau wie `useUndoableDelete` aus ADR-026.

6. **Keine visuelle Sonderbehandlung der optimistischen Occurrence.** Kein Ausgrauen, kein Spinner, kein Platzhalter-Stil — sie soll echt aussehen, das ist der Zweck. Bleibt sie es nicht, sagt es der Toast. Als Folge verlieren `cal.create.saving` und `cal.edit.saving` ihre letzte Verwendung und entfallen mit ihren Keys: Beide Sheets schließen jetzt sofort, statt einen Ladezustand zu zeigen.

7. **`useEvent` bekommt kein Overlay.** Der Detail-Screen liest einen eigenen Query-Key (`calendarKeys.one`). Ihn mitzupatchen hieße, dasselbe Overlay ein zweites Mal anzuwenden, für einen Screen, den der Nutzer im selben Moment verlässt — erreichbar wäre die Abweichung nur, wenn er innerhalb des Refetch-Fensters zurück in die Detailansicht navigiert.

8. **Zwei Overlays, nicht eins.** Pending-Deletes (ADR-026) und optimistische Änderungen operieren auf demselben Occurrence-Strom und haben verwandte Form; sie zu vereinen wäre der sauberere Zug. Bewusst nicht jetzt: Der Pending-Delete-Store ist gerade durch eine vollständige Review-Runde gegangen, und Löschen stand in diesem Auftrag nicht zur Disposition. Als Follow-up in `docs/TODO.md` festgehalten, fällig beim dritten Overlay.

9. **Erst filtern, dann patchen.** Eine Löschung gewinnt gegen eine gleichzeitige Bearbeitung: `visibleOccurrences` (`features/calendar/optimisticEvents.ts`) wendet zuerst `withoutPendingDeletes`, dann `withOptimistic` an. Der Grund ist ein Datumsproblem, kein Stilproblem: Ein Update mit Scope `this`, das einen Termin auf ein anderes Datum verschiebt, schreibt `occurrenceDate` neu. Liefe der Patch **vor** dem Filter, verglicht der Löschfilter das **neue** Datum gegen das **alte**, das die offene Löschung trägt — der Vergleich schlägt fehl, und die gelöschte Occurrence taucht verschoben wieder auf. In der gewählten Reihenfolge trifft der Löschfilter die Occurrence dagegen noch unter ihrer ursprünglichen Identität. Der einzige denkbare Nachteil — die Occurrences eines optimistischen Creates könnten den Löschfilter umgehen — ist unerreichbar, weil ein optimistischer Create eine synthetische Id trägt, die keine Löschung adressiert; der Fall ist damit ohne Kosten. Er bleibt schmal (dieselbe Occurrence müsste zugleich eine offene Löschung und eine offene Bearbeitung tragen, Letzteres nur per Deep Link ins Bearbeiten-Sheet während des Undo-Fensters erreichbar), aber ein Test hält ihn fest.

   Die Reihenfolge stand während der Umsetzung zweimal falsch in der Spezifikation, bevor sie diesen Stand erreichte. Die erste Fassung schrieb die umgekehrte Reihenfolge vor (erst patchen, dann filtern) und begründete sie damit, andersherum bliebe ein gelöschter Termin sichtbar, weil der Patch ihn wieder einführe — eine unwahre Behauptung: `withOptimistic` bildet im Patch-Zweig nur ab (`.map`) und fügt nie hinzu. Die zweite Korrektur betraf dann die Reihenfolge selbst, aus dem oben beschriebenen Grund. Zwei falsche Fassungen für denselben Satz Code sind der Beleg, wie leicht sich diese Reihenfolge unbemerkt umdreht.

   Die Reihenfolge lebt deshalb in einer eigenen Funktion, nicht inline im Hook — das ist eine Frage der Testbarkeit, keine Stilfrage. Inline im Hook könnte ein Test die Reihenfolge nur nachbauen; ein nachgebauter Test bleibt grün, wenn jemand den Hook zurückdreht. Genau das ist während der Umsetzung zweimal passiert, bevor `visibleOccurrences` als eigenständig testbare Funktion entstand.

### Consequences

- **Beide Sheets schließen sofort statt einen Ladezustand zu zeigen.** `EventCreateScreen` und `EventEditScreen` rufen `router.back()`, bevor die Mutation überhaupt feuert — der Termin bzw. die Änderung steht dank `onMutate` schon im Kalender und im Dashboard, weil beide denselben `useFamilyEvents`-Hook lesen.
- **Ein Fehlschlag meldet sich per Toast mit Retry, statt die Eingaben im offenen Sheet zu halten.** Der Nutzer steht zu diesem Zeitpunkt längst auf einem anderen Screen; die Retry-Aktion schickt dieselben Formularwerte erneut, statt ein Sheet mit den alten Eingaben wieder zu öffnen.
- **Der Inline-Fehlerblock in beiden Event-Screens war seit diesem Feature tot** (`{createMutation.error ? … }` in `EventCreateScreen.tsx`, `{updateMutation.error ? … }` in `EventEditScreen.tsx`): Beide Bedingungen konnten nicht mehr rendern, weil beide Screens wegnavigieren, bevor die Mutation settlet. Zunächst als Follow-up in `docs/TODO.md` festgehalten statt nebenbei entfernt — das war falsch, und die Schluss-Review hat es zurückgenommen: Beide Blöcke sind gelöscht, der TODO-Eintrag mit ihnen (siehe den Punkt oben).
- **`description` überlebt einen `this`-Patch nicht.** `expandEvents` liest das Feld immer von der Master-Zeile ([expand.ts](../features/calendar/expand.ts)), auch bei einer `modified`-Exception — `applyOverride` kennt `description` nicht. Der Server schreibt eine per Occurrence geänderte Beschreibung zwar ins Override-JSON, die Anzeige übernimmt sie aber nie. `applyOptimisticChanges` bildet deshalb bei Scope `this` bewusst weiter die **alte** Beschreibung ab, obwohl `changes.description` die neue trägt — ein Patch, der die neue zeigte, erzeugte genau das Flackern, das dieses Feature abstellen soll (erst da, dann vom Refetch weggenommen). Das Overlay spiegelt, was `expandEvents` anzeigt, nicht, was der Server schreibt.
- **`all`/`forward` mit geändertem Datum bekommt gar keinen optimistischen Eintrag** (Decision 3). Das Overlay zeigte dort die Nicht-Änderung; die Enthaltsamkeit ist dieselbe wie bei `vars.recurrence` darunter.
- **Der Overlay-Store hat einen Watchdog und wird beim Abmelden geleert.** Die Spec begründete den fehlenden Watchdog damit, der Eintrag lebe „genau so lange wie die Mutation" — genau diese Annahme hatte ADR-026 für den Pending-Delete-Store bereits geprüft und verworfen: `features/supabase/client.ts` setzt dem `fetch` kein Timeout, hinter einem Captive Portal settelt eine Anfrage weder, noch lehnt sie ab, und hier wartet `onSettled` zusätzlich auf den Refetch. Ohne Obergrenze stünde ein nie gespeicherter Termin für den Rest der Sitzung im Kalender **und** im Dashboard, ohne Toast und ohne Log. Der Timer sitzt am Store (`add(payload, timeoutMs)`, `OPTIMISTIC_TIMEOUT_MS` = 30 s wie `COMMIT_TIMEOUT_MS`), nicht im Hook: Der Hang liegt in der `mutationFn`, ein `Promise.race` im Hook käme also gar nicht mehr zum Zug — und ein Timer am Eintrag deckt jeden künftigen Aufrufer mit ab. Die Mutation wird ausdrücklich **nicht** abgebrochen; danach bestimmen wieder die Serverdaten, was angezeigt wird. `useSignOut` (`features/auth/mutations.ts`) räumt den Store als **dritten** Modul-Store neben `qc.clear()` und `flush()` ab — sonst stünde der Termin des Vorgängers im Kalender des nächsten Familienmitglieds auf demselben Gerät, mit Titel, Ort und Kind-Zuordnung. Die Importrichtung stimmt (`features/auth` → `features/calendar`, nie umgekehrt); importiert wird direkt aus `features/calendar/optimisticEvents`, weil das Barrel über `./hooks` das nativewind-Runtime hereinzöge.
- **`onSettled` invalidiert nur bei Erfolg.** Bei einem Fehler ist serverseitig nichts passiert, der Refetch brächte dieselben Daten zurück — und er kostet mehr als nichts: TanStack ruft `onError` → `await onSettled` → **dann erst** lehnt `mutateAsync` ab. Der Rollback liefe also sofort, der Fehler-Toast wartete aber hinter einem Refetch, der bei toter Verbindung mit `retry: 1` und Backoff ins Leere läuft; im Funkloch sähe der Nutzer seinen Termin kommen und wieder gehen, ohne ein Wort dazu.
- **Ein optimistischer Termin ist nicht antippbar.** Beide Listen machen jede Occurrence zu einem `Pressable`, der `/event/[id]` mit `occ.eventId` öffnet — für einen optimistischen Create ist das `"optimistic-7"`, `fetchEventById` schickte das gegen eine `uuid`-Spalte und PostgREST antwortete `22P02 invalid input syntax for type uuid`. `KalenderScreen` und `DashboardScreen` prüfen deshalb `isOptimisticEventId` und tun für die ein, zwei Sekunden bis zum Refetch nichts. Die beiden Alternativen wurden verworfen: Eine echte UUID als synthetische Id führte in einen ebenso toten „nicht gefunden"-Screen und nähme der Id ihre Erkennbarkeit im Log (Decision 4); `mapEventError` im Detail-Screen allein verhinderte die unnötige Navigation nicht — er ist trotzdem gesetzt, weil eine rohe englische Datenbankmeldung in einer deutschen Oberfläche unabhängig davon nichts zu suchen hat.
- **Die toten Inline-Fehlerblöcke sind entfernt** (`EventCreateScreen.tsx`, `EventEditScreen.tsx`). Der Punkt darunter hielt sie als Follow-up fest; die Schluss-Review hat das zurückgenommen — beide Bedingungen konnten seit diesem Feature nicht mehr rendern und zeigten überdies `error.message` roh, dieselbe Klasse wie der Detail-Screen.
- **Eine Regeländerung (`vars.recurrence`) wird nicht optimistisch abgebildet.** Ändert der Nutzer den Rhythmus einer Serie, verschieben sich die Occurrence-Termine selbst — das vorherzusagen hieße, die RRULE-Expansion für eine ungespeicherte Regel zu fahren. Der Refetch bringt es eine Sekunde später; bis dahin zeigt der Kalender die alten Termine mit den neuen Feldern.
- **`features/calendar/hooks.ts` ist unter `bun test` nicht ladbar.** Es zieht über `useTheme` das `nativewind`-Runtime herein, dessen `react-native-css-interop` beim Modul-Laden unter Bun scheitert. `useCreateEvent` (`features/calendar/createMutation.ts`) liest den Event-Typ deshalb direkt aus dem Query-Cache (`qc.getQueryData`) statt `useEventTypes()` aus `./hooks` zu importieren — ein Import aus `./hooks` zöge das defekte Runtime in jede Testdatei, die `features/calendar/createMutation.ts` erreicht.

## ADR-028 — Realtime für den Kalender: ein Kanal pro Familie, DELETE bleibt unzuordenbar (2026-09-01)

### Status

Accepted. Erste von drei Realtime-Iterationen (Issues #50 → #51 → #52). Keine Supersession; ergänzt ADR-004, das Realtime-Subscriptions ausdrücklich als not-MVP führte.

### Context

`events` und `event_exceptions` waren nicht Teil der Publikation `supabase_realtime`; Änderungen erreichten einen zweiten angemeldeten Client erst beim nächsten Refetch. Der Auftrag nannte drei Zutaten — Replikation aktivieren, Kanäle definieren, Test-Subscription in einem Debug-Screen.

Zwei seiner Annahmen trafen so nicht zu. Realtime ist auf einem Supabase-Projekt bereits an; zu tun war, zwei Tabellen in eine bestehende Publikation aufzunehmen. Und zwei Tabellen brauchen keine zwei Kanäle: Ein Supabase-Kanal trägt beliebig viele `postgres_changes`-Bindings.

Umgesetzt wurde eine idempotente Migration (`20260901083335_realtime_calendar.sql`), ein Modul `features/calendar/realtime.ts` mit reinen Funktionen, einer React-freien Kernfunktion und einem dünnen Hook, sowie ein Dev-Screen unter `app/debug/realtime.tsx`.

### Decisions

1. **Fundament, nicht Live-Sync.** `useFamilyEvents` bleibt unangetastet. Eine eingehende Invalidierung müsste sich mit zwei bestehenden Overlays vertragen — den offenen Löschungen aus [ADR-026](#adr-026--rückgängig-nach-dem-löschen-verzögern-statt-wiederherstellen-2026-08-31) und dem optimistischen Occurrence-Overlay aus [ADR-027](#adr-027--optimistische-kalender-updates-ein-occurrence-overlay-auf-der-anzeige-keine-cache-patches-2026-08-31). Ein Realtime-Refetch mitten im Undo-Fenster darf den gerade gelöschten Termin nicht zurückholen; das ist keine Zeile nebenbei, sondern Issue #51.

2. **Ein Topic, zwei Bindings.** `calendar:<familyId>` trägt beide Tabellen. Zwei Topics kosteten zwei WebSocket-Abonnements pro Client und zwei Zustände für etwas, das nur gemeinsam gebraucht wird — getrennt abonnieren will sie niemand.

3. **`family_id` wird nicht auf `event_exceptions` denormalisiert.** Der Reiz wäre Symmetrie: beide Bindings serverseitig gefiltert. Der Gewinn wäre allein Bandbreite — RLS filtert INSERT und UPDATE dort bereits über die `exists (… events … current_family_id())`-Policy —, und den einzigen wirklich unsauberen Fall (DELETE) löste die Spalte nicht mit, weil RLS dort gar nicht erst läuft. Dafür kostete sie eine Schema-Änderung an einer bestehenden Tabelle samt Backfill und Synchron-Trigger.

4. **Die DELETE-Lücke steht im Typ, nicht in einem Kommentar.** Postgres Changes wendet RLS nicht auf DELETE an — eine gelöschte Zeile lässt sich nicht mehr gegen eine Policy prüfen —, und der Payload trägt nur den Primärschlüssel. Das heißt zweierlei: Ein Client sieht Lösch-Ereignisse **fremder** Familien (nur die Row-Id — keine Titel, keine Orte, keine Kind-Zuordnung), und er kann eine gelöschte Exception nicht ihrem Event zuordnen. `CalendarChange.eventId` ist deshalb `string | null` und bei DELETE immer `null`, sodass #51 die Fallunterscheidung nicht übersehen **kann**. Der Debug-Screen benennt sie zusätzlich sichtbar, damit ein leeres Feld nicht als Fehler des Screens gelesen wird.

5. **Reine Kernfunktion, dünner Hook.** Nicht Stil, sondern die einzige Form, in der das Modul hier prüfbar ist: Es gibt im Repo keinen Pfad, auf dem React-Komponenten unter `bun test` rendern — `@testing-library/react-native` liegt als devDependency und wird von keiner Suite benutzt, und `features/calendar/hooks.ts` ist über `useTheme` → nativewind-Runtime nicht einmal ladbar. `subscribeToCalendarChanges` nimmt den Client deshalb als Parameter; ein Test ersetzt ihn ohne `mock.module`.

6. **Kein `replica identity full`.** Bei aktivem RLS bleibt `payload.old` auf den Primärschlüssel beschränkt; die Einstellung erhöhte nur das WAL-Volumen. Im SQL kommentiert, damit #52 (Conflict-Detection) die Frage nicht ohne die Antwort neu stellt.

7. **Der Debug-Screen bleibt im Repo, und sein `__DEV__`-Guard sitzt im Screen.** #51 und #52 brauchen genau dieses Fenster in den Datenstrom; der Preis ist eine dauerhafte Route. Die naheliegende Absicherung — den `<Stack.Screen>`-Eintrag in `app/_layout.tsx` unter `__DEV__` stellen — wirkt **nicht**: Expo Router registriert Routen aus dem Dateisystem, die Layout-Deklaration setzt nur Optionen. `/debug/realtime` wäre im Release-Build weiterhin per Deep-Link und im Web-Bundle per URL erreichbar. Der Guard steht deshalb in `RealtimeDebugScreen` selbst (`if (!__DEV__) return <Redirect href="/" />`), als eigene äußere Komponente, damit die Hooks der inneren unbedingt laufen. Der `__DEV__`-Zweig im Settings-Sheet bleibt zusätzlich — er versteckt den Einstieg, der Guard schließt die Route.

8. **Keine `debug.*`-Keys in den i18n-Katalogen.** Die Kataloge tragen ausgelieferte Copy aus `docs/COPY.md`, einem nach Screens gegliederten Deck, das für ein Dev-Werkzeug keinen Eintrag hat und haben soll. Die Ausnahme steht als file-level `eslint-disable i18next/no-literal-string` mit Begründung sichtbar im Kopf der Datei, statt als Zeilen-Ausnahmen verteilt zu sein. Verwandt mit der `sample.*`-Abwägung aus ADR-020, dort mit umgekehrtem Ausgang: Fixtures brauchen übersetzbare Copy, ein Werkzeug nicht.

9. **`idle` ist abgeleitet, nicht gespeichert.** Die Spezifikation sah einen einzigen Status-State vor, den der Effekt bei fehlendem `familyId` auf `"idle"` zurücksetzt. Das ist ein Lint-Fehler (`react-hooks/set-state-in-effect`, in dieser Konfiguration ein Error) — und die Regel hat sachlich recht: Ohne `familyId` gibt es keine Subscription, deren Zustand man halten müsste. `useCalendarRealtime` hält deshalb nur `channelStatus` — den vom Server gemeldeten, nicht ableitbaren Teil — und gibt `familyId ? channelStatus : "idle"` zurück. Der Startwert ist `"subscribing"`, weil das der zutreffende Zustand ist, sobald ein `familyId` vorliegt und die Antwort noch aussteht. Bewusst **nicht** gelöst wurde die Regel durch eine Ausnahme: Sie trifft genau den Teil des Zustands, der ableitbar ist, und lässt den nicht ableitbaren unangetastet.

### Consequences

- **Der grüne Status beweist die Socket-Verbindung, nicht die Replikation.** Ein fehlendes Publikations-Mitglied ist kein Verbindungsfehler: Der Kanal meldet `subscribed`, es kommt nur nie ein Event. Genau deshalb zeigt der Debug-Screen Ereignisse statt nur einen Status.
- **Die Migration wurde in der Umsetzungssitzung nicht gefahren** — der Supabase-MCP-Server war dort nicht authentifiziert. Nach `apply_migration` greift der Versions-Abgleich aus `supabase/SETUP.md` §3: Der MCP-Server vergibt einen eigenen Timestamp und ignoriert den Dateinamen; bleibt die Divergenz stehen, hält die CLI die Migration für nicht angewendet und fährt bei `db push` die Basis-Migrationen erneut — die mit `drop table … cascade` beginnen.
- **`useCalendarRealtime` selbst ist ungetestet.** Nach dem Split ist er ein `useEffect` um `subscribeToCalendarChanges` plus eine Callback-Ref; alles Prüfenswerte liegt darunter. In `docs/TODO.md` festgehalten.
- **Kein sichtbares Scheitern nach dauerhaftem Verbindungsverlust.** Der Realtime-Client bringt seinen eigenen Reconnect mit; was fehlt, ist eine Rückmeldung an den Nutzer, wenn er dauerhaft nicht durchkommt. Für den Debug-Screen genügt die Status-Pille; für #51 ist es eine offene Frage und steht in `docs/TODO.md`.
- **Das Barrel `features/calendar/index.ts` exportiert das Modul mit**, Tests importieren aber weiter `./realtime` direkt — dieselbe Einschränkung, unter der `features/auth` schon `features/calendar/optimisticEvents` direkt importiert: Der Weg über das Barrel zöge `./hooks` und damit das nativewind-Runtime herein.

## ADR-029 — Der PAT-Header aus ADR-009 steht jetzt wirklich in `.mcp.json` (2026-09-01)

### Status

Accepted. **Ersetzt [ADR-009](#adr-009--supabase-mcp-authentifiziert-per-personal-access-token-statt-oauth-2026-07-28) nicht** — der dortige Beschluss war richtig und bleibt unverändert gültig. Er war nur nie umgesetzt.

### Context

Der Supabase-MCP-Server fiel wiederholt auf „keine Verbindung" — nicht dauerhaft, sondern immer wieder. `docs/TODO.md` hielt seit dem Context7-Setup ([ADR-012](#adr-012--context7-mcp-im-projekt-scope-api-key-optional-2026-08-13)) fest, dass das Repo von ADR-009 abweicht, und ließ zwei Deutungen offen: Header nie committet, oder stiller Rückschwenk auf OAuth ohne Supersede.

Die Diagnose beantwortet das eindeutig — **es war die erste Deutung, und sie ging tiefer als der TODO-Eintrag vermutete**. Beide Hälften von ADR-009 fehlten:

1. `git log -p -- .mcp.json` zeigt über **alle** Commits hinweg keinen `headers`-Block für Supabase. Der einzige `Authorization`-Treffer in der Historie gehört Context7. Der Header wurde nie geschrieben, nicht entfernt.
2. `.env.local` enthielt die Zeile `SUPABASE_ACCESS_TOKEN=` — vorhanden, aber **leer**. Selbst mit korrektem Header hätte nichts funktioniert.

Ohne Header nutzt Claude Code den OAuth-Flow, und genau den beschreibt ADR-009 auf dieser Maschine als defekt (Records mit `clientId`/`clientSecret`, aber leerem `accessToken`, ohne `refreshToken`, ohne `expiresAt`). Ein Grant ohne Refresh-Token trägt bis zum Ablauf und stirbt dann — das erklärt das _wiederkehrende_, nicht dauerhafte Symptom. Während der Diagnose war der Server `✔ Connected` und ein `get_project_url` lieferte eine Antwort; „funktioniert gerade" ist hier also kein Gegenbeweis, sondern der Normalfall zwischen zwei Ausfällen.

Nachgemessen statt angenommen (`POST … initialize` gegen `mcp.supabase.com`): ohne Header `401 {"message":"Unauthorized"}`, mit leerem Bearer `401 {"message":"Format is Authorization: Bearer [token]"}` — exakt das Fehlerbild, das ADR-009 seinerzeit protokollierte.

### Decisions

1. **Header nachtragen, ADR-009 nicht ablösen.** `.mcp.json` schickt `"Authorization": "Bearer ${SUPABASE_ACCESS_TOKEN}"`. Der TODO-Eintrag hatte den Entscheidungsbaum vorgezeichnet — „Header nachtragen **oder** ADR-009 ablösen" —, und die Klärung wählt den ersten Ast: Es gibt keine geänderte Entscheidung zu dokumentieren, nur eine unerledigte umzusetzen. Dieser ADR hält den Befund fest, damit die Lücke nicht ein drittes Mal als offene Frage auftaucht.

2. **Kein `:-`-Default, bewusst.** `${SUPABASE_ACCESS_TOKEN}` steht ohne Fallback, wie [ADR-012](#adr-012--context7-mcp-im-projekt-scope-api-key-optional-2026-08-13) Decision 3 es für Supabase bereits vorschreibt (Pflicht-Token, kein anonymer Modus). Die dortige _Begründung_ stimmt allerdings nicht: Eine nicht gesetzte Variable lässt die Expansion **nicht** scheitern. Claude Code lädt den Server, meldet in `claude mcp list` eine Missing-Variable-Warnung für genau diesen Server und sendet den unexpandierten Text `${SUPABASE_ACCESS_TOKEN}` wörtlich. Das ist hier sogar das bessere Verhalten und der eigentliche Grund, den Default wegzulassen: Die Warnung **benennt die fehlende Variable**, während `:-` sie zu einem stummen `401` verschluckte. ADR-012 bleibt unangetastet — seine Entscheidung (`:-` für einen optionalen Key) ist unabhängig von der Fehldiagnose weiterhin richtig, und eine inhaltliche Aussage wird nicht hineinkorrigiert. Die Verhaltensbeschreibung in [CLAUDE.md](../CLAUDE.md) wurde dagegen richtiggestellt.

3. **Der Header ist ab jetzt der einzige Auth-Weg — kein Netz darunter.** Laut Claude-Code-Doku hat ein konfiguriertes `headers.Authorization` Vorrang und schaltet den OAuth-Fallback ab: Weist der Server den Header zurück, wird die Verbindung als **failed** gemeldet, nicht als „braucht Authentifizierung", und es wird nicht auf OAuth zurückgefallen. ADR-009 Decision 4 hatte diesen Vorrang behauptet, ohne ihn je zu belegen — mangels Header. Er gilt, hat aber eine Konsequenz, die dort fehlte (siehe unten).

### Consequences

- **Ein leerer oder ungültiger PAT ist ab jetzt schlechter als vorher.** Bis zu diesem Commit fiel der Server auf OAuth zurück und lief zumindest zeitweise; jetzt schlägt er hart fehl. Wer den Header hat, **muss** einen Token haben — es gibt keinen Zwischenzustand mehr. Der Gegenwert gilt **unter einer Bedingung**: Supabase-PATs lassen sich mit Ablaufdatum anlegen — Preset-Dauer, freies Datum bis zu einem Jahr, oder `never expire`. **Nur bei `never expire` verschwindet das wiederkehrende Symptom wirklich.** Mit Ablaufdatum kehrt es am Stichtag zurück, dann ohne den OAuth-Fallback, der es bisher abgefedert hat — also als harter Fehlschlag statt als stiller. Wer ein Ablaufdatum wählt, braucht einen Erneuerungs-Termin; das Dashboard zeigt seit dem Usage-Tracking zusätzlich, welche Tokens ungenutzt sind.
- **Jeder Entwickler braucht einen eigenen Token** aus <https://supabase.com/dashboard/account/tokens> in `.env.local` (`.env.example` dokumentiert es). Unverändert gegenüber ADR-009, jetzt aber tatsächlich wirksam.
- **`.env.local` ist gitignored** — dieser Commit kann den Token also nicht mitliefern, nur den Platzhalter. Ein frischer Clone ohne Token bekommt die benannte Warnung aus Decision 2 statt eines stummen Fehlschlags.
- **Die kaputten OAuth-Records bleiben liegen**, wie ADR-009 Decision 4 es vorsah. Sie sind jetzt für Supabase wirkungslos (Header hat Vorrang); Stripe- und Expo-MCP hängen weiter am selben Defekt.
- **`read_only=true` bleibt weiterhin nicht gesetzt**, aus dem in ADR-009 genannten Grund — es kostete `execute_sql`-Schreibzugriff und `apply_migration`. Der PAT behält damit Account-Reichweite.

## ADR-030 — Live-Sync für den Kalender: Broadcast from Database, ein Familien-Topic, ein Mountpunkt (2026-09-02)

### Status

Accepted. Löst [ADR-028](#adr-028--realtime-für-den-kalender-ein-kanal-pro-familie-delete-bleibt-unzuordenbar-2026-09-01) in den Decisions 2, 3, 4 und 6 ab; 5, 7, 8 und 9 bleiben gültig. Zweite von drei Realtime-Iterationen (#50 → **#51** → #52).

### Context

[ADR-028](#adr-028--realtime-für-den-kalender-ein-kanal-pro-familie-delete-bleibt-unzuordenbar-2026-09-01) hatte das Fundament gelegt: `events` und `event_exceptions` lagen in der Publikation `supabase_realtime`, `features/calendar/realtime.ts` hielt einen `postgres_changes`-Kanal pro Familie, ein Dev-Screen zeigte den Strom. Angeschlossen war nichts — das war Issue #51.

Der Auftrag nannte vier Zutaten: `useFamilyEvents` um `supabase.channel(...).on(...)` erweitern, bei INSERT/UPDATE/DELETE invalidieren, beim Unmount aufräumen, Race-Conditions abfangen. Vier seiner Annahmen tragen so nicht. Die Subscription gehört **nicht** in `useFamilyEvents` — der Hook hat drei Aufrufer, zwei davon dauerhaft gemountet (Decision 5). Ein Race-Condition-Schutz gegen eigene Ereignisse wäre nicht nur unnötig, sondern schädlich (Decision 6). Ein DELETE ist über `postgres_changes` gar nicht zuzuordnen — der Grund, warum diese Iteration den Transport wechselt statt einen Hook zu erweitern (Decision 1). Und der tragfähige Teil der Arbeit liegt nicht im Client, sondern in der Datenbank.

Umgesetzt wurde eine idempotente Migration (`20260902065203_realtime_family_broadcast.sql`: Publikation zurücknehmen, `select`-Policy auf `realtime.messages`, eine Trigger-Funktion für beide Tabellen), die Sync-Schicht `features/realtime/` (`topic` · `normalize` · `subscribe` · `coalesce` · `reconnect` · `status` · `dispatch` · `useFamilyRealtime`), der Kalender-Mapper `features/calendar/realtimeKeys.ts`, `<SyncNotice />` auf Kalender und Dashboard und der Umbau des Debug-Screens. `features/calendar/realtime.ts` entfällt samt seinem Test; das Kalender-Barrel verliert den Re-Export und exportiert stattdessen `calendarInvalidationKeys`.

### Decisions

1. **Broadcast from Database statt Postgres Changes.** `postgres_changes` wendet RLS nicht auf DELETE an — Postgres kann eine bereits gelöschte Zeile nicht mehr gegen eine Policy prüfen. Das ist zweierlei: funktional keine gezielte Invalidierung (der Payload trägt nur die Row-Id, eine gelöschte Exception ist ihrem Event nicht zuzuordnen), datenschutzseitig Existenz und Zeitpunkt **fremder** Löschungen bei jedem angemeldeten Client — und dazu eine Lastverstärkung, weil jede Löschung irgendwo bei jedem Client einen Refetch auslöste. Ein `after`-Trigger sieht die alte Zeile dagegen noch. Was davon im Payload landet, ist **tabellenspezifisch** und gehört als Vertrag festgehalten: Bei `events` trägt `old_record` die eigene `id` und die `family_id`; bei `event_exceptions` trägt es die `event_id`, und die Familie löst der Trigger per Lookup über sie auf — sie landet nicht im Payload, sondern ausschließlich im Topic-Namen. Der Client liest entsprechend: `calendarInvalidationKeys` nimmt bei `events` die Row-Id, bei Exceptions die `event_id`. Die Autorisierung läuft über RLS auf `realtime.messages` gegen `public.current_family_id()`. Supabase führt Broadcast inzwischen selbst als die empfohlene Methode. Löst ADR-028 Decisions 3 und 4 ab: `CalendarChange.eventId: string | null` entfällt mit seinem Modul — die Null-Variante _war_ die DELETE-Lücke —, und die dort abgewogene Denormalisierung von `family_id` auf `event_exceptions` erübrigt sich, weil der Trigger die `family_id` per Lookup über `OLD.event_id`/`NEW.event_id` holt, ohne Schema-Änderung, Backfill oder Synchron-Trigger.

2. **Die Tabellen verlassen die Publikation `supabase_realtime`.** Ohne diesen Schritt bliebe das Leck offen, egal was der Client tut: Jeder angemeldete Nutzer könnte `postgres_changes` weiterhin selbst abonnieren. Der Verschluss gehört in die Datenbank, nicht in eine Konvention. Die Migration aus #50 bleibt als Historie stehen; diese kehrt sie um.

3. **Ein Topic pro Familie: `family:<familyId>`, nicht `calendar:<familyId>`.** Ein WebSocket-Abo statt eines pro Feature, eine RLS-Policy statt einer pro Feature — und Aufgaben oder Essen anzuschließen ist später ein Trigger plus eine Zeile in `MAPPERS` (`features/realtime/dispatch.ts`), kein zweites Abo. Preis: Der Client bekommt Ereignisse zugestellt, die ihn nichts angehen, und filtert sie im Mapper weg (`calendarInvalidationKeys` gibt für eine fremde Tabelle `[]` zurück) — bei einer Familie eine vernachlässigbare Menge. Löst ADR-028 Decision 2 ab.

4. **Die Trigger-Funktion verzweigt erst nach Tabelle, dann nach `TG_OP` — nicht umgekehrt.** Die naheliegende Fassung, die auch die Supabase-Doku nahelegt, ist eine flache Verzweigung nach `TG_OP` mit `case when TG_TABLE_NAME = 'events' then NEW.id else NEW.event_id end` darin. Sie ist in PL/pgSQL nicht lauffähig: Feldzugriffe auf `NEW`/`OLD` werden für die **gesamte** Expression gegen den tatsächlich gebundenen Record-Typ aufgelöst, unabhängig davon, welcher `when`-Zweig zur Laufzeit gälte. `events` hat keine Spalte `event_id`, `event_exceptions` keine Spalte `family_id` — die Expression bricht deshalb bei **jeder** Mutation ab, egal welcher Zweig gemeint war. Genau das ist passiert: Die erste angewendete Fassung quittierte jedes Anlegen, Ändern und Löschen mit `ERROR 42703: record "new" has no field "event_id"`, und weil der Trigger `after` läuft, scheiterte damit die Mutation selbst, nicht nur ihr Broadcast. Die verschachtelte Fassung (`if TG_TABLE_NAME = 'events' then … else …`, darin je ein `if TG_OP = 'DELETE'`) stellt sicher, dass kein Ausdruck je ein Feld berührt, das der gebundene Zeilentyp nicht hat. Die Begründung steht als Kommentar im SQL, und §3.3 der Spezifikation wurde auf die gebaute Fassung korrigiert — ein bekannt fehlerhafter Codeschnipsel in einem Designdokument ist eine Falle für den nächsten Leser. Zwei weitere Eigenheiten derselben Funktion bleiben, wie die Spec sie hatte: kein `coalesce(NEW.x, OLD.x)` (auf DELETE ist `NEW` nicht zugewiesen) und ein früher Ausstieg bei `fid is null`, weil `on delete cascade` die Exceptions **nach** der Master-Zeile abräumt und der Lookup dann ins Leere liefe — das DELETE-Broadcast des Events deckt den Fall bereits ab.

5. **Ein Mountpunkt statt einer Subscription pro Hook.** `useFamilyRealtime()` läuft **einmal** in `ThemedStack` (`app/_layout.tsx`), neben `useFlushPendingDeletes()` und bewusst **vor** `<AuthGate>`: Der Gate rendert bei Redirects `<Redirect>` statt seiner Kinder, ein Abo darunter würde bei jedem Routenwechsel ab- und wieder aufgebaut. Im Hook selbst hieße es drei Kanäle auf einem Topic, weil `useFamilyEvents` drei Aufrufer hat (Kalender, Dashboard, Anlegen-Screen) und die ersten beiden dauerhaft gemountet sind. Der Issue-Titel wird damit nicht wörtlich erfüllt, sein Ziel — „die Kalender-Query invalidiert sich automatisch" — schon, und zwar für alle drei Aufrufer statt dreifach.

6. **Kein Sonderfall für die Overlays, keine Echo-Unterdrückung.** ADR-028 Decision 1 hatte die Sorge festgehalten, eine eingehende Invalidierung müsse sich mit den offenen Löschungen ([ADR-026](#adr-026--rückgängig-nach-dem-löschen-verzögern-statt-wiederherstellen-2026-08-31)) und dem optimistischen Overlay ([ADR-027](#adr-027--optimistische-kalender-updates-ein-occurrence-overlay-auf-der-anzeige-keine-cache-patches-2026-08-31)) „vertragen". Sie trifft ein Design, das ADR-027 ausdrücklich nicht gewählt hat: Beide Overlays sind Anzeige-Filter **hinter** der Query, nicht Cache-Patches. Eine offene Löschung steht serverseitig noch und kam auch bisher mit jedem Refetch zurück — `withoutPendingDeletes` filtert sie aus dem frischen Satz genauso heraus wie aus dem alten. Ein optimistischer Eintrag überlebt einen Refetch, weil `withOptimistic` **nach** der Expansion läuft und `onSettled` ihn weiterhin erst nach seiner eigenen Invalidierung freigibt. Eigene Echos werden nicht unterdrückt: Ein zusätzlicher Refetch nach der eigenen Mutation ist nie falsch, nur doppelt, und das Sammelfenster fängt den Großteil ab — eine Unterdrückung bräuchte einen Actor im Payload und verschluckte fremde Änderungen, die zufällig im selben Fenster liegen. Das gehört in diesen ADR und nicht nur in den Code, weil es der Grund ist, warum an der auffälligsten Stelle des Issues **nichts** steht.

7. **Invalidiert wird `["calendar","events"]` und `["calendar","event"]`, nicht `calendarKeys.all`.** Der `all`-Präfix ist `["calendar"]` und zöge `types` und `reminders` mit, die eine Termin-Änderung nie betrifft: `event_types` ist eine Nachschlagetabelle, `reminders` eine eigene Tabelle ohne Trigger. `calendarKeys` bekommt dafür die beiden Präfix-Konstanten `eventsRoot` und `oneRoot`. Das ist zugleich die praktische Hälfte der abgelösten DELETE-Lücke (ADR-028 Decision 4): Ein Lösch-Ereignis war keiner Event-Query zuzuordnen, es blieb nur die breite Invalidierung — mit `event_id` im Payload ist auch ein DELETE gezielt.

8. **300 ms Sammelfenster.** Eine Scope-Löschung fasst mehrere Zeilen an — Scope `this` schreibt eine Exception **und** rührt die Master-Zeile an, ein Scope-Wechsel schreibt mehrere Zeilen —; ohne Fenster wären das drei bis vier Refetches derselben Range-Query. Eingehende Änderungen laufen deshalb in eine Ref, ein `setTimeout` schließt das Fenster, dann bildet `dispatch` je Änderung die Schlüssel und `mergeInvalidationKeys` die Vereinigung. Die Verzögerung liegt unter der Wahrnehmungsschwelle für „sofort".

9. **`subscribeToFamilyChanges` ist `async` — und der Abbruch-Marker deckt mehr ab als das `await`.** `client.realtime.setAuth()` ist für private Kanäle Pflicht (ohne Zugriffstoken am Socket lehnt die Policy auf `realtime.messages` den Join ab) und asynchron; das korrigiert eine Notiz im entfallenen `features/calendar/realtime.ts`, ein `setAuth()` sei verzichtbar — für `postgres_changes` stimmte sie, für private Kanäle nicht. Der Effekt braucht damit ein `cancelled`: Läuft das `await` erst nach dem Unmount durch, wird der eben erzeugte Kanal sofort wieder entfernt, statt verwaist stehen zu bleiben. Denselben Marker prüfen aber auch die **Kanal-Callbacks**, und das ist der Teil, der erst in der Umsetzung auffiel: `removeChannel` ist asynchron und löst erst nach dem Leave-Ack auf — genau dort liefert das SDK `CLOSED` aus, also nach dem Cleanup, aus einer toten Closure heraus. Ohne den Guard schrieb sie noch `setStatus("closed")` und stellte einen Degraded-Timer, den niemand mehr besitzt: Nach einem Logout erschien der Offline-Hinweis für eine längst tote Verbindung, und bei einem Familienwechsel verfälschte die alte Closure zusätzlich `previousStatus` für den gerade gestarteten neuen Kanal.

10. **Ein Altkanal desselben Topics wird vor dem Neuanlegen entsorgt — und abgewartet.** `RealtimeClient.channel()` dedupliziert nach `realtime:${topic}`: Es durchsucht seine eigene Kanalliste und gibt bei einem Treffer denselben Kanal zurück. Ein Kanal verlässt diese Liste aber erst mit seinem eigenen Leave-Ack, nicht schon beim Aufruf von `removeChannel()`. Läuft der Effekt neu, während der vorige Kanal noch `leaving` ist — Fast Refresh, StrictMode, ein schneller Familienwechsel —, bekäme der neue Aufruf also den absterbenden Kanal zurück; `subscribe()` joint nur aus `closed` heraus und wäre darauf ein **stiller No-Op**, und das nachfolgende Leave-Ack würfe die eben gesetzten Bindings gleich wieder weg. Ohne diese Entsorgung wäre der Live-Sync nach jedem Fast Refresh tot — im Dev-Betrieb also praktisch immer, und dort fällt es am spätesten auf. Verglichen wird über das öffentliche, unpräfixte Feld `subTopic` statt über `RealtimeChannel.topic`: Dieser Code soll das SDK-interne `realtime:`-Präfix nicht kennen müssen.

11. **Der Debug-Screen öffnet keinen eigenen Kanal mehr, sondern liest einen Ringpuffer.** Der ursprüngliche Entwurf ließ ihn ein zweites Abo auf demselben Familien-Topic aufmachen. Zusammen mit Decision 10 ergibt das einen Defekt aus zwei einzeln richtigen Entscheidungen: Das zweite Abo räumte den einen App-Kanal aus `ThemedStack` ab, und wer `/debug/realtime` öffnete, riss den Live-Sync für den Rest der Sitzung ein — ausgerechnet mit dem Werkzeug, das ihn beobachten soll. `useFamilyRealtime` schreibt eingehende Broadcasts deshalb zusätzlich, **nur unter `__DEV__`**, in einen gedeckelten Ringpuffer im Status-Store (`recentChanges`, `DEBUG_CHANGE_LOG_LIMIT` = 50); der Screen liest Status und Liste aus derselben Quelle. Die Einträge tragen eine aus dem Puffer-Kopf abgeleitete Sequenznummer, weil `receivedAt` als React-Key nicht taugt — zwei Broadcasts teilen sich ohne Weiteres dieselbe Millisekunde. ADR-028 Decisions 7 und 8 bleiben unberührt: `__DEV__`-Redirect-Guard im Screen, hartkodierte Copy.

12. **Der Degraded-Zustand ist ein Timer im Hook, der ein Boolean in den Store schreibt — nicht ein Prädikat in der anzeigenden Komponente.** §7 der Spezifikation sah `isDegraded(status, elapsedMs)` als reine Funktion vor, ausgewertet von `<SyncNotice />`. Gebaut wurde `degradedDelayMs(status)` plus ein `setTimeout` in `useFamilyRealtime`, das `setDegraded(true)` ruft. Zwei Gründe, beide bindend: Ein Timer, der `setState` einer Komponente auslöst, fällt unter `react-hooks/set-state-in-effect` — in diesem Repo ein Error, derselbe Stolperstein wie in ADR-028 Decision 9 —, ein Store-Write nicht. Und ein Timer an einer Stelle schlägt einen pro anzeigendem Screen: `<SyncNotice />` steht auf Kalender **und** Dashboard, die gleichzeitig gemountet sind. Die Schwelle selbst bleibt bei zehn Sekunden, aus dem Grund, den die Spec nennt: Ein normaler Reconnect nach Bildschirmsperre dauert unter einer Sekunde, ohne die Schwelle blitzte bei jedem App-Wechsel ein Hinweis auf. `subscribed` räumt das Flag im Store mit ab; jeder andere Wechsel lässt es unberührt, weil über die Dauer der Timer entscheidet.

13. **Der Degraded-Timer wird nur bei einem tatsächlichen Statuswechsel neu gestellt.** Phoenix' interner Rejoin-Backoff pendelt sich nach den ersten Versuchen auf konstant zehn Sekunden ein — exakt `DEGRADED_AFTER_MS`. Bei jedem Status-Callback neu zu stellen verwechselte eine **Dauer** mit einem **Abstand**: Ein flatternder Kanal, der schneller als alle zehn Sekunden denselben Status erneut meldet, zeigte den Hinweis dann nie — also genau im Fall, für den er gebaut ist.

14. **Die Sync-Schicht steht über den Features, nicht neben ihnen.** `features/realtime/dispatch.ts` importiert `features/calendar`; `topic`, `normalize`, `subscribe`, `coalesce`, `reconnect` und `status` importieren kein Feature und bleiben damit unter `bun test` ladbar. Die Alternative — eine Registry, bei der jedes Feature sich beim Modul-Laden anmeldet — wäre ein impliziter Seiteneffekt beim Import und in Tests schwerer zu fassen als ein expliziter Aufruf. Der Barrel `features/realtime/index.ts` ist deshalb ausdrücklich **nicht** der Testeinstieg: Er exportiert `useFamilyRealtime` mit, das über `@/features/auth` → `AuthGate` → `ThemeProvider` die NativeWind-Runtime hereinzieht — dieselbe Einschränkung, unter der `features/auth` schon `features/calendar/optimisticEvents` direkt importiert.

15. **`sync.*` statt `cal.*` für die Offline-Copy.** Der Kanal ist familienweit; Aufgaben und Essen werden später dieselbe Zeile benutzen. Die beiden Keys stehen mit Deck-Eintrag in `docs/COPY.md` — die Datei gehört dem Designer und ist sonst gesperrt, die Bearbeitung war für diesen Eintrag ausdrücklich freigegeben (Konversation vom 2026-09-01). Ein Katalog-Key ohne Deck-Eintrag wäre genau die stille Divergenz, die die Regel verhindern soll.

16. **Kriterium für „Datei korrigieren" vs. „Folge-Migration": Würde ein frisches `db push` den Defekt reproduzieren?** Zwei Migrationsdateien wurden im Verlauf dieses ADRs scheinbar nach entgegengesetzten Prinzipien behandelt. Decision 4 hat die fehlerhafte Trigger-Funktion in der bereits angewendeten `20260902065203_realtime_family_broadcast.sql` korrigiert statt eine Folge-Migration anzuhängen: Ein frisches Setup, das diese Datei laufen lässt, hätte sonst denselben `42703`-Fehler reproduziert — Historien-Reinheit, die niemand konsumiert, wiegt weniger als eine Datenbank, die beim nächsten `db push` kaputt hochkommt. Der Kommentar in der **abgelösten** `20260901083335_realtime_calendar.sql`, der noch auf das inzwischen gelöschte `features/calendar/realtime.ts` verweist, blieb dagegen unverändert stehen: Diese Datei fügt ihre beiden Tabellen der Publikation nur hinzu, die nachfolgende Migration nimmt sie wieder heraus — ein frisches `db push` durchläuft beide fehlerfrei, die tote Referenz ist reine Prosa in bereits abgelöster Historie, die niemand als Quelle konsultiert. Beide Entscheidungen folgen damit demselben Kriterium, nicht zwei gegensätzlichen.

### Consequences

- **Jede Termin-Mutation schreibt jetzt zusätzlich eine Zeile in `realtime.messages`.** Etwas Schreiblatenz pro Mutation statt WAL-Mitlesen ohne Trigger — der Preis für gezielte, familiengebundene Ereignisse. Supabase partitioniert die Tabelle tagesweise und löscht Partitionen älter als drei Tage selbst; es gibt also nichts aufzuräumen. `replica identity full` bleibt aus und ist endgültig gegenstandslos, weil `OLD` aus dem Trigger kommt und nicht aus dem WAL (korrigiert ADR-028 Decision 6). Weil der Trigger `after` läuft, ist er außerdem nicht folgenlos für die Mutation selbst: Ein Fehler in **unserer** Trigger-Funktion lässt die schreibende Transaktion scheitern — siehe Decision 4.
- **Der Deck-Eintrag in `docs/COPY.md` steht auf ausdrücklicher Freigabe.** Die Datei gehört dem Designer und ist sonst gesperrt (CLAUDE.md, Non-Negotiable 1); für den `sync.*`-Abschnitt wurde die Bearbeitung am 2026-09-01 ausdrücklich erteilt, weil ein Katalog-Schlüssel ohne Deck-Eintrag genau die stille Divergenz wäre, die die Regel verhindern soll. Das steht hier und nicht nur in §7 der Spec, weil ein Diff-Leser die Freigabe im Decision-Log sucht und ihr Fehlen sonst zu Recht als Regelverstoß liest.
- **Ein verlorenes Broadcast dagegen ist stumm — kein Trigger-Fehler, sondern ein Zustellfehler.** `perform realtime.broadcast_changes(...)` in `public.broadcast_family_change()` ruft intern `realtime.send()`, Supabase-eigener Code außerhalb dieses Repos; der kapselt seinen `insert into realtime.messages` in `exception when others then raise warning` (bestätigt gegen den laufenden Katalog: `pg_proc.prosrc` von `realtime.send`). Scheitert dieser Insert — fehlende Tagespartition, Rechte, Quota —, gewinnt die Mutation trotzdem: Es geht kein Broadcast raus, kein Client wechselt seinen Status, und der Nachhol-Pfad greift nicht, weil `shouldRefetchAfterResubscribe` einen Statuswechsel voraussetzt, den es hier nie gibt. Der andere Client bleibt beliebig lange stumm veraltet, ohne `<SyncNotice />` — der einzige Ausfall, für den dieser Entwurf keine Antwort hat. Die Kehrseite ist der eigentliche Gewinn und mehr wert als jede Absicherung dagegen: Ein Realtime-Ausfall kann umgekehrt die Kalender-Schreibvorgänge nicht mitreißen, weil genau dieses `exception`-Handling in `realtime.send()` das abfängt.
- **Der Reconnect-Refetch holt den _Zustand_ nach, nicht die verpassten _Ereignisse_.** Broadcast Replay ist nicht eingeschaltet; nach jeder Unterbrechung ist der Cache stumm veraltet. Ein Statuswechsel zurück auf `subscribed` — aus `closed`, `timedOut` oder `error`, ausdrücklich **nicht** beim ersten Abonnieren — invalidiert deshalb einmalig die beiden Wurzeln, die ein Broadcast überhaupt hätte tragen können. Die Regel steckt in `shouldRefetchAfterResubscribe(prev, next)` und ist damit prüfbar; ein eigenes `AppState`-Handling braucht es nicht, weil der Socket beim Zurückholen der App ohnehin abbricht und neu aufbaut.
- **`useFamilyRealtime` selbst bleibt ungetestet** — dieselbe Lücke wie zuvor bei `useCalendarRealtime` (ADR-028), nur an einem neuen Modul: Es gibt im Repo keinen Pfad, auf dem React-Komponenten unter `bun test` rendern. Alles Prüfenswerte liegt darunter in reinen Funktionen, und genau dafür ist der Schnitt gemacht. In `docs/TODO.md` festgehalten, dort auf das neue Modul umgeschrieben.
- **Die Migration ist angewendet, und der Versions-Abgleich stimmt diesmal ohne Nacharbeit.** Anders als bei ADR-028 war der Supabase-MCP-Server in der Umsetzungssitzung authentifiziert; `list_migrations` führt `20260902065203_realtime_family_broadcast` — dieselbe Version wie der Dateiname, weil die Datei nach `apply_migration` gleich auf die vergebene Version benannt wurde (`supabase/SETUP.md` §3). Der Live-Betrieb ist damit auch der Grund, warum Decision 4 überhaupt einen Befund enthält statt einer Vermutung.
- **Nach einem abgelehnten `setAuth()` versucht es niemand erneut.** Der Fehlerzweig meldet `error` und loggt; der Kanal bleibt bis zu einem Wechsel von `familyId` tot, und der Nutzer sieht dauerhaft den Offline-Hinweis. Für den häufigen Fall — kurzer Netzausfall — trägt Phoenix' eigener Rejoin, aber der greift erst nach einem erfolgreichen Join. In `docs/TODO.md` festgehalten.
- **`subscribeToFamilyChanges` entsorgt Altkanäle ohne Zustandsprüfung.** Heute ist das richtig und es gibt genau einen Aufrufer; ein künftiger **zweiter** Abonnent desselben Topics würde den ersten aber stumm abräumen. Die Falle ist keine hypothetische — sie ist genau der Grund, warum der Debug-Screen umgebaut werden musste (Decision 11). Deshalb keine Verengung jetzt, aber ein Eintrag in `docs/TODO.md`, damit der nächste Aufrufer sie kennt, bevor er sie stellt.
- **Die `onSettled`-Blöcke der Kalender-Mutationen invalidieren weiterhin `calendarKeys.all`.** Der Realtime-Pfad benutzt die engeren Präfixe, die Mutationen ziehen `types` und `reminders` bei jedem eigenen Schreibvorgang weiter mit. Sie nachzuziehen wäre eine Zeile pro Block — aber eine, die drei Overlay-Interaktionen berührt (ADR-026, ADR-027) und deshalb ihren eigenen Testlauf verdient, nicht den einer Realtime-Iteration. In `docs/TODO.md`.
- **Der Kalender-Client bekommt Ereignisse, die ihn nichts angehen** — der Preis des familienweiten Topics. Solange nur `events` und `event_exceptions` einen Trigger haben, ist die Menge null; mit Aufgaben und Essen wächst sie, und der Filter bleibt eine Zeile im Mapper.
- **Conflict-Detection bleibt offen.** Zwei gleichzeitige Edits derselben Zeile gewinnt weiterhin der letzte Schreiber; das ist #52. Es gibt bewusst **keine** `insert`-Policy auf `realtime.messages` — Clients senden nicht auf diesen Kanal, alle Nachrichten kommen aus dem `security definer`-Trigger. Eine nachzureichen wäre der Schritt, den #52 prüft, falls Conflict-Detection Client-Broadcasts braucht.

## ADR-031 — Conflict-Detection: `updated_at` beleben, dreiwertig vergleichen, ein Dialog im Root-Layout (2026-09-04)

### Status

Accepted. Ergänzt [ADR-030](#adr-030--live-sync-für-den-kalender-broadcast-from-database-ein-familien-topic-ein-mountpunkt-2026-09-02); löst nichts ab. Dritte und letzte der drei Realtime-Iterationen (#50 → #51 → **#52**).

### Context

ADR-030 endet mit dem Satz, der dieses Issue eröffnet: „Conflict-Detection bleibt offen. Zwei gleichzeitige Edits derselben Zeile gewinnt weiterhin der letzte Schreiber; das ist #52."

Der Auftrag nannte vier Zutaten — Testsetup mit zwei Clients, Änderung in A und Prüfung in B, „`updated_at`-Vergleich vor Update", Toast/Alert bei Konflikt. Drei seiner Annahmen trugen nicht, und alle drei sind nachgemessen statt vermutet:

- **`events.updated_at` wurde nie hochgezählt.** Die Spalte existiert seit dem ersten Kalender-Schema ([20260529091933_calendar.sql](../supabase/migrations/20260529091933_calendar.sql)) mit `default now()`, aber kein Trigger fasste sie an — geprüft gegen `pg_trigger` der laufenden Datenbank: auf `events` hing allein `broadcast_events_changes` aus ADR-030. Der Vergleich hätte **nie** angeschlagen; das Feature wäre ein stiller No-Op gewesen, der Sicherheit behauptet, die er nicht liefert.
- **`event_exceptions` hatte die Spalte gar nicht** — nur `created_at`. Der Scope „Nur diesen Termin" (`modifyOccurrence`) schreibt aber genau dorthin, also ausgerechnet in den bei Serien häufigsten Pfad.
- **Ein Dialog im Screen wäre nie gezeichnet worden.** `EventEditScreen.onSave` ruft `goBackOrToKalender()` **vor** `save(vars)`, damit die optimistische Änderung sofort im Kalender steht ([ADR-027](#adr-027--optimistische-kalender-updates-ein-occurrence-overlay-auf-der-anzeige-keine-cache-patches-2026-08-31)). Das Sheet ist unmontiert, bevor der Server antwortet.

Gebaut wurde eine idempotente Migration (`20260904075041_conflict_detection.sql`: `public.set_updated_at()`, die neue Spalte auf `event_exceptions`, drei `before update`-Trigger), das Versions-Token [features/calendar/version.ts](../features/calendar/version.ts), die Feldvergleiche [features/calendar/conflict.ts](../features/calendar/conflict.ts) und [features/tasks/conflict.ts](../features/tasks/conflict.ts), zwei Fehlerklassen samt Mapper-Zweigen, ein Pre-Flight in `updateEvent`/`deleteEvent` plus Compare-and-Swap auf `updateMaster`, ein CAS in `useUpdateTask`, und der Dialog als Trio `conflictStore` · `ConflictDialog` · `ConflictDialogHost` im Root-Layout.

**Die Spezifikation beschreibt an einer Stelle nicht mehr, was gebaut wurde.** Sie sah einen **zweiwertigen** Feldvergleich vor: `theirs` gegen `mine`. Die Zwei-Client-Verifikation ([docs/superpowers/plans/2026-09-04-conflict-detection-verification.md](./superpowers/plans/2026-09-04-conflict-detection-verification.md), Schritt 6) hat gezeigt, dass der die **eigenen** Änderungen des Nutzers als Konflikte mitlistet: Das Formular schickt immer den vollen Feldsatz, ein geänderter Titel weicht also zwangsläufig von der Serverzeile ab, auch wenn ihn sonst niemand angefasst hat. Damit war die Feldliste nach **jedem** Versionssprung nicht-leer, die Regel „leere Liste → durchspeichern" feuerte nie, und der Dialog erschien bei jeder fremden Schreiboperation — genau das „wird weggeklickt", vor dem die Spec selbst warnt. Reproduziert identisch bei Termin (`Titel`+`Ort`) und Aufgabe (`Titel`+`Fach`); kein Zufall, sondern dieselbe Grundannahme in beiden Vergleichsfunktionen.

Der Umbau auf einen **dreiwertigen** Vergleich wurde deshalb dem Nutzer vorgelegt und von ihm freigegeben — er geht über den ursprünglich freigegebenen Plan hinaus. Wo Spec und Code auseinandergehen, gilt der Code; §7 der Spezifikation wurde auf die korrigierte Erwartung nachgezogen, aus demselben Grund wie in ADR-030 Decision 4: ein bekannt fehlerhafter Erwartungswert in einem Designdokument ist eine Falle für den nächsten Leser.

### Decisions

1. **Der `updated_at`-Vergleich braucht zuerst einen Trigger — die Migration ist die Vorbedingung, nicht das Beiwerk.** `public.set_updated_at()` bekommt bewusst **kein** `security definer`: Anders als `broadcast_family_change` (ADR-030) fasst die Funktion nur `NEW` an und schreibt in keine fremde Tabelle, erhöhte Rechte wären hier ausschließlich Angriffsfläche. `set search_path = ''` bleibt trotzdem gesetzt, weil es Hausstandard ist; `now()` liegt in `pg_catalog` und wird auch bei leerem Suchpfad gefunden. Die neue Spalte auf `event_exceptions` kommt **ohne Backfill**: Die Basis-Version stammt immer aus der Zeile, die der Client gerade gelesen hat — der erste Vergleich ist per Konstruktion konsistent, egal welcher Wert dort steht, und ab dem ersten fremden Schreibvorgang bewegt sich der Wert.

2. **`before update`, nicht `after`.** Ein `after`-Trigger sieht die Zeile, nachdem sie geschrieben wurde; sein `NEW` zu ändern hat keine Wirkung mehr. Die Reihenfolge zu ADR-030 fällt damit als Nebenprodukt richtig aus: Postgres führt alle `before row`-Trigger vor allen `after row`-Triggern aus, `set_updated_at` läuft also garantiert vor `broadcast_family_change`, und der Broadcast trägt das neue `updated_at` bereits in `record`. Das liest heute niemand — der Vertrag ist aber ohne weiteres Zutun konsistent, und wer ihn später liest, muss nichts umbauen.

3. **Das Versions-Token deckt genau die Zeilen ab, die geschrieben werden** — die Master-Zeile plus die Exception an diesem Datum, `${row.updated_at}|${exception?.updated_at ?? "-"}`. Beide Nachbar-Zuschnitte wären falsch: **Nur `events.updated_at`** übersieht jede fremde Änderung am Scope „Nur diesen Termin". **Die ganze Serie** (`max` über alle Exceptions) übersieht nichts, meldet aber einen Konflikt, wenn jemand eine _andere_ Occurrence derselben Serie ändert — und dieser Fehlalarm käme durch den Feldvergleich nicht heraus: Die fremde Änderung am 22. ändert nichts an der Auflösung des 15., wohl aber die eigene Eingabe. Bei Aufgaben ist die Version schlicht `task.updated_at`: eine Zeile, keine Ausnahmen, kein eigenes Modul.

4. **Pre-Flight ist der Detektor im Kalender, CAS die Absicherung — bei Aufgaben genau umgekehrt.** Die beiden Features sind verschieden gebaut, weil ihre Schreibpfade verschieden aussehen. `updateEvent`/`deleteEvent` lesen den Master **ohnehin** (`deps.fetchMaster`), weil `applyEditScope`/`applyDeleteScope` ihn für die RRULE-Arithmetik brauchen — der Vergleich ist dort kostenlos, deckt mit einer Stelle alle vier Scopes ab (auch den mehrstufigen Forward-Split, der `updateMaster` gar nicht ruft) und liefert die fremde Fassung für den Dialog gleich mit. `useUpdateTask` liest **nicht** vorher; ein Pre-Flight wäre dort ein Roundtrip pro Speichern, den niemand zahlt. Also trägt das ohnehin vorhandene `.select("id").maybeSingle()` ein `.eq("updated_at", vars.baseVersion)`, und gelesen wird **erst**, wenn null Zeilen zurückkommen — Zeile weg heißt der unveränderte `Error("Task no longer exists")`, Zeile da heißt `TaskConflictError(row)`. Im Normalfall kein zusätzlicher Roundtrip.

5. **`seenUpdatedAt` im CAS ist der gerade gelesene Stempel, nicht die `baseVersion` des Formulars.** Der Unterschied ist der ganze Zweck dieser zweiten Absicherung: Der Pre-Flight vergleicht gegen das, was das _Formular_ gesehen hat — ein Fenster von Minuten; das CAS auf `updateMaster` gegen das, was _dieser Schreibvorgang_ eine Zeile vorher gelesen hat — ein Fenster von Millisekunden. Mit `vars.baseVersion` prüfte das CAS dieselbe Bedingung zweimal und schlösse ausgerechnet das Fenster nicht, für das es da ist. `applyEditScope` hat `master` bereits in Scope und reicht den Wert an alle fünf `updateMaster`-Aufrufstellen durch. Der Exception-`upsert` und der Forward-Split bekommen **kein** CAS: Der `upsert` trägt kein `.eq`, und den `onConflict`-Vertrag der Unique-Constraint dafür aufzubrechen wäre ein Eingriff in korrekten, getesteten Code für Millisekunden — der Pre-Flight deckt beide Pfade.

6. **`baseVersion` und der Basis-Stand werden bei der Hydration eingefroren, nicht beim Speichern gelesen.** Das ist die tragende Invariante des Features: **`baseVersion` ist die Version, aus der der Formular-State entstand** — nicht die neueste, die die Query gerade führt. Der erste Bau las sie in beiden Screens zum Speicherzeitpunkt aus der lebenden Query (`occurrence.version` / `task.updated_at`), während das Formular nur einmal hydriert. Das macht den Guard in einem **alltäglichen** Ablauf blind, nicht in einem exotischen: ein `refetchOnMount` Millisekunden nach dem Öffnen (`staleTime: 30_000`), eine Invalidierung nach irgendeinem anderen Fehler, auf Web ein Fensterfokus — jedes davon schiebt die Version weiter, ohne dass Titel, Zeiten, Ort und Notizen mitziehen. Das CAS trifft dann anstandslos, überschreibt die fremde Änderung lautlos, und es erscheint **nie** ein Dialog. Neben `baseVersion` friert deshalb `baseOccurrence` bzw. `baseTask` im selben Moment ein; beide beschreiben denselben Stand und dürfen nicht auseinanderlaufen. Ausgenommen sind die Wiederholungsversuche aus dem Dialog — die berechnen bewusst die **frische** Version aus `theirs`/`err.row`, sonst kollidierten sie per Konstruktion erneut.

7. **Der Feldvergleich ist dreiwertig: ein Feld ist genau dann ein Konflikt, wenn `theirs ≠ base` und `mine ≠ theirs`.** Jemand anderes hat es geändert, **und** mein Schreibvorgang überschriebe es. `base` ist der Stand, aus dem das Formular hydriert wurde (Decision 6). Der zweiwertige Vergleich der Spezifikation (`theirs` gegen `mine`) listete die eigenen Änderungen mit, weil beide Formulare den vollen Feldsatz schicken und keinen Diff — `EventChanges` hat keine optionalen Felder, `toTaskChanges` liefert laut eigenem Docstring „the full editable field set, not a diff". Der Effekt war nicht kosmetisch: Die Liste war nach jedem Versionssprung nicht-leer, Decision 12 („leere Liste → durchspeichern") hatte damit **keinen erreichbaren Pfad**, und der Dialog erschien bei jeder fremden Schreiboperation mit offenem Formular. Aufgedeckt hat das erst der Zwei-Client-Lauf, für Termin und Aufgabe identisch; der Nachlauf belegt beide Richtungen: bei disjunkten Feldern genau **eine** Zeile (die fremde), bei beidseitig berührtem Feld weiterhin genau eine, bei inhaltlich leerem Versionssprung **kein** Dialog. Zwei Toleranzen bleiben aus der zweiwertigen Fassung erhalten, weil sie unabhängig davon nötig sind: `""` und `null` heißen beide „nicht gesetzt" (das Formular schickt `trim() || null`), und Zeitpunkte werden als Instant verglichen, nicht als Zeichenkette — PostgREST liefert `+00:00`, `toISOString()` liefert `Z`, ein Stringvergleich meldete jedes Speichern als Konflikt.

8. **Der Dialog wohnt im Root-Layout, nicht im Screen.** Das Edit-Sheet ist weg, bevor der Server antwortet — dieselbe Lehre, die [ADR-025](#adr-025--toast-ein-wirt-im-root-layout-ein-store-ohne-context-ort-nach-icon-abhängigkeit-2026-08-28) für den Toast gezogen hat, also dieselbe Bauform: ein Zustand-Store auf Modulebene ohne Context, eine stumpfe Darstellung, ein Wirt neben `<ToastProvider>`. Der `catch`-Block in `save()` ist eine Closure und überlebt den Unmount; er expandiert die fremde Fassung, baut die Vergleichszeilen und legt sie in den Store. Den Wirt zu vergessen heißt, dass Konflikte unbemerkt bleiben — nicht, dass etwas wirft.

9. **`Modal` statt `Alert.alert`.** `Alert.alert` ist unter react-native-web ein No-Op (`static alert() {}`); der Dialog wäre im Web-Bundle unsichtbar, und der Zwei-Browser-Test, den das Issue ausdrücklich verlangt, wäre nicht durchführbar gewesen. Gebaut ist deshalb `Modal transparent` plus zentrierte Card auf `theme.overlay` — dieselbe Bauform wie `DateTimePickerSheet.web.tsx`, damit auf iOS, Android **und** Web identisch, nur mit vorhandenen Tokens und ohne erfundenes Pattern-Doc. Dass genau dieser No-Op an anderer Stelle noch steht, hat der Testlauf teuer bezahlt (siehe Consequences).

10. **Zwei Wege, nicht drei.** „Deine Fassung speichern" schickt dieselben `vars` erneut, mit der frischen Version als Basis — kein `force`-Flag, kein Bypass, ein echter zweiter Versuch, der erneut kollidieren kann. „Andere Fassung behalten" schließt; der Realtime-Refetch hat die fremde Fassung längst im Kalender, die eigenen Eingaben sind verworfen. Ein drittes „Abbrechen" fällt mit dem zweiten zusammen, sobald kein Formular mehr steht — es gäbe nichts, wohin es zurückführen könnte. Echte drei Wege bekäme man nur, indem der Edit-Screen erst nach der Server-Antwort schließt; das nähme dem optimistischen Sofort-Schließen aus ADR-027 seinen Zweck.

11. **Im Aufgaben-Screen verlässt „Dialog zeigen" den Screen.** `TaskEditScreen` ist anders als das Kalender-Sheet noch montiert, wenn der Konflikt eintrifft — es hydriert aber nur einmal (`if (task && !hydrated)`). Bliebe der Screen stehen, trüge das Formular weiterhin die veralteten Eingaben, während `onSettled` die frische Version still nachgeladen hat: Der nächste Tap auf „Speichern" ginge mit frischer `baseVersion` **anstandslos** durch und überschriebe die fremde Änderung lautlos — derselbe blinde Pfad wie in Decision 6, nur einen Schritt später. `showConflict` ruft deshalb `goBackOrToTasks()`, ausschließlich im Konflikt-Zweig. Im Kalender stellt sich die Frage nicht, dort ist das Sheet ohnehin zu.

12. **Leerer Feldvergleich heißt: kein Dialog, der Schreibvorgang läuft mit frischer Basis durch.** Ein Versionssprung ohne inhaltliche Abweichung — jemand hat dasselbe geändert, oder etwas, das ich gar nicht anfasse — darf niemanden anhalten; ein Guard, der bei jedem Versionssprung meldet, wird weggeklickt und ist dann schlechter als keiner. Diese Regel stand von Anfang an in der Spec, war aber bis zum Drei-Wege-Umbau **praktisch tot** (Decision 7). Seit dem Umbau deckt sie einen echten, beobachteten Fall ab: Szenario 6b des Nachlaufs — B speichert unverändert (der `before update`-Trigger stempelt bei jedem `UPDATE`, unabhängig vom Inhalt), A ändert danach nur den Titel und speichert **durch**, ohne Dialog, und B's zwischenzeitliche Ortsänderung bleibt erhalten. Beim CAS-Fall ohne fremde Fassung (`EventConflictError(null)`) gibt es nichts zu vergleichen; dort erscheint der Dialog **ohne** Zeilen, weil die Alternative — stilles Durchwinken — genau der Fehler wäre, gegen den diese Iteration gebaut ist.

13. **Löschen meldet sich als Toast, nicht als Dialog.** Der Guard aus Decision 4 greift in `deleteEvent` unverändert; die Oberfläche nicht. Seit [ADR-026](#adr-026--rückgängig-nach-dem-löschen-verzögern-statt-wiederherstellen-2026-08-31) löscht die App verzögert — der Schreibvorgang läuft fünf Sekunden nach dem Tap aus `useFlushPendingDeletes`, der Nutzer ist längst auf einem anderen Screen und hat den Termin nicht mehr vor sich. Es gibt kein Formular, dessen Felder man nebeneinanderstellen könnte, und ein modaler Dialog aus dem Nichts wäre auf einem fremden Screen ein Übergriff. Also der Weg, für den `mapEventError` ausdrücklich gebaut wurde: `cal.error.conflict` im vorhandenen Fehler-Toast, mit der Aktion **„Trotzdem löschen"**, die dieselbe Löschung mit der frisch aus `err.row` berechneten Basis-Version wiederholt. Ein Bauteil, das schon steht, statt eines zweiten.

14. **`conflict.*` statt `cal.*`.** Ein Dialog für zwei Features — acht Schlüssel, fünf davon (`title`, `theirs`, `mine`, `keepMine`, `keepTheirs`) in beiden Screens; `body.event`/`body.task` sind je feature-eigen, und `deleteAnyway` gehört allein dem Lösch-Toast des Kalenders (Decision 13) —, also ein familienweiter Namespace, wie `sync.*` in ADR-030 Decision 15 eine Zeile für alle trägt. Feldnamen kommen bewusst **nicht** dazu: Der Dialog beschriftet seine Zeilen mit den vorhandenen `cal.edit.field*`- und `hw.*`-Schlüsseln, und die beiden Fehler-Keys bleiben feature-lokal (`cal.error.conflict`, `hw.error.conflict`), weil sie in feature-eigenen Toasts landen. „Deine Fassung", nicht „Ihre Fassung" — Letzteres liest sich im Deutschen als Höflichkeitsform und verstieße gegen die Du-Regel.

### Consequences

- **Der Deck-Eintrag in `docs/COPY.md` steht auf ausdrücklicher Freigabe.** Die Datei gehört dem Designer und ist sonst gesperrt (CLAUDE.md, Non-Negotiable 1); für den `conflict.*`-Abschnitt wurde die Bearbeitung am **2026-09-03** ausdrücklich erteilt — derselbe Vorgang wie bei `sync.*` in ADR-030 und aus demselben Grund: Ein Katalog-Schlüssel ohne Deck-Eintrag wäre genau die stille Divergenz, die die Regel verhindern soll. Das steht hier und nicht nur in §9 der Spec, weil ein Diff-Leser die Freigabe im Decision-Log sucht und ihr Fehlen sonst zu Recht als Regelverstoß liest. Der Diff ist eine reine Insertion (22 Zeilen, keine Löschung) an genau einer Stelle.
- **`updated_at` war auf _allen_ Tabellen tot; belebt wurden nur drei.** `families`, `parents` und `children` tragen dieselbe ungestempelte Spalte weiter. Sie bleiben draußen, weil kein Schreibpfad dieser Iteration sie berührt — fällig wird es, sobald eine dieser Tabellen ein Formular bekommt, das zwei Personen gleichzeitig offen haben können. In `docs/TODO.md` festgehalten, samt Kommentar am Ende der Migration.
- **Schritt 7 des Protokolls — der Lösch-Konflikt — ist auf Web nicht prüfbar.** `EventDetailScreen.onDeletePress` benutzt rohes `Alert.alert`, und `pickScope` fällt außerhalb von iOS ebenfalls darauf zurück; der Löschknopf tut auf Web schlicht **nichts** (zwei Versuche, pixelidentische Screenshots vor und nach dem Klick). Vorbestehend und seit Längerem in `docs/TODO.md` dokumentiert, durch diese Iteration aber teurer geworden: Der einzige Pfad, auf dem Decision 13 sichtbar wird, braucht jetzt einen Simulator- oder Gerätelauf. Die Ersatzprüfung auf einer Aufgabe war ausführbar, testet aber strukturell etwas anderes (siehe übernächster Punkt).
- **Aufgaben haben keine Realtime-Schicht.** ADR-030 deckt ausschließlich `events` und `event_exceptions` ab; `features/realtime/` kennt keinen Tasks-Pfad. Im Zwei-Client-Lauf musste B den Serverstand deshalb an mehreren Stellen per Reload nachladen statt per Live-Push. Erwartetes, dokumentiertes Scope-Verhalten und kein Fehler — die Konflikt-Erkennung selbst hängt nicht daran, wohl aber die Erfahrung danach: Wer „Andere Fassung behalten" wählt, sieht die fremde Fassung in beiden Listen unmittelbar, nur auf verschiedenen Wegen: im Kalender über den Broadcast, in der Aufgabenliste über `useUpdateTask.onSettled`, das `invalidateTasks(qc)` **auch im Fehlerfall** ruft und die Liste damit sofort nachladen lässt. Was den Aufgaben fehlt, ist der ungefragte Push: Ohne einen eigenen Schreibvorgang erfährt die Liste von einer fremden Änderung erst beim nächsten Refetch — im Lauf musste B deshalb per Reload nachladen.
- **`useUpdateTask` hat keine eigene Testsuite.** Der Hook spricht direkt mit Supabase; es gibt keinen injizierbaren Deps-Schnitt wie im Kalender (`fetchMaster` + `ops`), an dem sich das CAS ohne Netz prüfen ließe. Sein Compare-and-Swap ist damit allein über den Zwei-Client-Lauf belegt — beobachtet, nicht automatisiert. Ein Test bräuchte zuerst denselben Schnitt, den `updateEvent` schon hat. In `docs/TODO.md`.
- **Für die Hydrations-Invariante aus Decision 6 gibt es keinen Regressionstest**, obwohl sie das ganze Feature trägt: Sie lebt in zwei Screens, und im Repo gibt es keinen Pfad, auf dem React-Komponenten unter `bun test` rendern (dieselbe Lücke wie bei `useFamilyRealtime`, ADR-030). Belegt ist sie durch Codelektüre und den Zwei-Client-Lauf; gegen ein Zurückfallen auf `occurrence.version`/`task.updated_at` an der Speicherstelle schützt heute nichts als der Kommentar daneben. In `docs/TODO.md`.
- **Der Drei-Wege-Umbau hat ein zufälliges Sicherheitsnetz beseitigt.** `vars.recurrence` fließt nicht in den Feldvergleich ein — er kennt nur die fünf `EventChanges`-Felder. Solange zweiwertig verglichen wurde, war die Liste in einem gemischten Fall unfreiwillig nicht-leer: Ändert A die Regel **und** ein Feld, während B **nur** die Regel geändert hat, wich A's eigene Feldänderung immer von der Serverzeile ab, der Dialog erschien — aus dem falschen Grund, aber er erschien. Jetzt ist die Liste in genau diesem Fall leer, es wird lautlos durchgespeichert, und B's Regeländerung ist weg. Der Umbau ist trotzdem richtig (er repariert den häufigen Fall statt den seltenen zu bewachen), aber der Verlust gehört benannt; er steht als eigener Eintrag in `docs/TODO.md`.
- **Bei Scope „Nur diesen" zeigt die fremde Fassung immer die Master-Beschreibung.** `applyOverride` in [features/calendar/expand.ts](../features/calendar/expand.ts) liest `description` nicht aus dem Override zurück, obwohl `modifyOccurrence` es dorthin schreibt. Vorbestehend, durch den Feldvergleich aber erstmals tragend: Eine per Occurrence geänderte Notiz erscheint im Dialog mit einem Wert, den niemand gespeichert hat — und eine echte Abweichung in der Notiz bleibt unsichtbar. Stand bereits als eigener TODO-Eintrag im Bestand.
- **Eine per Override auf einen anderen Tag verschobene Occurrence fällt aus dem Versions-Schlüssel.** `occurrenceVersion` schlüsselt auf das **aufgelöste** Datum, `expand.ts` löst den Inhalt über das **regelerzeugte** auf; eine fremde Änderung an der inhaltsgebenden Exception wird dort übersehen. Keine neue Eigenheit — `modifyOccurrence` schreibt in diesem Fall ohnehin eine **zweite** Exception-Zeile am neuen Datum, statt die bestehende zu ändern, das Token folgt also dem, was der Schreibvorgang tut. Hier erstmals benannt statt eingeführt; in `docs/TODO.md`.
- **Beim Löschen einer _Aufgabe_ greift kein Guard.** `useDeleteTask` prüft keine `baseVersion`, und `TaskEditScreen.onDelete` übergibt `useUndoableDelete` kein `errorAction` — „Trotzdem löschen" existiert für Aufgaben im Code nicht. Im Lauf beobachtet: A's verzögerte Löschung gewinnt das Rennen bedingungslos und verwirft B's zwischenzeitliche Bearbeitung **lautlos**, ohne Toast, Rückfrage oder Hinweis. Der Auftrag nannte nur das Termin-Löschen; die Lücke ist damit außerhalb des Scopes, aber real und in `docs/TODO.md`.
- **Der Dialog selbst bleibt ungetestet.** `ConflictDialog` und `ConflictDialogHost` rendern React — derselbe fehlende Render-Pfad wie oben. Der Schnitt ist genau darauf gelegt: Store (`conflictStore.test.ts`) und Vergleichsfunktionen (`conflict.test.ts` je Feature) sind reine, geprüfte Logik, die Komponente ist stumpf und zeichnet `{ label, theirs, mine }[]`.
- **Diese Iteration löst keinen Konflikt auf, sie meldet ihn.** Kein Feld-Merge — der Nutzer wählt eine Fassung ganz, nicht Zeile für Zeile. Keine Anzeige, _wer_ geändert hat: `events` trägt `created_by`, aber kein `updated_by`; das wären eine weitere Spalte, ein weiterer Trigger und ein Join auf `parents`, deshalb sagt die Copy bewusst „jemand anderes". Kein Guard auf `useToggleTaskDone`/`useToggleReminder` — beide schreiben genau ein Feld, das der Nutzer unmittelbar vor sich sieht; ein Konflikt dort ist ein doppelter Haken, kein Datenverlust. Und kein Guard beim Anlegen: Zwei gleichzeitig angelegte Termine sind zwei Termine. Die Überschneidungs-Warnung im Anlegen-Formular (`patterns/calendar.md`, „Conflict detection") ist ein anderes Feature mit demselben deutschen Wort — dort geht es um Zeitkollisionen.
- **Damit sind die drei Realtime-Iterationen abgeschlossen** (#50 Fundament → #51 Live-Sync → #52 Conflict-Detection). Client-Broadcasts auf `realtime.messages` haben sich als unnötig erwiesen: Die Erkennung läuft vollständig über `updated_at` und die beiden Schreibpfade, es gibt weiterhin bewusst **keine** `insert`-Policy auf dieser Tabelle, und alle Nachrichten kommen aus dem `security definer`-Trigger.

## ADR-032 — „Alle Termine" verankert die Serie nicht neu (2026-09-09)

### Status

Accepted. Ergänzt [ADR-008](#adr-008--kalender-v1-abgeschlossen-reminder-recurrence-editor-multi-day-2026-07-28) um die Schreibseite des Scope-Modells und zieht die Schreibrichtung an das nach, was [ADR-027](#adr-027--optimistische-kalender-updates-ein-occurrence-overlay-auf-der-anzeige-keine-cache-patches-2026-08-31) für die Anzeige längst tut. Löst nichts ab. Erster von drei ADRs aus Block 1 der Roadmap (032 Anker → 033 Zonenmodell → 034 Occurrence-Schlüssel).

### Context

`events.start_at` trägt zwei Bedeutungen: die Startzeit des Termins und den Anker `dtstart` der Serie (`buildFloatingRule` in [features/calendar/rrule.ts](../features/calendar/rrule.ts)). `EventEditScreen` hydriert sein Formular aus der angetippten Occurrence; `changes.start_at` trägt deshalb deren Datum, nicht das des Serienbeginns.

`applyEditScope` schrieb den Wert bei Scope „alle" unbedingt auf die Master-Zeile — `dtstart` wanderte mit, und jedes Vorkommen davor fiel aus `rule.between()`. Nachgemessen an einer wöchentlichen Serie ab 01.06.2026, bearbeitet an der Occurrence vom 03.08.: **9 von 14 Vorkommen verschwanden**, serverseitig, ohne Fehler oder Meldung. Trug die Serie ein `rrule_count`, verschob sich zusätzlich das ganze Zählfenster, weil COUNT relativ zu `dtstart` läuft.

Die Anzeige hatte den Fall längst richtig: `applyOptimisticChanges` nimmt bei `all`/`forward` auf einer Serie nur die **Tageszeit** und lässt jeder Occurrence ihr Datum. Anzeige und Schreibpfad widersprachen sich also, und die Anzeige hatte recht.

### Decisions

1. **Bei Scope „alle" auf einer Serie übernimmt der Master nur die Tageszeit.** Das Datum bleibt seines, die Dauer kommt aus der Eingabe (`anchoredChanges` in [features/calendar/recurrence.ts](../features/calendar/recurrence.ts)).
2. **Bei Scope „ab diesem Termin" bleibt es beim Neu-Verankern.** Das ist die Bedeutung des Scopes, kein Fehler — auch in den beiden Zweigen, in denen der Schnitt am oder vor dem Serienanfang liegt und die Schwanzhälfte deshalb die ganze Serie ist.
3. **Beim Einzeltermin gilt die Eingabe literal.** Dort verschiebt eine Datumsänderung den Termin tatsächlich, und es gibt keine Serie, die etwas verlieren könnte.
4. **Eine Regeländerung folgt derselben Regel.** Dass die Serie ohnehin neu definiert wird, rettet die Vorkommen vor der bearbeiteten Occurrence nicht — sie verschwinden mit dem wandernden `dtstart` genauso.
5. **Eine Datumsänderung unter Scope „alle" wird verworfen** — stumm. Eine Angabe fallen zu lassen ist ungleich billiger als neun Vorkommen zu löschen, und die Anzeige verspricht das Verworfene ohnehin schon. Ein sichtbarer Hinweis braucht einen Copy-Key und damit den Designer; der Eintrag steht in [docs/TODO.md](./TODO.md).

### Consequences

- Anzeige und Schreibpfad sagen dasselbe. Der Widerspruch, der `canApplyOptimistically` zu seiner Ausnahme für datumsändernde `all`/`forward`-Edits gezwungen hat, ist damit einseitig aufgelöst — die Ausnahme bleibt trotzdem richtig, weil das Overlay eine verworfene Änderung nicht zeigen soll.
- Wird eine Serie zum Einzeltermin gemacht (`recurrence.rrule_freq === null`), gilt die Eingabe literal und landet auf dem Datum der bearbeiteten Occurrence — Decision 3, nicht Decision 1. `isRecurring` allein unterscheidet die beiden Fälle nicht, weil es den Master vor dem Schreiben beschreibt und bei „Keine Wiederholung" noch `true` ist; der `recurrence`-Zweig in `applyEditScope` prüft deshalb zusätzlich `recurrence.rrule_freq !== null`, bevor er ankert. Ohne Regel gibt es kein `dtstart` mehr zu schützen, verloren geht also nichts.
- `anchoredChanges` rechnet mit lokalen Gettern, wie `withTimeOfDay` es tut. Sobald `events` eine eigene Zeitzone trägt (ADR-033), gehört die Tageszeit in dieser Zone genommen — das ist der nächste PR desselben Blocks und der einzige bekannte Folgeschritt.

## ADR-033 — Serien werten in Wandzeit aus: `events.timezone`, kein `tzid` (2026-09-09)

### Status

Accepted. Ergänzt [ADR-008](#adr-008--kalender-v1-abgeschlossen-reminder-recurrence-editor-multi-day-2026-07-28) (Recurrence-V1) und [ADR-032](#adr-032--alle-termine-verankert-die-serie-nicht-neu-2026-09-09) (Serienanker). Löst nichts ab. Zweiter von drei ADRs aus Block 1 der Roadmap (032 Anker → 033 Zonenmodell → 034 Occurrence-Schlüssel).

### Context

Serientermine sprangen über eine Zeitumstellung um eine Stunde. Gemessen unter `TZ=Europe/Berlin`: eine wöchentliche Serie ab `2026-10-06 18:00` (CEST) stand ab dem 27.10. auf **17:00**; in der Gegenrichtung stand eine Serie ab `2026-03-09 08:00` ab dem 30.03. auf **09:00**. Ursache: `buildRule` in [features/calendar/rrule.ts](../features/calendar/rrule.ts) übergab ein nacktes `Date` an `rrule`, das absolut — im gleichbleibenden UTC-Abstand — rechnet; gelesen wurde das Ergebnis danach mit lokalen Gettern.

Der naheliegende Fix, `rrule`s eigene `tzid`-Option, schied aus. `rrule@2.8.1` rechnet in `dateInTimeZone` ([dateutil.js, an die Version gepinnt](https://unpkg.com/rrule@2.8.1/dist/esm/dateutil.js)) `targetOffset − localOffset` und ist damit nur korrekt, wenn die **Prozess-Zeitzone UTC** ist. Nachgemessen mit einer Serie ab `2026-10-06 18:00` und `tzid: "Europe/Berlin"`:

| Prozess-TZ         | Ergebnis                                 |
| ------------------ | ---------------------------------------- |
| `UTC`              | 18:00 Berlin durchgehend ✔               |
| `Europe/Berlin`    | reiner No-op ✘ — **der Produktionsfall** |
| `America/New_York` | 14:00 Berlin ✘                           |

Eine React-Native-App läuft in der Gerätezone — der No-op-Zweig ist also genau der Fall, der zählt.

Vor der ersten Zeile Code stand deshalb eine Gegenprobe: Trägt natives `Intl.DateTimeFormat` mit einer `timeZone`-Option und `formatToParts` unter Hermes die Sommerzeitregel, oder nur einen festen Offset? Das Repo hatte bis dahin an keiner Stelle zur Laufzeit `Intl` benutzt — `features/auth/avatarColor.ts` erwähnt `Intl.Segmenter` nur in einem Kommentar. Bestanden auf **beiden** Plattformen: iOS (Apples ICU) und Android (Java-ICU) lieferten für `Europe/Berlin` je `02:00` (1. Juli) und `01:00` (1. Januar) — also die echte Sommerzeitregel, nicht ein fester Offset. Kein Polyfill nötig.

### Decisions

1. Die Zone ist eine **Spalte** auf `events` (`supabase/migrations/20260909115548_events_timezone.sql`), nicht die Gerätezone des Lesers — sonst wertete dasselbe Ereignis auf zwei Geräten verschieden aus, und ein serverseitiger Reminder-Worker könnte es gar nicht.
2. Die Regel wird vollständig in **Wandzeit** ausgewertet; das Floating verlässt [features/calendar/rrule.ts](../features/calendar/rrule.ts) nicht. `dtstart`, `until` und die `between`-Grenzen gehen als floating hinein (Wandzeit in den UTC-Feldern eines `Date`), `rrule` rechnet damit DST-frei, und [features/calendar/timezone.ts](../features/calendar/timezone.ts) rechnet die Ergebnisse zonenbewusst zu echten Instants zurück. `tzid` wird nirgends gesetzt.
3. Die **doppelte Stunde** (Berlin, 25.10., 02:30 existiert zweimal) nimmt den **früheren** Zeitpunkt, die **Sprung-Lücke** (Berlin, 29.03., 02:30 existiert nicht) den **späteren**. `floatingToInstant` sondiert dafür **zwei Stellen ±26 Stunden** außerhalb jedes Umstellungsfensters statt eines Zweipasses am Wert selbst — ein Zweipass (Offset an der Wandzeit schätzen, dann am Ergebnis korrigieren) konvergiert in der doppelten Stunde nachweislich auf den _zweiten_ Zeitpunkt, weil beide Zwischenschritte schon hinter der Umstellung landen.
4. Die **Dauer** eines Vorkommens ist eine Wandzeit-Dauer, nicht die Differenz zweier Instants — sonst endete ein mehrtägiger Termin über eine Umstellung hinweg eine Stunde zu früh. Das **Suchfenster**, mit dem `expandRecurrence` Kandidaten holt, bleibt dagegen absolut: dort geht es um eine echte Zeitspanne, nicht um eine Wanduhr.
5. `setRruleUntil` schreibt einen **Tagesende-Instant** in der Zone des Termins statt eines nackten `yyyy-MM-dd` — Postgres castete den Datumsstring sonst in der Session-Zone (UTC) zu Mitternacht, also 02:00 Ortszeit, und eine tägliche Serie verlor damit ihr Vorkommen am Cutoff-Tag.
6. Die Zone ist im Termin-Formular **unsichtbar** und kommt von `deviceTimeZone()` ([features/calendar/deviceTimeZone.ts](../features/calendar/deviceTimeZone.ts)) — ein eigenes Modul statt eines Exports aus `timezone.ts`, damit dessen Tests unter `bun test` ohne Modul-Mock für `expo-localization` laufen.

### Consequences

- **Erste Laufzeit-Abhängigkeit von `Intl`** im gesamten Repo, belegt durch die Gegenprobe oben — bislang kam die Funktion nur in einem Kommentar vor. Kein Polyfill eingebaut; sollte eine künftige Plattform die Gegenprobe nicht bestehen, ist `@formatjs/intl-datetimeformat` der von Expo dokumentierte Ausweg.
- Ein Zonen-Picker fehlt weiterhin ([docs/TODO.md](./TODO.md)) — die anlegende Person muss in der Zone sein, in der der Termin stattfindet.
- Termine, die vor dieser Migration angelegt wurden, tragen alle den Spalten-Default `Europe/Berlin`, unabhängig davon, in welcher Zone sie tatsächlich gemeint waren.
- Von den 235 bestehenden Kalender-Assertions wurde **keine einzige** rot, weil keine Bestands-Fixture eine Serie über eine Umstellung führt. Der Beleg für den Fix sind ausschließlich die neu geschriebenen Tests — die laufen dafür unter drei Runner-Zonen (`Europe/Berlin`, `UTC`, `America/New_York`) mit identischer Erwartung.
- [ADR-032](#adr-032--alle-termine-verankert-die-serie-nicht-neu-2026-09-09) hatte angekündigt, `anchoredChanges` nehme die Tageszeit „sobald `events` eine eigene Zeitzone trägt" in dieser Zone. Sie trägt sie jetzt — der Schreibpfad zieht aber noch nicht nach: `anchoredChanges` (`recurrence.ts`), `withTimeOfDay` (`optimisticEvents.ts`) und `recurrenceToRrule` (`createMutation.ts`) rechnen weiterhin mit lokalen Gettern, also der Zone des **Lesers**, nicht mit `events.timezone`. Ein reines Öffnen-und-Speichern mit Scope „alle" von einem Gerät, dessen Zone davon abweicht, verschiebt die ganze Serie dauerhaft um eine Stunde — die Asymmetrie zum jetzt zonenbewussten Lesepfad ist neu und in [docs/TODO.md](./TODO.md) verzeichnet.

## ADR-034 — Der Occurrence-Schlüssel: `occurrenceKey` trennt Regel-Datum von Anzeigedatum (2026-09-14)

### Status

Accepted. Ergänzt [ADR-008](#adr-008--kalender-v1-abgeschlossen-reminder-recurrence-editor-multi-day-2026-07-28), [ADR-032](#adr-032--alle-termine-verankert-die-serie-nicht-neu-2026-09-09) und [ADR-033](#adr-033--serien-werten-in-wandzeit-aus-eventstimezone-kein-tzid-2026-09-09). Löst nichts ab. Dritter von drei ADRs aus Block 1 der Roadmap (032 Anker → 033 Zonenmodell → 034 Occurrence-Schlüssel) — deckt D1 der beiden in Roadmap 1.3 gebündelten Einträge ab. D2 (die Kandidatenmenge für aus dem Fenster verschobene Exceptions) bleibt offen.

### Context

`CalendarOccurrence` trug bislang ein einziges Datumsfeld, `occurrenceDate` — das von `expand.ts` aus dem aufgelösten Instant der Occurrence gebildete, mit lokalen Gettern in der Zone des Lesers formatierte Datum. Dasselbe Feld diente zugleich als Zeilenname in `event_exceptions` (`occurrence_date`), als Eingabe für den Versionsvergleich (`occurrenceVersion`), als React-Key in Kalender und Dashboard und als Routen-Parameter `occ` im Deep-Link. Solange eine Occurrence nicht per Override verschoben ist, ist das harmlos — Anzeigedatum und die Zeile, die sie meint, sind dasselbe Datum. Verschiebt `EventEditScreen` eine Occurrence mit Scope „Nur diesen" auf einen anderen Tag, fallen beide auseinander: Die Exception-Zeile liegt unter dem ursprünglichen, von der **Regel** erzeugten Datum, das Anzeigedatum zeigt den neuen Tag. Ein Schlüssel, der auf dem Anzeigedatum baut, trifft danach die falsche — oder gar keine — Zeile.

Drei stille Fehlschläge liefen aus genau dieser Verwechslung. `expand.ts` rief `occurrenceVersion(row, occurrenceDate)` mit dem aufgelösten statt dem Regel-Datum auf — ein vorbestehender Fehler, der beim Umbau auffiel und mitbehoben wurde: `occurrenceVersion` selbst war nie kaputt, der Aufrufer suchte nur die falsche Zeile, und eine fremde Änderung an der inhaltsgebenden Exception ging beim Konfliktvergleich deshalb unbemerkt durch. Ein zweites Bearbeiten derselben verschobenen Occurrence schrieb, weil dieselbe Verwechslung auch im Schreibpfad steckte, eine wirkungslose zweite Exception-Zeile statt die bestehende zu ändern, und meldete Erfolg. Ein Löschen mit „Nur diesen" ging aus demselben Grund ins Leere.

Die Zonenfrage dahinter wurde erst durch [ADR-033](#adr-033--serien-werten-in-wandzeit-aus-eventstimezone-kein-tzid-2026-09-09) sichtbar. Seit dort sind die Occurrence-**Instants** zonenkorrekt — `timezone.ts` rechnet an den Rändern zwischen Regel-Wandzeit und echtem Instant um —, die Datumsschlüssel selbst entstanden aber weiterhin mit lokalen `Date`-Gettern, also in der Zone des **Lesers**. Gemessen an einem täglichen Berliner Termin um 00:30 Ortszeit: derselbe Datensatz führt dieselbe Occurrence unter `TZ=Europe/Berlin` als `2026-06-03`, unter `TZ=America/New_York` als `2026-06-02`. Eine Absage vom Berliner Gerät aus griff auf einem Gerät in einer westlichen Zone am falschen Tag.

Eine zweite, unabhängige Folge derselben Verwechslung: Identität und Anzeigedatum sind nicht dasselbe. Ein Override kann eine Occurrence auf einen Tag verschieben, an dem die Serie **ohnehin** ein reguläres Vorkommen hat — beide trügen dann dasselbe `occurrenceDate`. Ein Gruppierungs- oder React-Key, der auf dem Anzeigedatum baut, kollidiert in diesem Fall (`spans.ts`s `groupSpans`, die Tageslisten in `KalenderScreen` und `DashboardScreen`); eine der beiden Occurrences verschwindet aus der Liste, ohne Fehler. Ein Regressionstest hält das fest und war vor der Umstellung nachweislich rot.

Der Schreibpfad hatte zusätzlich sein eigenes, symmetrisches Problem: `anchoredChanges` (`recurrence.ts`), `withTimeOfDay` (`optimisticEvents.ts`, inzwischen als gemeinsamer Helfer `mergeDateAndTimeOfDay` nach `timezone.ts` gezogen) und `recurrenceToRrule` (`createMutation.ts`, dort bestimmte `startAt.getDay()` das `rrule_byweekday`) nahmen weiterhin Wanduhrkomponenten in der Zone des **Lesers**. Ein Öffnen-und-Speichern mit Scope „alle" von einem Gerät in einer anderen Zone als `events.timezone` verschob damit die ganze Serie um eine Stunde. Diese drei Stellen ließen sich nicht isoliert auf `events.timezone` umstellen, solange `consumedBefore` und der Startdatums-Vergleich in `applyEditScope`/`applyDeleteScope` noch mit lokalen Gettern im Geräte-Datumsraum arbeiteten — alle vier Stellen mussten im selben Zonenraum rechnen, sonst hätte ein isolierter Fix die Diskrepanz nur verschoben statt behoben. Erst der zonenkorrekte `occurrenceKey` gibt beiden Seiten denselben Referenzraum: die Zone des Termins.

### Decisions

1. **`CalendarOccurrence` trägt zwei Datumsfelder statt eines.** `occurrenceKey` benennt die Zeile in `event_exceptions` und gehört dem **Termin**; `occurrenceDate` bleibt das aufgelöste Anzeigedatum und gehört dem **Leser**. Alles, was eine `event_exceptions`-Zeile meint — der Exception-Lookup in `expand.ts`, der Versionsvergleich (`occurrenceVersion`), `EventOps.cancelOccurrence`/`modifyOccurrence`, der Route-Parameter `occ` —, schlüsselt auf `occurrenceKey`. Ohne Override beziehen sich beide auf denselben Instant und sind gleich, solange Gerätezone und Terminzone denselben Kalendertag sehen — das ist der Normalfall, aber keine Garantie: Fällt die Tagesgrenze dazwischen, laufen beide trotz fehlenden Overrides auseinander (Decision 4).
2. **Der Schlüssel entsteht in `row.timezone`, das Anzeigedatum in der Zone des Lesers.** `expand.ts` bildet `occurrenceKey` über `zonedDateKey(occurrenceStart, row.timezone)`, `occurrenceDate` weiterhin über lokale Getter auf demselben Instant. `CalendarOccurrence` bekommt dafür ein eigenes `timezone`-Feld, das `row.timezone` mitträgt — der Schreibpfad (Decision 5) braucht ihn an der Oberfläche.
3. **Identität ist der Schlüssel, nicht das Anzeigedatum.** `spans.ts`s `groupSpans` und die React-Keys der Tageslisten in `KalenderScreen` und `DashboardScreen` bauen auf `occurrenceKey`, nicht auf `occurrenceDate` — weil ein Override eine Occurrence auf einen Tag verschieben kann, an dem die Serie ohnehin ein reguläres Vorkommen hat, und zwei Occurrences mit demselben Anzeigedatum sonst kollidieren.
4. **Der Route-Parameter `occ` trägt den Schlüssel.** Ein Deep-Link von vor diesem PR trägt noch ein aufgelöstes Datum — gebildet in der **Gerätezone** des Erstellers, nicht in `row.timezone`. Für eine unverschobene Occurrence, deren Ersteller im selben Kalendertag wie die Terminzone lag, greift `useEvent`s `expanded.find(...) ?? expanded[0]`-Fallback trotzdem (beide Felder waren zu dem Zeitpunkt gleich). Bei einer verschobenen Occurrence ist der Fall nicht so harmlos, wie „`find` findet nichts, fällt zurück" klingt: Weicht die Gerätezone des Link-Öffners von `events.timezone` so ab, dass die Tagesgrenze fällt (ein täglicher Berliner Termin um 00:30, geöffnet in `America/New_York`), trägt der alte Link z. B. `"2026-06-01"`, während der `occurrenceKey` derselben Occurrence `"2026-06-02"` lautet. `find` schlägt dann **nicht** fehl — es trifft die **Nachbar-Occurrence**, deren Schlüssel zufällig mit dem alten Datum übereinstimmt. Der Nutzer landet auf einem plausibel aussehenden, falschen Termin, und ein anschließendes „Nur diesen" schreibt oder löscht die Exception-Zeile des Nachbarn statt der gemeinten. Nur bei einem echten Nicht-Treffer greift `expanded[0]`. Der Vektor ist schmal (keine Push- oder Mail-Deep-Links, nur Browser-Tab oder Lesezeichen) — aber „kein Datenverlust, nur ein falsches Ziel" gilt seitdem nicht mehr uneingeschränkt.
5. **In der Zone des Termins statt der des Geräts rechnen `anchoredChanges`, `mergeDateAndTimeOfDay`, `recurrenceToRrule` und dessen Inverse `rruleToRecurrence` — und, seit der PR-121-Review auf diesem Zweig, zusätzlich `canApplyOptimistically` sowie die Fenstergrenzen-Berechnung für eine angeforderte Occurrence.** Die ersten drei nehmen ihre Wanduhrkomponenten in `master.timezone`/`occurrence.timezone`/`vars.timezone` statt in der Geräte-Zone (`mergeDateAndTimeOfDay` in `timezone.ts` versorgt sowohl `applyOptimisticChanges` als auch `anchoredChanges`). Möglich wurde das erst, weil `consumedBefore` und der Startdatums-Vergleich in `applyEditScope`/`applyDeleteScope` seit Decision 2 ebenfalls über `zonedDateKey(d, master.timezone)` statt lokaler Getter laufen — vorher waren alle vier Stellen (diese drei plus der Datumsvergleich aus Decision 2) an denselben Geräte-Datumsraum gebunden, und ein isolierter Fix an nur einer hätte die Diskrepanz nur verschoben. `rruleToRecurrence` — die Inverse von `recurrenceToRrule`, für den Rückweg vom gespeicherten `rrule_byweekday` zur Radio-Option im Bearbeiten-Formular — las den Wochentag zunächst noch mit `startAt.getDay()` in der Geräte-Zone, obwohl `recurrenceToRrule` beim Schreiben längst über `instantToFloating(startAt, timeZone)` in der Terminzone las: Für einen Start nahe Mitternacht widersprachen sich beide Richtungen, die Wochentags-Option kam `null` zurück, und `EventEditScreen` blendete den Wiederholungs-Editor für eine eigentlich darstellbare Regel aus. Noch auf diesem Zweig nachgezogen (Commit „`rruleToRecurrence` liest den Wochentag in der Terminzone"), aber bis zu dieser Überarbeitung in keinem ADR festgehalten. `anchoredChanges` hatte zusätzlich eine eigene, unabhängige Lücke: Der Anker saß von Anfang an korrekt in `master.timezone`, seine **Dauer** zwischen `changes.start_at` und `changes.end_at` wurde aber weiterhin absolut genommen — überquerte die bearbeitete Spanne eine Zeitumstellung, die verankerte aber nicht (oder umgekehrt), verschob eine absolute Addition die vom Nutzer gewählte End-Uhrzeit. Behoben nach demselben Muster wie `floatingDurationMs` in [expand.ts](../features/calendar/expand.ts) (ADR-033). Zwei weitere Stellen kamen mit der PR-121-Review dazu: `canApplyOptimistically`s Datumsvergleich (`optimisticEvents.ts`) — siehe Decision 6 für die Begründung, warum gerade diese Stelle erst nachträglich fällig wurde —, und die Fenstergrenzen-Berechnung für eine angeforderte Occurrence (`useEvent`, `EventEditScreen`s Konflikt-Dialog), die Tagesanfang/-ende eines angeforderten `occurrenceKey` bislang lokal statt in `row.timezone` bildete; jetzt `eventLookupWindow`, ein eigenes Modul `eventWindow.ts`, ausgelagert aus `hooks.ts`, weil `hooks.ts` über `design-system/ThemeProvider` transitiv `nativewind` importiert und deshalb unter `bun test` nicht ladbar ist. Die Aussage gilt für genau diese Stellen, nicht für „den Schreibpfad" insgesamt: `toAllDayRange` ([dateRange.ts](../features/calendar/dateRange.ts)), das `EventEditScreen` beim Speichern eines Ganztages-Termins aufruft, rechnet weiterhin mit lokalen Gettern (`startOfDay`, `set({ hours: 23, minutes: 59 })`) in der Geräte-Zone — vorbestehend, nicht Teil dieses PRs, offene Ausnahme in [docs/TODO.md](./TODO.md).
6. **`canApplyOptimistically` vergleicht seinen Datumswert jetzt in der Zone des Termins, nicht des Geräts.** Der Vergleich (`optimisticEvents.ts`) bildete `changes.start_at` bislang mit `format(new Date(args.changes.start_at), "yyyy-MM-dd")` in der Geräte-Zone, während `args.occurrenceKey` seit Decision 2 ein Regel-Datum in der Terminzone ist. Das stand hier ursprünglich als bewusst unangetastete Grenze — nicht, weil es unwichtig gewesen wäre, sondern weil es zu dem Zeitpunkt **folgenlos** war: `anchoredChanges` machte serverseitig denselben Geräte-Zonen-Fehler, und zwei falsche, aber übereinstimmende Werte ergeben ein richtiges Ergebnis. Genau diese Symmetrie ist mit Decision 5 gefallen — seit `anchoredChanges` (samt seiner Dauer) zonenkorrekt rechnet, konnte dieser Client-Check auf einem Gerät in einer anderen Zone als der des Termins einmal zu viel oder zu wenig zeigen, bis der ohnehin folgende Refetch korrigierte. Der Fehler war die ganze Zeit da; sichtbar wurde er erst, als die zweite Stelle verschwand, die ihn bis dahin gespiegelt hatte. Noch auf diesem Zweig behoben, vor dem Merge: Der Vergleich läuft jetzt über `zonedDateKey(new Date(args.changes.start_at), args.timezone) === args.occurrenceKey`, mit `timezone` als neuem Pflichtfeld an `canApplyOptimistically` und `UpdateEventVars` — der Aufrufer (`EventEditScreen`) hatte die Zone der Occurrence ohnehin schon zur Hand, dieselbe, die bereits an `recurrenceToRrule` geht. Die Folge blieb durchgehend auf die Anzeige beschränkt, nie auf den gespeicherten Wert — das galt vor wie nach dem Fix; der Docstring hält das jetzt als Einordnung fest, nicht mehr als offene Grenze.

### Consequences

- Die drei Schreibpfad-Tests waren vor dem Fix unter `TZ=Europe/Berlin` grün und unter `TZ=America/New_York` rot — genau diese Asymmetrie war der Fehler, nicht ein einzelner falscher Wert. Sämtliche Suiten laufen unter drei Runner-Zonen (`Europe/Berlin`, `UTC`, `America/New_York`) mit identischem Ergebnis — 760 Tests beim ursprünglichen Landen dieses ADRs, 766 nach Abschluss der PR-121-Review (neue Tests aus den Befunden B–D).
- Der vorbestehende Fehler in `expand.ts` (`occurrenceVersion` mit aufgelöstem statt Regel-Datum aufgerufen) ist mit behoben. Der zugehörige TODO-Eintrag „Eine auf einen anderen Tag verschobene Occurrence fällt aus dem Versions-Schlüssel" ist damit erledigt und entfernt.
- [ADR-033](#adr-033--serien-werten-in-wandzeit-aus-eventstimezone-kein-tzid-2026-09-09)s Consequences hatten die Schreibpfad-Lücke (Decision 5 hier) als neu benannt; beim Umbau kam zusätzlich der Forward-Schnitt als zweite, unabhängige Vermischung desselben Musters zutage (`occurrenceDate` entstand in der Geräte-Zone, `endOfDayInstant` interpretierte es in `master.timezone`). Beide sind mit diesem PR geschlossen; der zugehörige TODO-Eintrag ist entfernt.
- Eine Grenze bleibt offen und steht in [docs/TODO.md](./TODO.md): Deep-Links von vor diesem PR landen auf der falschen Occurrence derselben Serie (Decision 4). Die zweite, hier ursprünglich genannte Grenze — `canApplyOptimistically`s Geräte-zonen-Vergleich (Decision 6) — ist noch auf diesem Zweig geschlossen worden, bevor er gemergt wurde; der zugehörige TODO-Eintrag ist entfernt.
- Roadmap 1.3 bleibt zur Hälfte offen: Der Versions-Schlüssel-Teil (D1) ist mit diesem ADR abgeschlossen, die Kandidatenmenge für aus dem Fenster verschobene `modified`-Exceptions (D2 — `expand.ts`s `expandRecurrence` müsste `event_exceptions` selbst einbeziehen) bleibt offen und bekommt einen eigenen PR.

## ADR-035 — Der Override-Vertrag: Kandidaten aus `event_exceptions`, `description` im Vertrag (2026-09-15)

### Status

Accepted. Ergänzt [ADR-008](#adr-008--kalender-v1-abgeschlossen-reminder-recurrence-editor-multi-day-2026-07-28), [ADR-033](#adr-033--serien-werten-in-wandzeit-aus-eventstimezone-kein-tzid-2026-09-09) und [ADR-034](#adr-034--der-occurrence-schlüssel-occurrencekey-trennt-regel-datum-von-anzeigedatum-2026-09-14). Löst nichts ab. Vierter ADR aus Block 1 der Roadmap: ADR-032/033/034 zählten drei, weil die Kandidatenmenge (D2) dort als offener Rest neben dem Occurrence-Schlüssel (D1) stand; dieser ADR schließt sie und damit Roadmap 1.3.

### Context

ADR-034 hat eine per Override verschobene Occurrence **adressierbar** gemacht — `occurrenceKey` benennt seither die Zeile in `event_exceptions`, `occurrenceDate` das Anzeigedatum. Sichtbar war sie damit nicht. Die Kandidatenmenge einer Serie kam ausschließlich aus `rule.between(...)`, also aus Regel-Daten, und ein Override verschiebt eine Occurrence gerade von ihrem Regel-Datum weg.

Nachgemessen am 2026-09-15 an einer wöchentlichen Montagsserie ab `2026-06-01 09:00 Europe/Berlin`, deren Vorkommen vom 29.06. per Scope „Nur diesen" auf den 20.07. verschoben ist. Das Juli-Fenster (01.–31.07.) lieferte die Schlüssel

```
2026-07-06, 2026-07-13, 2026-07-20, 2026-07-27
```

— der Schlüssel `2026-06-29` fehlt, obwohl die Occurrence nach der Verschiebung mitten in diesem Monat liegt. Das Juni-Fenster (01.–30.06.) lieferte

```
2026-06-01, 2026-06-08, 2026-06-15, 2026-06-22
```

— dort fehlt sie ebenso, und zwar richtigerweise: Der Fensterfilter verwirft sie, weil sie im Juni nicht mehr stattfindet. **An beiden Daten unsichtbar**, ohne Fehler, ohne Meldung. Nach dem Fix führt dasselbe Juli-Fenster fünf Occurrences, die verschobene als erste — `occurrenceKey` `2026-06-29`, `occurrenceDate` `2026-07-20` —, das Juni-Fenster unverändert vier.

Der **Kollisionsfall** fällt damit mit an: Der 20.07. ist ein Montag, an dem die Serie ohnehin stattfindet. Nach dem Fix tragen zwei Einträge dasselbe `occurrenceDate` `2026-07-20` und die verschiedenen Schlüssel `2026-06-29` und `2026-07-20`. Dass beide überleben, trägt die Identitätsentscheidung aus [ADR-034](#adr-034--der-occurrence-schlüssel-occurrencekey-trennt-regel-datum-von-anzeigedatum-2026-09-14) — dort als vorausgedachter Fall begründet, hier zum ersten Mal tatsächlich eingetreten.

**`description` stand im Vertrag und wurde trotzdem nie gelesen.** Der Spalten-Comment von `event_exceptions.override` nennt seit der ersten Migration fünf anerkannte Keys — `title`, `description`, `start_at`, `end_at`, `location` —, und `modifyOccurrence` schreibt sie auch alle. `applyOverride` las vier davon. Gemessen an derselben Serie mit einer Exception am 08.06., die `title: "Geändert"` und `description: "Override-Notiz"` trägt: Der Titel kam an (`2026-06-08=Geändert`), die Beschreibung nicht — alle fünf Occurrences des Juni-Fensters zeigten `Master-Notiz`. `applyOptimisticChanges` verschluckte sie folgerichtig ebenfalls, mit einem Kommentar, der genau das begründete („Sie hier zu zeigen hieße, sie eine Sekunde später vom Refetch wegnehmen zu lassen").

**Ein kaputtes `override.start_at` leerte den gesamten Kalenderbereich.** `applyOverride` gab den Wert unbesehen in `new Date(...)`; ein `{"start_at":"kein-datum"}` ergab eine `Invalid Date`, und `format(resolved.startAt, "yyyy-MM-dd")` quittierte das mit `RangeError: Invalid time value`. Gemessen mit zwei Zeilen im selben Aufruf — der kaputten Serie und einem völlig unbeteiligten Einzeltermin: Der Wurf riss **beide** mit, weil `expandEvents` alle Zeilen des Fensters in einer Schleife abarbeitet. Über den App-Schreibpfad ist der Fall nicht erreichbar (`modifyOccurrence` schreibt ISO-Strings), über direkte DB-Schreibzugriffe, einen künftigen serverseitigen Writer oder eine Migration schon.

**Und eine weit entfernte verschobene Occurrence war über ihren eigenen Link nicht erreichbar.** `eventLookupWindow` baut sein Fenster um das angeforderte Regel-Datum; ein Override kann die Occurrence darüber hinausschieben. Gemessen an derselben Serie mit einer Exception am Regel-Datum `2027-10-18`, per Override auf den 25.10.2027 verschoben: Das Fenster endete bei `2027-10-18T21:59:59.999Z`, der Override-Start `2027-10-25T07:00:00.000Z` lag dahinter. `expandEvents` erzeugte die Occurrence, der Fensterfilter verwarf sie wieder, `find` lief leer, und der `expanded[0]`-Fallback zeigte **das erste Vorkommen der Serie** — einen anderen Termin, ohne jede Meldung. Dieselbe Klasse wie Befund B aus [PR #121](https://github.com/SvenSonnborn/ElternFlowAI/pull/121), der dieselbe Funktion für den unverschobenen Fall repariert hat. Mit der Weitung endet dasselbe Fenster bei `2027-10-25T08:00:00.000Z`.

### Decisions

1. **Die Kandidatenmenge hat zwei Quellen.** Regel-Vorkommen aus `occurrencesBetween` plus die Regel-Vorkommen jener `modified`-Exceptions, deren Override-Intervall das Fenster schneidet und deren `occurrence_date` nicht schon in der Regel-Menge liegt (`movedExceptionOccurrences` in [expand.ts](../features/calendar/expand.ts)). Dedupliziert wird auf `occurrenceKey`. Der `if (!occurrences.length) continue;`-Abbruch steht seither **nach** der Kandidatenberechnung: Eine Serie, die im Fenster kein Regel-Vorkommen hat, kann trotzdem eine hierher verschobene Occurrence haben.
2. **Ein Exception-Kandidat entsteht nur an einem echten Vorkommen der Regel.** Verwaiste Exceptions überleben den Löschpfad — `deleteAllExceptions` läuft nur bei `ruleDiffers`, `deleteExceptionsFromDate` nur ab dem Schnitt —, und ohne die Prüfung erzeugte eine solche Zeile einen Phantom-Termin an einem Datum, an dem die Serie nie stattfand. Geprüft wird mit einem gezielten `occurrencesBetween` über den Tag in der Zone des Termins: ein zusätzlicher rrule-Aufruf pro verschobener Exception, und die sind die Ausnahme.
3. **Zurückgegeben wird das Regel-Vorkommen, nicht der Override-Start.** Nur so läuft der Kandidat durch dieselbe Auflösung wie jedes andere Vorkommen und trägt hinterher denselben `occurrenceKey`, dasselbe Versions-Token und dieselbe Exception-Kennzeichnung — sonst wäre die Sichtbarkeit auf Kosten der in ADR-034 erkämpften Identität erkauft.
4. **`description` kommt in den Override-Vertrag, `all_day` nicht.** Ersteres ist reine Code-Arbeit — die Spalten-Doku nennt den Key seit dem ersten Tag. Zweiteres bräuchte `all_day` in `EventChanges` und dafür einen `cal.edit.*`-Copy-Key, also den Designer; es bleibt als 🎨-Eintrag in [docs/TODO.md](./TODO.md), dessen Code-Teil dieser ADR aber vorzeichnet.
5. **Der Vertrag bekommt ein eigenes Modul ([override.ts](../features/calendar/override.ts)).** Seit Decision 1 und 7 hat er zwei Leser — die Auflösung in `expand.ts` und die Fensterweitung in `eventWindow.ts` —, und zwei Antworten auf „ist das überhaupt ein Datum?" liefen beim nächsten Fix auseinander. `isJsonObject`, `overrideDate` und `overrideInterval` liegen dort zusammen.
6. **Ein unparsbarer Datumswert wird verworfen, nicht durchgereicht.** Dieselbe Antwort wie bei einer unbekannten Zone (Befund D, [ADR-033](#adr-033--serien-werten-in-wandzeit-aus-eventstimezone-kein-tzid-2026-09-09)): Ein Termin zur Regel-Zeit ist ungleich besser als ein leerer Kalender.
7. **Das Suchfenster einer angeforderten Occurrence deckt ihr Override-Intervall mit ab** — und **nur** ihres, nicht das jeder anderen Exception derselben Serie, sonst zöge eine einzige weit verschobene Exception das Fenster jedes Detail-Aufrufs mit und `expandEvents` expandierte Jahre statt Tage. Die Weitung wirkt in beide Richtungen, weil ein Override ebenso in die Vergangenheit wie in die Zukunft verschieben kann. `eventLookupWindow` nimmt dafür die ganze Zeile (`row`) statt dreier Positionsparameter — es braucht ihre Exceptions ohnehin, und `start_at` und `timezone` holt es sich seither selbst.
8. **Die Tagesgrenzen-Rechnung zieht als `zonedDayBounds` nach [timezone.ts](../features/calendar/timezone.ts).** Drittes Vorkommen — `eventLookupWindow` (beide Grenzen), `endOfDayInstant` in `recurrence.ts` (nur das Ende) und die Vorkommens-Prüfung aus Decision 2 (beide) —, damit fällig nach der Repo-Regel „wartet auf ein drittes Vorkommen". Sie liefert `null` statt zu werfen, weil die Aufrufer verschieden antworten müssen: `eventLookupWindow` fällt auf sein Standardfenster zurück, `endOfDayInstant` wirft — ein aus Müll abgeleitetes `until` kürzte eine Serie still am falschen Datum. **Präzisiert in derselben Iteration:** `zonedDayBounds` prüfte zunächst nur die **Form** des Schlüssels (`DATE_KEY_PATTERN`, `^\d{4}-\d{2}-\d{2}$`) — ein `Date.UTC`-Überlauf wie `"9999-99-99"` bestand dieses Muster anstandslos und `Date.UTC` normalisierte ihn still auf ein Datum in `+010007`. Nachgemessen an einer unbegrenzten Tagesserie: ein Suchfenster von 2.915.008 Tagen, `expandEvents` brauchte darüber 31,2 Sekunden für 2.912.292 Occurrences — und der Schlüssel ist über den Routen-Parameter `occ` direkt von einer URL aus erreichbar. Ein Rundlauf-Check der drei Komponenten über `setUTCFullYear` (nicht `Date.UTC`, das zweistellige Jahre auf 1900+ abbildet) fängt das jetzt vor der Grenzenbildung ab; `null` bedeutet seither auch „kalendarisch ungültig", nicht mehr nur „falsch geformt" — die Aufteilung zwischen den Aufrufern (Fallback vs. Wurf) bleibt dieselbe. **Zweiter Nachtrag, noch in derselben Iteration:** Die erste Fassung dieses Rundlauf-Checks validierte mit `setUTCFullYear`, baute die beiden Grenzen danach aber erneut mit `Date.UTC` — zwei Semantiken in einer Funktion, die für Jahre unter 100 auseinanderliefen: `zonedDayBounds("0099-06-15", …)` bestand die Prüfung (Jahr 99 ist gültig), das Ergebnis trug aber Jahr 1999, weil der zweite `Date.UTC`-Aufruf dieselbe Jahrhundert-Abbildung erneut auslöste, die der Check gerade ausgeschlossen hatte. Die Grenzen entstehen jetzt direkt aus dem bereits validierten `probe` (Tagesanfang) plus einer Kopie mit `setUTCHours(23, 59, 59, 999)` (Tagesende) — eine Konstruktion, ein `Date.UTC`-Aufruf weniger.
9. **Keine Datenmigration für Alt-Exceptions** (Spec §6.6). Zeilen, die unter dem alten Verhalten als zweite, wirkungslose Exception am aufgelösten Datum entstanden sind, bleiben **im Regelfall** wirkungslos: Ihr `occurrence_date` ist meist kein Vorkommen der Regel, Decision 2 hält sie draußen. Ausnahme ist der Kollisionsfall — trifft das aufgelöste Datum zufällig auf einen Tag, an dem die Serie ohnehin ein reguläres Vorkommen hat, findet die Schlüsselsuche in `expand.ts` die Zeile trotzdem — die Exception-Map wird ungefiltert aus **allen** Zeilen der Serie gebaut und bei jedem Regel-Vorkommen per `exceptions.get(occurrenceKey)` abgefragt — und wendet ihren Override auf dieses reguläre Vorkommen an. Vorbestehend, von diesem ADR nicht verschlimmert. Beide Fälle aufzuräumen bräuchte dieselbe serverseitige RRULE-Auswertung, die es nicht gibt — die Schlussfolgerung „keine Migration" bleibt deshalb auch für den Kollisionsfall richtig.

### Consequences

- **Vierzehn Tests konnten vor ihrem jeweiligen Fix nicht grün sein.** Zum Override-Vertrag neun: die fünf Fälle in `override.test.ts`, die mangels Modul nicht einmal luden (`Cannot find module './override'`), dazu „eine im Override geänderte Beschreibung gewinnt gegen die Master-Zeile", „ein explizites null im Override löscht die Beschreibung", „ein kaputtes Override-Datum leert nicht den ganzen Kalender" (`RangeError: Invalid time value`) und „patcht die Beschreibung — seit ADR-035 überlebt sie den Weg" in `optimisticEvents.test.ts`. Zur Kandidatenmenge drei: „ROT VOR DEM FIX: sie erscheint im Fenster ihres aufgelösten Datums", „ROT VOR DEM FIX: der Kollisionsfall — zwei Einträge am selben Anzeigetag" und „eine Serie, deren einziges sichtbares Vorkommen ein Kandidat ist, verschwindet nicht". Zur Fensterweitung zwei: die beiden „ROT VOR DEM FIX"-Fälle in `eventWindow.test.ts`. Sechs weitere Fälle tragen bewusst das Präfix **GRENZWÄCHTER** und waren schon vorher grün — sie sichern, dass der Fix die Occurrence nicht zusätzlich an ihrem alten Datum zurückbringt, dass ein Fenster über beide Daten sie genau **einmal** führt (die Deduplizierung), dass ein Override ohne `start_at` nichts weitet, dass der Override einer **anderen** Occurrence das Fenster nicht mitzieht, dass eine verwaiste Exception an einem Nicht-Vorkommen der Regel keinen Phantom-Termin erzeugt und dass eine `cancelled`-Exception keinen Kandidaten erzeugt — Letzteres auch dann nicht, wenn ihr Override selbst verschiebende Daten trägt.
- Sämtliche Suiten laufen unter drei Runner-Zonen mit identischem Ergebnis: `Europe/Berlin`, `UTC` und `America/New_York` liefern je **793 pass, 1 todo, 0 fail, 1585 expect() calls über 794 Tests in 69 Dateien**.
- Zwei Einträge aus [docs/TODO.md](./TODO.md) sind erledigt und entfernt: **„Aus dem Fenster verschobene `modified`-Exceptions verschwinden"** (Calendar-Sektion, ein CodeRabbit-Finding aus der Multi-Day-Iteration) und **„`applyOverride` kennt `description` nicht"** (Optimistic-UI-Sektion).
- Eine Grenze ist neu entstanden und steht in [docs/TODO.md](./TODO.md): **„Ein Override nur mit `start_at` wird strenger gefenstert als aufgelöst"**. Fehlt `end_at`, setzt `overrideInterval` das Ende gleich dem Start; die Vorprüfung der Kandidatenmenge verwirft damit ein Intervall, das der Fensterfilter dahinter behalten würde. Über den App-Schreibpfad nicht erreichbar, weil `modifyOccurrence` `EventChanges` vollständig schreibt. Vertagt, bis es einen zweiten Schreiber gibt; dann ist die richtige Form absehbar statt geraten. **Präzisiert in derselben Iteration:** `applyOverride` selbst ließ `endAt` zunächst beim unveränderten Regel-Ende der Occurrence stehen, wenn nur `start_at` gesetzt war — `endAt < startAt` war damit möglich (nachgemessen: `start=2026-07-20T07:00Z`, `end=2026-06-29T09:00Z`, drei Wochen davor). Ein CodeRabbit-Fix auf diesen PR lässt `endAt` seither der ursprünglichen Dauer der Occurrence folgen; das invertierte Paar ist damit weg, die reine Fenster-Asymmetrie zwischen `overrideInterval` (kennt die Basis-Dauer weiterhin nicht) und dem Fensterfilter (der die Dauer jetzt kennt) bleibt bestehen.
- **Die Sichtbarkeit endet am Fetch-Prädikat, nicht an der Kandidatenmenge.** Decision 1 behebt die Expansion, nicht das Laden: `fetchEventsInRange` ([features/calendar/queries.ts](../features/calendar/queries.ts)) lädt eine Zeile nur, wenn `start_at` vor dem Fensterende liegt **und** `rrule_until` entweder `null` ist oder nicht vor dem Fensterstart liegt. Verschiebt ein Override eine Occurrence per Scope „Nur diesen" über `rrule_until` hinaus oder vor `start_at` zurück, greift keine der beiden Bedingungen — die Master-Zeile wird für dieses Fenster gar nicht erst geladen, und die Kandidatenmenge sieht sie nie. Die Occurrence bleibt dann im Monatsraster unsichtbar, an beiden Daten, genau wie vor diesem ADR. Über einen Direktlink bleibt sie erreichbar, weil `useEvent` per `id` über `fetchEventById` lädt, nicht über das Range-Prädikat. Vorbestehend, von diesem ADR nicht behoben; die Grenze steht als eigener Eintrag in [docs/TODO.md](./TODO.md).
- **Ein Nebenbefund aus derselben Prüfung wurde mitbehoben, stammt aber nicht aus diesem ADR.** Der Rundlauf-Check von Decision 8 deckte auf, dass `zoneOffsetMs` ([timezone.ts](../features/calendar/timezone.ts)) dieselbe Jahrhundert-Abbildung enthält wie der ursprünglich in `zonedDayBounds` entfernte zweite `Date.UTC`-Aufruf — nur unabhängig davon und mit größerem Wirkradius: `asUtc` entstand dort per `Date.UTC(at("year"), …)`, und für jedes Instant, dessen Wandzeit-Jahr in der Zielzone unter 100 liegt, bildete das auf 1900+ ab. Gemessen: `zoneOffsetMs(new Date("0099-06-15T12:00:00.000Z"), "UTC")` lieferte `59958144000000` statt `0` — in **jeder** Zone, auch `UTC`, wo der Offset exakt `0` sein muss, weil `formatToParts` selbst korrekt `year: "99"` liefert (keine `era`, keine Sonderform; geprüft). Betroffen war damit potenziell jede Funktion, die über `instantToFloating`/`floatingToInstant` lokalisiert — `mergeDateAndTimeOfDay`, `zonedDateKey`, `zonedDayBounds` selbst —, nicht nur der hier behandelte Fall. **Dieser Bug stammt aus [ADR-033](#adr-033--serien-werten-in-wandzeit-aus-eventstimezone-kein-tzid-2026-09-09), dem allerersten Commit von `timezone.ts`, und wurde nicht von diesem PR eingeführt** — er wurde bislang nur nie ausgelöst, weil `zonedDayBounds`s eigener (jetzt entfernter) `Date.UTC`-Aufruf jedes Jahr unter 100 schon vor dem Aufruf von `floatingToInstant` auf 1900+ hochgemappt hatte und `zoneOffsetMs` deshalb nie ein rohes zweistelliges Jahr zu Gesicht bekam. Der Fix ändert ausschließlich die Konstruktion von `asUtc` (`new Date(0)` plus `setUTCFullYear`/`setUTCHours` statt `Date.UTC`); für Jahre ≥ 100 ist das Ergebnis nachweislich bit-identisch (u. a. die `America/Sitka`-1867-Fixture in `expand.test.ts` und alle DST-Tests bleiben unverändert grün).
- **`all_day` bleibt der einzige offene Punkt des Override-Vertrags** und ist 🎨-blockiert: Der Code-Weg ist mit `description` vorgezeichnet, der Blocker ist allein der fehlende `cal.edit.*`-Copy-Key für den Ganztages-Schalter im Bearbeiten-Formular.
- Roadmap 1.3 ist damit vollständig — D1 mit [ADR-034](#adr-034--der-occurrence-schlüssel-occurrencekey-trennt-regel-datum-von-anzeigedatum-2026-09-14), D2 mit diesem ADR — und **Block 1 der Roadmap ist damit codeseitig abgearbeitet**: fünf PRs ([#117](https://github.com/SvenSonnborn/ElternFlowAI/pull/117) · [#118](https://github.com/SvenSonnborn/ElternFlowAI/pull/118) · [#119](https://github.com/SvenSonnborn/ElternFlowAI/pull/119) · [#121](https://github.com/SvenSonnborn/ElternFlowAI/pull/121) · dieser), vier ADRs, jeder mit einem Regressionstest, der vor dem Fix rot war. Offen bleibt allein der letzte Punkt der Definition of done dieses Blocks, die **Sichtprüfung der Serienbearbeitung am Simulator** — Web reicht dafür nicht, weil der Termin-Löschpfad dort gar nicht auslösbar ist (Block 3).

## ADR-036 — Der Aufgaben-Schreibpfad bekommt den Schnitt des Kalenders (2026-09-17)

### Status

Accepted. Ergänzt [ADR-031](#adr-031--conflict-detection-updated_at-beleben-dreiwertig-vergleichen-ein-dialog-im-root-layout-2026-09-04); löst nichts ab. Setzt Roadmap 2.1 um. Spec: [2026-09-17-tasks-delete-path-conflict-gaps-design.md](./superpowers/specs/2026-09-17-tasks-delete-path-conflict-gaps-design.md) §3 („PR 1 — Der Aufgaben-Schreibpfad").

### Context

ADR-031 hat den Aufgaben-Pfad mit einem Compare-and-Swap versehen, aber ohne Schnitt, an dem er ohne Netz zu prüfen wäre — belegt war er allein durch einen beobachteten Zwei-Client-Lauf. Und das _Löschen_ hatte gar keinen: Ein DELETE, das unter RLS oder nach einer Fremdlöschung null Zeilen trifft, meldet `error: null`, die Mutation „gelingt", gelöscht wurde nichts. Im Zwei-Client-Lauf beobachtet: A plant eine Löschung, B ändert dieselbe Aufgabe im 5-Sekunden-Undo-Fenster und speichert erfolgreich; nach Ablauf ist sie weg, ohne dass B ein Wort davon erfährt.

### Decisions

1. **`TaskOps` kapselt die drei PostgREST-Aufrufe** von `updateTask` und `deleteTask`; `createSupabaseTaskOps(client)` ist der einzige Ort, der für diese beiden Pfade den Client kennt. Gegenstück zu `EventOps`. Für die anderen beiden Mutationen gilt das ausdrücklich nicht — siehe Decision 3.
2. **Die Ops melden `true`/`false`, die reine Funktion urteilt.** Anders als `updateMaster` im Kalender wirft keine Op selbst: Das Klassifizieren braucht einen zweiten Aufruf (`fetchRow`), und eine Op, die eine andere ruft, ist keine mehr. Genau diese Verschränkung macht denselben Fix im Kalender teurer.
3. **Nur `update` und `delete` laufen über den Schnitt.** `useCreateTask` und `useToggleTaskDone` haben kein CAS und werden ohne Anlass nicht umgebaut; die Datei trägt dafür zwei Idiome.
4. **Das Löschen bekommt `baseVersion` und damit dasselbe CAS wie das Speichern** — plus `.select("id").maybeSingle()`, ohne das PostgREST null getroffene Zeilen als Erfolg meldet. Der 0-Zeilen-Guard und der Konflikt-Detektor sind dieselbe Zeile.
5. **Eine bereits verschwundene Zeile ist beim Löschen ein Erfolg, beim Speichern ein Fehler.** Beim Speichern geht Inhalt verloren; beim Löschen ist die Absicht erfüllt.
6. **Kein Parent-Guard in `useDeleteTask`.** `useCurrentParent` ist eine Query; ihr Wert wird beim Rendern in die Closure gefangen, und das DELETE läuft fünf Sekunden nach dem Unmount. Der Guard sähe den Stand von vorher und wäre blind für genau den Fall, für den er gebaut wäre. Der Abmelde-Fall ist über `flush()` in `useSignOut` bereits abgedeckt.
7. **`TaskEditScreen` schickt die eingefrorene `baseVersion`, nicht `task.updated_at` aus der lebenden Query** — dieselbe Invariante wie beim Speichern (ADR-031 Decision 6).
8. **Der Konflikt beim Löschen meldet sich als Toast-Aktion, nicht als Dialog** (`conflict.deleteAnyway`), ohne eigenes Undo-Fenster und ohne zweite Aktion am Retry. Wort für Wort die Regeln des Termin-Pfads.

### Consequences

- `features/tasks/mutations.ts` hat eine Testsuite; der Zwei-Client-Lauf ist nicht mehr der einzige Beleg für das Task-CAS. Der Adapter selbst wird mitgeprüft — ohne diese Fälle blieben alle Aufgaben-Tests grün, würde jemand `.eq("updated_at", …)` oder `.select("id")` entfernen.
- Offen bleibt eine Mehrdeutigkeit: Eine RLS-Ablehnung **ohne** Abmeldung liefert dasselbe Bild wie „schon gelöscht" — null Zeilen, leere Nachlese — und nimmt denselben stillen Weg. Sie zu trennen bräuchte eine serverseitige Auskunft und damit eine Migration; als Eintrag in [docs/TODO.md](./TODO.md) bis Block 7 vertagt.

## ADR-037 — Der Compare-and-Swap-Fall trägt seine Zeile: `updateMaster` liest nach, `EventConflictError.row` wird nicht-nullable (2026-09-18)

### Status

Accepted. Zwei verschiedene Verhältnisse zu [ADR-031](#adr-031--conflict-detection-updated_at-beleben-dreiwertig-vergleichen-ein-dialog-im-root-layout-2026-09-04), die nicht vermischt werden dürfen (dasselbe Muster wie [ADR-015](#adr-015--renovate-expos-versionshoheit-deckt-beide-vorgabe-kanäle-ab-2026-08-14) zu ADR-013):

- **Ergänzung.** Ergänzt außerdem [ADR-036](#adr-036--der-aufgaben-schreibpfad-bekommt-den-schnitt-des-kalenders-2026-09-17); löst keins von beiden ab.
- **Supersession** der letzten Aussage in ADR-031 Decision 12: „Beim CAS-Fall ohne fremde Fassung (`EventConflictError(null)`) gibt es nichts zu vergleichen; dort erscheint der Dialog **ohne** Zeilen, weil die Alternative — stilles Durchwinken — genau der Fehler wäre, gegen den diese Iteration gebaut ist." Diesen Fall gibt es seit diesem PR nicht mehr: Bei null getroffenen Zeilen liest `updateMaster` seither nach ([features/calendar/recurrence.ts](../features/calendar/recurrence.ts)) und wirft entweder `EventConflictError` **mit** der fremden Zeile oder, wenn auch die Nachlese leer bleibt, `EventNotFoundError` — nie mehr `EventConflictError(null)`. ADR-031 bleibt unverändert stehen; diese eine Aussage dort ist ab 2026-09-18 überholt. **Der Rest von Decision 12 gilt unverändert weiter:** Ein leerer Feldvergleich heißt weiterhin „kein Dialog, Schreibvorgang läuft mit frischer Basis durch", und ein Dialog **ohne** Vergleichszeilen bleibt möglich — aber nicht mehr aus dem in Decision 12 genannten Grund (dem CAS-Fall ohne fremde Fassung), sondern aus den dort nicht behandelten: `theirs === null`, wenn die angeforderte Occurrence außerhalb des Suchfensters lag (Decision 6 unten), einer beim Eintreffen des Konflikts noch nicht hydrierten Basis (`baseOccurrence`/`baseTask === null`), oder einem erschöpften Auto-Retry-Limit, ohne dass ein Feld abweicht. Der leere Dialog verschwindet nicht; nur der eine Auslöser, bei dem die fremde Fassung unbekannt war, tut es.

Setzt den zweiten Spiegelstrich von Roadmap 2.2 um — der erste, die fehlende Wiederholungsregel im Vergleich, bleibt offen und ist für ADR-038 (PR 3) vorgesehen. Zweiter von drei ADRs aus Block 2 der Roadmap (036 Aufgaben-Schreibpfad → 037 dieser → 038 die Regel im Vergleich). Spec: [2026-09-17-tasks-delete-path-conflict-gaps-design.md](./superpowers/specs/2026-09-17-tasks-delete-path-conflict-gaps-design.md) §4 („PR 2 — Der CAS-Fall trägt seine Zeile").

### Context

`updateMaster`s Compare-and-Swap wusste, _dass_ jemand dazwischengeschrieben hatte, nicht _was_: Traf das `UPDATE` null Zeilen, warf es `EventConflictError(null)`. Der Vergleichs-Dialog in `EventEditScreen` stand dann ohne Vergleichszeilen **und** ohne frische Basis-Version da — „Deine Fassung speichern" schickte zwangsläufig dieselbe veraltete `baseVersion` erneut und scheiterte wieder, bis der nächste Refetch durchgelaufen war. Ein seltener Fall (er verlangt einen fremden Schreibvorgang exakt zwischen dem Pre-Flight-Fetch in `updateEvent` und dem CAS in `updateMaster`), aber ein sackgassenartiger: Ohne einen manuellen Neuaufruf des Screens blieb der Nutzer im selben Fehler gefangen.

### Decisions

1. **Nachlese bei null getroffenen Zeilen** — dieselbe, die `updateTask` seit [ADR-031](#adr-031--conflict-detection-updated_at-beleben-dreiwertig-vergleichen-ein-dialog-im-root-layout-2026-09-04) und `deleteTask` seit [ADR-036](#adr-036--der-aufgaben-schreibpfad-bekommt-den-schnitt-des-kalenders-2026-09-17) schon machen. Der Kalender erbt sie von den Aufgaben; die Gegenrichtung — der injizierbare Deps-Schnitt — war PR 1.
2. **Der zusätzliche Roundtrip fällt ausschließlich im Fehlerfall an**, festgehalten im Test „Treffer → keine Nachlese": Trifft das CAS eine Zeile, liest `updateMaster` nichts nach.
3. **Eine leere Nachlese heißt `EventNotFoundError`, nicht `EventConflictError`.** „Weg" und „geändert" sind verschiedene Meldungen — dieselbe Trennung, die der Pre-Flight in `mutations.ts` bereits macht.
4. **`EVENT_SELECT` wird exportiert statt in `recurrence.ts` neu geschrieben.** Ein zweiter, handgeführter Spaltenstring hätte `EventWithRelations` unbemerkt falsch werden lassen können. Vorlage: `TASK_SELECT` aus ADR-036.
5. **`EventConflictError.row` wird nicht-nullable.** Der Compiler beweist jetzt, was der TODO-Eintrag aus ADR-031 gefordert hatte; zwei defensive Zweige, die kein Test je erreichen konnte, entfallen ersatzlos — der `if (row)`-Block und der tote `?? vars.baseVersion`-Rückfall in `showConflict` (`EventEditScreen`), sowie die `!err.row`-Hälfte von `if (!(err instanceof EventConflictError) || !err.row)` in `EventDetailScreen`.
6. **`theirs` bleibt nullable.** Occurrence außerhalb des Suchfensters ist ein anderer Zustand als „Fassung unbekannt" — vorher lagen beide unter demselben `null`, jetzt ist nur noch einer davon möglich, und der ist behandelbar: `row` ist da, die frische Version also berechenbar.

### Consequences

- Der zeilenlose Vergleichs-Dialog verschwindet nicht — `theirs === null` (Occurrence außerhalb des Suchfensters), eine noch nicht hydrierte Basis (`baseOccurrence`/`baseTask === null`) und ein erschöpftes Auto-Retry-Limit bleiben alle drei möglich. Was sich ändert: Er hat jetzt in jedem Fall eine frische Basis-Version, weil `row` nicht mehr fehlen kann — „Deine Fassung speichern" kann nicht mehr endlos gegen dieselbe veraltete Version laufen. Was verschwindet, ist der eine Auslöser, bei dem die fremde Fassung unbekannt war.
- Zwei Grenzen bleiben benannt: (a) „Fünf Schreib-Ops laufen ohne bedingte Versionsprüfung" ([docs/TODO.md](./TODO.md)) — `deleteMaster`, `modifyOccurrence`, `cancelOccurrence`, `setRruleCount` und `setRruleUntil` schreiben weiterhin unbedingt, das ist Block 7. (b) Die Verengung hat ihre eigenen toten Zweige nicht selbst aufgezeigt — `no-unnecessary-condition` ist im Repo aus (`eslint.config.js` lädt nur `recommendedTypeChecked`, die Regel steckt erst in `strictTypeChecked`), `tsc` meldete nur die Stellen, die `null` übergeben, nicht die, die auf `null` prüfen; die drei betroffenen Stellen mussten von Hand gefunden werden. Als Eintrag in [docs/TODO.md](./TODO.md) festgehalten.

## ADR-038 — Die Regel im Konflikt-Vergleich: ein Regel-Vergleich in `rule.ts`, zwei Dialogzeilen aus vorhandenen Keys (2026-09-18)

### Status

Accepted. Ergänzt [ADR-031](#adr-031--conflict-detection-updated_at-beleben-dreiwertig-vergleichen-ein-dialog-im-root-layout-2026-09-04) und [ADR-037](#adr-037--der-compare-and-swap-fall-trägt-seine-zeile-updatemaster-liest-nach-eventconflicterrorrow-wird-nicht-nullable-2026-09-18); löst nichts ab. Setzt den ersten Spiegelstrich von Roadmap 2.2 um — den zweiten hat ADR-037 umgesetzt — und ist der letzte von drei ADRs aus Block 2 der Roadmap (036 Aufgaben-Schreibpfad → 037 Nachlese im CAS-Fall → 038 dieser). Spec: [2026-09-17-tasks-delete-path-conflict-gaps-design.md](./superpowers/specs/2026-09-17-tasks-delete-path-conflict-gaps-design.md) §5 („PR 3 — Die Regel im Vergleich"), einschließlich des Nachtrags §5.0 vom 2026-09-18 und seines Punkts 4 vom 2026-09-30.

### Context

`differingEventFields` ([conflict.ts](../features/calendar/conflict.ts)) verglich nur die fünf `EventChanges`-Felder: Titel, Start, Ende, Ort, Beschreibung. Die Wiederholungsregel steckt nicht in `EventChanges`, sondern daneben in `RecurrenceChanges`, und floss nirgends in den Vergleich ein. Änderten zwei Eltern denselben Termin ausschließlich am Rhythmus, war die Feldliste leer; `showConflict` nahm den stillen Weg aus [ADR-031](#adr-031--conflict-detection-updated_at-beleben-dreiwertig-vergleichen-ein-dialog-im-root-layout-2026-09-04) Decision 12 und speicherte mit der frischen Version als Basis durch. Weil A's Schreibvorgang die Regel mitführte, prüfte `applyEditScope` dabei zuerst `ruleDiffers` und löschte per `deleteAllExceptions` sämtliche Exceptions der Serie — jede „Nur diesen"-Änderung und jede Absage —, bevor A's Regel geschrieben wurde. Ohne Dialog, ohne Meldung. Der Drei-Wege-Vergleich aus ADR-031 hatte die Lücke dabei schärfer gemacht: Hatte A neben der Regel auch ein Feld geändert, meldete sein zweiwertiger Vorgänger dieses Feld unfreiwillig als Konflikt mit — der Dialog erschien aus dem falschen Grund, aber er erschien. Dieses zufällige Sicherheitsnetz war ersatzlos entfallen (ADR-031, Consequences).

Vor dem Fix gemessen (Spec §1.1) an `differingEventFields`: A und B ändern beide nur den Rhythmus → `[]`; A ändert Titel **und** Regel, B nur die Regel → `[]`; Gegenprobe, B ändert den Titel → `["title"]`. Die ersten beiden Fälle stehen seither als Tests in `conflict.test.ts`, rot vor dem Fix.

Der TODO-Eintrag, aus dem dieser Auftrag stammte, fasste den Schaden einmal zu breit und einmal zu schmal. **Zu breit:** Der Verlust setzt voraus, dass A die Regel ebenfalls angefasst hat. `vars.recurrence` entsteht nur, wenn A den Wiederholungs-Editor bedient hat (`recurrenceDirty`, sonst liefert `buildRecurrenceChanges` `null`); ohne sie stehen die `rrule_*`-Spalten gar nicht im UPDATE, und B's Regeländerung überlebt. Der blinde Vergleich allein verliert nichts, erst zusammen mit einem Schreibvorgang, der die Regel mitführt. **Zu schmal:** Verloren geht mehr als die Regel — die Exceptions der ganzen Serie.

### Decisions

1. **Die Regel gehört zum Konfliktvokabular.** `EventConflictField` bekommt `"recurrence"`, `differingEventFields` einen vierten Parameter `mineRecurrence?: RecurrenceChanges | null` — die Regel, die der Schreibvorgang mitführt (`vars.recurrence`). Dreiwertig wie die fünf anderen Felder: ein Konflikt genau dann, wenn jemand anderes die Regel geändert hat (`theirs ≠ base`) **und** mein Schreibvorgang sie überschriebe (`mine ≠ theirs`), beide Male über `sameRule`. In der Feldliste steht sie hinter den fünf anderen.
2. **Ohne Regel im Schreibvorgang (`mineRecurrence == null`) gibt es nie einen Konflikt.** Dann stehen die `rrule_*`-Spalten nicht im UPDATE — `updateMaster` schreibt sie nur mit, wenn eine Regel mitgegeben wird —, eine fremde Regeländerung kann nicht überschrieben werden (Ausnahme ohne `theirs`: Decision 7). Dieselbe Begründung, mit der `differingTaskFields` seine `undefined`-Felder überspringt, und genau der Fall, den der TODO-Eintrag zu Unrecht als Schaden zählte. Ein Sonderfall kann auf A's Seite nicht auftreten: Ist die gespeicherte Regel keine der fünf V1-Optionen, bleibt der Editor verborgen (`recurrenceEditable`), und `vars.recurrence` ist `null`. B's Regel kann dagegen beliebig sein (ein anderer Client, ein direkter DB-Schreibvorgang).
3. **Ein Regel-Vergleich für das Feature, in [rule.ts](../features/calendar/rule.ts).** Es gab schon einen: `ruleDiffers` entscheidet in `applyEditScope`, ob ein Speichern die Exceptions der Serie löscht. Ein zweiter, leicht anders gebauter Vergleich für den Dialog hätte dieselbe Frage — „hat sich die Regel geändert?" — an zwei Stellen verschieden beantwortet, einmal beim Löschen, einmal beim Melden. `rule.ts` exportiert `ruleOf` und `sameRule`; `ruleDiffers` bleibt als benannter Aufrufer (`!sameRule(ruleOf(master), ruleOf(next))`), `differingEventFields` ist der zweite Leser — dasselbe Muster und derselbe Anlass wie bei `override.ts` in [ADR-035](#adr-035--der-override-vertrag-kandidaten-aus-event_exceptions-description-im-vertrag-2026-09-15). Praktische Folge: Ändern beide die Regel **gleich**, gibt es weder einen Dialog noch ein Löschen der Exceptions. Die Form ist `OccurrenceRrule` aus `types.ts`, kein neuer Typ: Jede `CalendarOccurrence` trägt sie schon als `occ.rrule`, gebaut in `expand.ts` aus denselben fünf Spalten. Und **eine** Funktion `ruleOf` genügt für die beiden anderen Quellen, weil `RecurrenceChanges` genau die fünf `rrule_*`-Spalten einer `events`-Zeile hat — die Spec-Urfassung sah einen eigenen Typ (`RuleShape`) und getrennte Umwandler für Zeile und Änderungen (`ruleOfRow`, `ruleOfChanges`) vor, die dieselben Felder gehabt hätten (§5.0 Punkt 3).
4. **Das Serienende vergleicht als Zeitpunkt — als Absicherung, nicht als Bugfix.** Gemessen (§5.0 Punkt 1): Kein heutiger Pfad bringt zwei Schreibweisen in denselben Vergleich. Das Formular reicht `until` als Server-String unverändert durch (`buildRecurrenceChanges` nimmt `initial?.rruleUntil`), das Optimistic-Overlay fasst `rrule_until` nicht an, Realtime invalidiert nur. Der Stringvergleich hing aber an dieser ungeprüften Annahme über die Herkunft beider Seiten; PostgREST liefert `…+00:00`, `toISOString()` schreibt `…Z`. Gleiche Zeichenketten gelten vor dem Parsen als gleich (`sameUntil`), die Änderung macht also nur Paare gleich, nie ungleich; `null` wird vorher abgefangen, weil `new Date(null)` die Epoche ist, nicht `NaN`; ein unparsbarer Wert wird `NaN` und damit ungleich. Sie wirkt auch auf `ruleDiffers` und hat dort einen Test an konstruierter Eingabe („dasselbe Serienende in anderer Schreibweise ist keine Regeländerung", rot vor dem Fix), weil kein heutiger Pfad sie erzeugt.
5. **Zwei Dialogzeilen aus vorhandenen Keys, keine neuen** — entschieden am 2026-09-18, abweichend vom ursprünglichen Entwurf („eine Zeile"), weil `cal.create.fieldRecurrenceCount` eine Beschriftung („Endet nach … Terminen") ist, keine Wert-Vorlage mit `{{count}}`, und „Option + Anzahl" ein Serienende per Datum nicht ausdrücken kann. Das setzen zwei alltägliche Aktionen auf einer Serie ohne Anzahl: „ab hier löschen" (`applyDeleteScope`) und Bearbeiten mit „dieser und folgende" (`applyEditScope`, Zweig `forward`) — beide über `setRruleUntil`. Die eine Zeile nach Spec zeigte dann zwei gleiche Werte. Je Bedienelement des Formulars eine Zeile, jeweils mit dem Präfix `conflict.theirs` bzw. `conflict.mine`:
   - **Options-Zeile** — Beschriftung `cal.create.fieldRecurrence`, Wert `cal.recur.<option>` aus `rruleToRecurrence`; „—" bei einer Regel außerhalb der fünf V1-Optionen (z. B. Intervall über 1, eine andere Wochentagsmenge, jährlich).
   - **Serienende-Zeile** — Beschriftung `cal.create.fieldRecurrenceCount`, Wert die Anzahl. „Unbegrenzt" (`cal.create.recurrenceCountUnlimited`) steht **nur für eine Serie ohne Anzahl und ohne Enddatum**: Eine per „ab hier löschen" an einem Datum beendete Serie hat keine Anzahl, ist aber nicht unbegrenzt. „—" steht für ein Enddatum — für das es keinen Key gibt — und für „Keine": Ein Einzeltermin hat kein Serienende, und „Unbegrenzt" wäre dort falsch, nicht nur karg (das Formular blendet das Anzahl-Feld für „Keine" ohnehin aus).

   Eine Zeile erscheint nur, wenn sich ihre beiden **angezeigten** Texte unterscheiden. Zeigt keine einen Unterschied — er liegt dann in einem Teil der Regel, den das Formular nicht darstellt (Intervall, Wochentage, zwei verschiedene Enddaten) —, erscheint die Options-Zeile als Rückfall: `differingEventFields` hat einen Konflikt gemeldet (ohne `theirs` `ruleConflicts` direkt, Decision 7), und ein Dialog, der einen meldet und nichts zeigt, wäre schlechter als zwei gleiche Werte. Bei zwei Zeilen steht die Options-Zeile zuerst. Der **Wochentag-Anker** muss auf beiden Seiten auf dem Wochentag der Regel liegen: für die fremde Fassung eine Occurrence, die die fremde Regel selbst erzeugt hat (`ruleAnchor`, Decision 7), in `theirs.timezone`; für die eigene der Start aus dem Formular-State (`range.startAt`) in `vars.timezone` — genau der Wert, mit dem `buildRecurrenceChanges` die Regel gebaut hat, **nicht** `vars.changes.start_at`. Bei einem ganztägigen Termin ist Letzteres bereits `toAllDayRange(range).startAt`, auf Mitternacht in der Gerätezone geschnappt; in der Zone des Termins kann das ein anderer Wochentag sein, `rruleToRecurrence` fände die eigene Wochentagsregel dann nicht wieder, und die eigene Seite zeigte „—" statt „Wöchentlich". **Präzisiert in derselben Iteration:** Beide Punkte — der Anker und „Unbegrenzt" — waren im ersten Entwurf falsch (er nahm `vars.changes.start_at` und nannte auch eine Regel ohne Frequenz „Unbegrenzt"); die Review dieses Zweigs hat sie gefunden, behoben wurden sie in der ersten Review-Runde dieses Branches. Der fremde Anker war zuerst `theirs.startAt`; warum das nicht reichte, steht in Decision 7.

6. **Die Zeilen baut ein reiner Helfer neben dem Screen** ([recurrenceConflictRows.ts](../app-sections/event/recurrenceConflictRows.ts)), weil `EventEditScreen` unter `bun test` nicht ladbar ist und die Zeilenlogik Zweige hat, die einen Test verdienen — Vorbild `submitLock.ts`. Er importiert `rruleToRecurrence` direkt aus `createMutation.ts` — und seit Decision 7 `ruleConflicts` direkt aus `conflict.ts` —, nicht aus dem Barrel `@/features/calendar`: Der exportiert Hooks, die unter `bun test` nicht laden. In `showConflict` verzweigt `fields.flatMap` für `"recurrence"` selbst — `formatField(field, source)` passt nicht, weil die Regel nicht in `EventChanges` steckt —, und `FIELD_LABEL_KEY` schließt sie per `Exclude<EventConflictField, "recurrence">` aus; der leere Zweig `if (!mineRuleSide) return []` — `mineRuleSide` ist genau dann `null`, wenn `vars.recurrence` fehlt — ist für den Compiler da, nicht für einen Laufzeitfall.

7. **Fehlt `theirs`, baut der Dialog die Regel-Zeilen aus der fremden Zeile** — nachgetragen am 2026-09-30, noch in diesem PR. Anlass war eine Messung während der Umsetzung: Ob der Dialog seine Regel-Zeilen zeigte, hing daran, ob die **fremde** Regel die bearbeitete Occurrence noch erzeugt. Eine wöchentliche Montagsserie ab 04.05.2026, bearbeitet wird der 22.06.:

   | Die andere Seite stellt auf … | 22.06. in der fremden Fassung | Dialog bis dahin |
   | ----------------------------- | ----------------------------- | ---------------- |
   | täglich                       | wird erzeugt                  | mit Regel-Zeilen |
   | monatlich                     | nicht mehr                    | ohne jede Zeile  |
   | „Endet nach 6"                | nicht mehr                    | ohne jede Zeile  |
   | alle zwei Wochen              | nicht mehr                    | ohne jede Zeile  |

   Der Dialog erschien in allen vier Fällen, das Ziel dieses ADR war also erfüllt. In den häufigsten Rhythmus-Änderungen zeigte er aber nichts, und „Deine Fassung speichern" überschrieb eine Regel, die der Nutzer nie gesehen hatte. Die fremde Regel ist über `err.row` bekannt, nur die Occurrence fehlt. **Entschieden (Nutzer, 2026-09-30): Die Regel-Zeilen kommen noch in diesen PR**, ohne neue Copy-Keys.
   - **Ein Urteil, zwei Aufrufer.** Die dreiwertige Bedingung aus Decision 1 steht als eigene Funktion `ruleConflicts` in [conflict.ts](../features/calendar/conflict.ts). `differingEventFields` ruft sie mit `theirs.rrule`, der Helfer `recurrenceRowsWithoutOccurrence` ([recurrenceConflictRows.ts](../app-sections/event/recurrenceConflictRows.ts)) mit der Regel aus `err.row` — derselbe Grund wie für `rule.ts` in Decision 3. Meldet sie eine Kollision, baut `recurrenceConflictRows` die Zeilen, mit denselben Regeln und demselben Rückfall wie in Decision 5.
   - **Zeilen nur, wenn drei Bedingungen zugleich gelten:** Die eigene Seite ändert die Regel ebenfalls (`vars.recurrence` gesetzt), die Basis ist hydriert, und die fremde Regel weicht von Basis und eigener ab. Ändert A an einer weggefallenen Occurrence nur den Titel, bleibt der Dialog ohne Zeilen. Mit „Nur diesen" und „alle Termine" ist das richtig, A's Schreibvorgang fasst die Regel dann nicht an (Decision 2). Mit „dieser und folgende" fasst er sie doch an, außer am ersten Termin der Serie: Der Schnitt schreibt das fremde Serienende neu (`setRruleUntil` bzw. `setRruleCount`), ohne dass der Dialog etwas zeigt — eigener Eintrag in [docs/TODO.md](./TODO.md) („Fehlt die bearbeitete Occurrence in der fremden Fassung …").
   - **Der Wochentag-Anker der fremden Regel ist in beiden Zweigen derselbe:** `ruleAnchor` ([recurrenceConflictRows.ts](../app-sections/event/recurrenceConflictRows.ts)) nimmt die erste reguläre Occurrence, die die fremde Zeile im Suchfenster erzeugt, sonst `row.start_at`. Nur eine Occurrence, die die fremde Regel selbst erzeugt hat, liegt sicher auf ihrem Wochentag — bei „wöchentlich an einem Tag" braucht `rruleToRecurrence` genau den, sonst zeigt die fremde Seite „—". `row.start_at` taugt dafür nicht: Der Serienanker bleibt bei einer Regeländerung stehen ([ADR-032](#adr-032--alle-termine-verankert-die-serie-nicht-neu-2026-09-09)), „wöchentlich am Mittwoch" kann also auf einer Serie liegen, die an einem Montag begann. Keine Occurrence mit Exception (`isException`) zählt, auch keine, deren Override nur den Titel ändert — das Flag sagt nicht, ob der Start verschoben ist. Nur ohne reguläre Occurrence im Fenster bleibt `row.start_at`. `showConflict` expandiert ohnehin, um `theirs` zu finden; das Ergebnis wird einmal berechnet und für `theirs` und den Anker gelesen. **Präzisiert in derselben Iteration:** Der Zweig mit `theirs` übergab zuerst `theirs.startAt`, den per Override aufgelösten Start; die Review von Decision 7 hat das gefunden. Verschiebt die andere Seite die bearbeitete Occurrence per „Nur diesen" auf einen anderen Wochentag und kürzt die Serie hinter ihr, während das Formular offen ist, bleibt die Exception stehen, und die fremde Options-Zeile zeigte bei „wöchentlich an einem Tag" „—" statt „Wöchentlich". Seither verankern beide Zweige über `ruleAnchor`.
   - **Die Liste ohne `theirs` ist unvollständig.** In diesem Zweig baut der Dialog nur Regel-Zeilen. Hat die andere Seite zugleich ein Feld wie Titel oder Ort geändert (Scope „alle"), fehlt dafür eine Zeile — `differingEventFields` braucht eine fremde Occurrence —, und „Deine Fassung speichern" überschreibt es still. Nicht schlechter als vorher, da gab es gar keine Zeile.

### Consequences

- **Eine reine Rhythmus-Änderung durch zwei Clients erzeugt einen Dialog statt eines stillen Überschreibens.** Die Exceptions der Serie überleben, solange niemand „Deine Fassung speichern" wählt: Der Pre-Flight in `updateEvent` wirft `EventConflictError`, bevor `applyEditScope` läuft, und „Andere Fassung behalten" schreibt nichts. Der in ADR-031 (Consequences, „Der Drei-Wege-Umbau hat ein zufälliges Sicherheitsnetz beseitigt") benannte Verlust ist damit geschlossen. Unverändert offen bleibt das Fenster zwischen `deleteAllExceptions` und `updateMaster` — ein voller Roundtrip zum Server, nicht Millisekunden: Schreibt dort jemand dazwischen, sind die Exceptions gelöscht und die Regel unverändert. Der TODO-Eintrag dazu gehört zu Block 7 der Roadmap.
- **Vier Tests waren vor ihrem Fix rot.** In `recurrence.test.ts` „dasselbe Serienende in anderer Schreibweise ist keine Regeländerung" (Decision 4); in `conflict.test.ts` „beide ändern die Regel verschieden → Konflikt", „ich ändere Titel und Regel, die andere Seite nur die Regel → nur die Regel" und „die Regel steht in der Liste hinter den fünf Feldern". Drei weitere Fälle in `conflict.test.ts` waren schon vorher grün und sind Grenzwächter: „ich fasse die Regel nicht an" (Decision 2), „beide ändern die Regel gleich" (Decision 3) und „nur ich ändere die Regel" — sie sichern, dass der Fix keinen Dialog erzeugt, wo keine Kollision besteht. Für den Helfer gab es vor dem Anlegen nichts zu vergleichen, das Modul fehlte; der Fall „A hat auf ‚Keine' gestellt" ist ein Regressionstest zur Review und wurde per Gegenprobe rot gefahren (Prüfung auf `freq` entfernt → genau dieser Test fällt). Mit Decision 7 kamen sechzehn Tests dazu: vier für `ruleConflicts` — die Extraktion selbst sichern die sechs Regel-Tests für `differingEventFields`, die unverändert grün blieben —, neun für `recurrenceRowsWithoutOccurrence` und drei für `ruleAnchor`. Zwei der neun („der Wochentag hängt an einer erzeugten Occurrence, nicht am Serienanker", „Occurrences mit Exception (`isException`) zählen nicht als Anker") wurden gegen einen naiven Anker (`row.start_at`) rot gefahren; genau diese beiden fielen. Die drei `ruleAnchor`-Tests sind per Gegenprobe belegt: `isException` ignoriert → „Occurrences mit Exception werden übersprungen" und „ohne reguläre Occurrence gilt der Serienanker" fallen; immer `row.start_at` → „die erste reguläre Occurrence" und „Occurrences mit Exception werden übersprungen" fallen. Zwei weitere in `rule.test.ts` kamen mit dem Gesamt-Review dieses Zweigs und sichern die beiden Zweige von `sameUntil`, die Decision 4 zusagt: Ein unparsbares Serienende gegen ein gültiges ist verschieden, zwei gleiche unparsbare Zeichenketten sind gleich (der Kurzschluss vor dem Parsen). Ein reiner Stringvergleich (`a === b`) lässt beide grün — dort fällt nur „das Serienende vergleicht als Zeitpunkt" —; belegt sind sie deshalb per gezielter Gegenprobe: ohne Kurzschluss fällt der zweite, gilt ein unparsbarer Wert als gleich, der erste. Insgesamt 815 → **856 pass** (`rule.test.ts` 9, `recurrence.test.ts` 2, `conflict.test.ts` 10, `recurrenceConflictRows.test.ts` 20; vor Decision 7 waren es 838, danach 854).
- Sämtliche Suiten laufen unter drei Runner-Zonen mit identischem Ergebnis: `Europe/Berlin`, `UTC` und `America/New_York` liefern je **856 pass, 1 todo, 0 fail, 1678 expect() calls über 857 Tests in 72 Dateien**.
- **Der Dialog benennt bewusst nicht, was an „Deine Fassung speichern" hängt** — jede dieser Folgen bräuchte einen Copy-Key, und [docs/COPY.md](./COPY.md) gehört dem Designer. Als 🎨-Eintrag in [docs/TODO.md](./TODO.md) festgehalten („Der Konflikt-Dialog verschweigt, was an einer Regeländerung hängt"):
  - „Deine Fassung speichern" löscht per `deleteAllExceptions` alle „Nur diesen"-Änderungen und Absagen der Serie, sobald A's Regel von der frisch gelesenen abweicht.
  - Es macht eine fremde Kürzung rückgängig: Hat B die Serie per „ab hier löschen" an einem Datum beendet, trägt A's Schreibvorgang das Serienende aus dem Stand, den das Formular geladen hat (`initial?.rruleUntil`) — keins. Die Serienende-Zeile zeigt dafür nur „—" gegen „Unbegrenzt"; einen Wert „endet am …" gibt es nicht. Das gilt auch, wenn A's bearbeitete Occurrence hinter B's Schnitt liegt: Die Zeilen kommen dann aus der fremden Zeile (Decision 7).
  - Nach „dieser und folgende" stehen Termine doppelt. Auch diese Bearbeitung kürzt die Serie (`setRruleUntil` bzw. `setRruleCount`) und legt ab der bearbeiteten Occurrence eine abgespaltene zweite Serie an (`insertSplitEvent`). Hebt „Deine Fassung speichern" die Kürzung auf, läuft der Master über den Schnitt hinaus weiter, neben der abgespaltenen Serie; an jedem Tag, den beide Regeln treffen, steht der Termin doppelt. Vorbestehend: Vor diesem ADR speicherte `showConflict` den Fall still durch, sofern A's Occurrence vor dem Schnitt lag.
- **`theirs === null` hat andere Gründe, als [ADR-037](#adr-037--der-compare-and-swap-fall-trägt-seine-zeile-updatemaster-liest-nach-eventconflicterrorrow-wird-nicht-nullable-2026-09-18) nennt — und keiner ist neu.** ADR-037 führt das `null` auf eine Occurrence außerhalb des Suchfensters zurück (Status, Decision 6, Consequences). Das ist praktisch unerreichbar: `eventLookupWindow` deckt immer den Tag des Schlüssels in `row.timezone` ab, dazu das Override-Intervall der angeforderten Occurrence; nur ein kaputter Schlüssel fiele auf das Standardfenster zurück. Die wirklichen Gründe sind zwei:
  - **Die fremde Regel erzeugt die Occurrence nicht mehr** — ein Schnitt per „ab hier löschen", eine kleinere Anzahl, ein anderer Rhythmus (die Tabelle in Decision 7); als Randfall auch ein verschobener Serienanker ohne geänderte Regel-Spalte, weil „dieser und folgende" am ersten Termin die Änderungen wörtlich schreibt (`updateMaster` ohne `anchoredChanges`). Nachgemessen an einer wöchentlichen Montagsserie ab 2026-05-04, gekürzt bis 2026-06-14, angefordert 2026-06-22: ohne Kürzung findet `showConflict`s Suche den Schlüssel, mit Kürzung ist `theirs` `null` — bei unverändertem Suchfenster, das bis 2027-05-05 reicht. Seit Decision 7 zeigt der Dialog dann die Regel-Zeilen — nur bei einer Regel-Kollision, die eigene Seite muss die Regel also ebenfalls ändern. Ändert sie die Regel nicht, bleibt er ohne Zeilen, und „Deine Fassung speichern" tut je nach Scope Unerwartetes: Mit „dieser und folgende" schiebt es etwa ein per Datum gesetztes fremdes Serienende nach hinten, mit „Nur diesen" landet die Änderung in einer verwaisten Exception. Eigener Eintrag in [docs/TODO.md](./TODO.md), ohne 🎨 — es fehlt eine Verhaltensentscheidung, kein Copy-Key.
  - **Die andere Seite hat genau diese Occurrence abgesagt** („Nur diesen" löschen, `cancelOccurrence`): `expandEvents` überspringt `cancelled`, die Regel erzeugt sie aber weiter. Die Regel-Zeilen bleiben dann richtigerweise leer, und der Dialog erscheint ohne Zeilen. „Deine Fassung speichern" hebt die Absage auf, ohne dass der Dialog sie gezeigt hätte: mit „Nur diesen", weil `modifyOccurrence` per Upsert `modified` auf dieselbe Zeile schreibt, und mit „dieser und folgende", weil an ihr eine abgespaltene Serie ohne Exceptions beginnt — außer am Serienanfang: Dort teilt der Zweig nicht, sondern schreibt den Master (`updateMaster`), und die Absage bleibt. Als eigener 🎨-Eintrag in [docs/TODO.md](./TODO.md) festgehalten („Eine fremde Absage der bearbeiteten Occurrence erscheint als Dialog ohne Zeilen …"); eine Zeile „abgesagt" bräuchte einen Copy-Key.

  Beide bestehen seit ADR-031 — jeder dieser fremden Schreibvorgänge ändert Master oder Exception, und der Pre-Flight schlägt an —, erkannt sind sie erst mit diesem ADR. ADR-037 bleibt unverändert; dieser ADR hält die richtige Erklärung fest.

- **Zwei Regeln, die dieselben Termine verschieden beschreiben, gelten weiterhin als verschieden** — wöchentlich ohne Wochentag gegen wöchentlich am Wochentag des Serienstarts: `sameRule` vergleicht Spalten, nicht Termine, wie schon das alte `ruleDiffers`. Meldet `differingEventFields` so einen Fall, zeigt der Dialog zwei gleiche Werte (der Rückfall aus Decision 5). Ein Konflikt, der harmloser aussieht, als er formal ist, ist die sichere Richtung.
- **Der Anker aus Decision 5 hat keinen Regressionstest.** Dass der Screen `range.startAt` an den Helfer übergibt statt `vars.changes.start_at`, steht in `EventEditScreen`, und der ist unter `bun test` nicht ladbar; der Helfer bekommt den Wert als Parameter und kann den Fehler nicht selbst begehen. Belegt ist es durch Codelektüre und den Kommentar an der Aufrufstelle — derselbe fehlende Render-Pfad wie bei ADR-031 und ADR-036 (Roadmap Block 5). Der fremde Anker (`ruleAnchor`, Decision 7) hat dagegen eigene Tests; ungetestet bleibt die Verdrahtung im Screen, etwa dass `showConflict` ihn im Zweig mit `theirs` benutzt — derselbe fehlende Render-Pfad.
- Ein Eintrag aus [docs/TODO.md](./TODO.md) ist erledigt und entfernt: **„Eine reine Änderung der Wiederholungsregel wird beim Konflikt-Vergleich still überschrieben"** (Calendar-Sektion). Roadmap 2.2 ist damit vollständig und Block 2 codeseitig bis auf 2.3 (den Toggle-Fehler, wartet auf einen Copy-Key) abgearbeitet. Die Definition of done von Block 2 verlangt, dass eine reine Rhythmus-Änderung durch zwei Clients einen Konflikt erzeugt statt eines stillen Overwrites; belegt ist das durch Tests der Vergleichs- und der Zeilenlogik, die Sichtprüfung des Dialogs im Zwei-Client-Lauf steht noch aus.

## ADR-039 — Web-Parität der Dialoge: `Alert.alert` nur über die Helfer, Scope-Auswahl als Sheet auf Web und Android (2026-10-01)

### Status

Accepted. Löst nichts ab. Setzt den ersten PR aus Roadmap Block 3 um und nebenbei Roadmap 2.3. Spec: [2026-10-01-web-parity-dead-paths-design.md](./superpowers/specs/2026-10-01-web-parity-dead-paths-design.md) — mit einer Abweichung, Decision 6.

### Context

react-native-web implementiert `Alert` als No-op (`static alert() {}`). Jeder Ablauf, der auf eine Antwort aus `Alert.alert` wartete, endete auf Web stumm: Termin und Serie löschen, Serie speichern (das Promise aus `pickScope` löste nie auf, `submitLock` blieb gesperrt), Abmelden, Kind löschen; vier Meldungen blieben unsichtbar. Auf Android schneidet RN `Alert` zudem auf drei Buttons ab (`buttons.slice(0, 3)`), `pickScope` verlor dort „Abbrechen". Die Geburtstagsfelder banden `@react-native-community/datetimepicker` direkt ein, das auf Web `null` rendert.

### Decisions

1. **`Alert.alert` steht nur noch in `app-sections/shared/confirmDialog.ts`.** Alle anderen Stellen rufen `confirmDestructive` oder `showAlert`; eine ESLint-Regel (`no-restricted-properties`) hält das. `body` ist bei beiden Helfern optional — ohne Body zeigt Web den Titel allein, also genau das, was nativ `Alert.alert(message)` heute schon zeigt.
2. **Der Toggle-Fehler (Roadmap 2.3) braucht keinen Copy-Key.** `showAlert({ title: message })` ist Parität mit dem nativen Verhalten, kein neues Design.
3. **Die Scope-Auswahl ist auf Web und Android ein Sheet in der App; iOS behält `ActionSheetIOS`.** `pickScope` behält seine Promise-API, beide Aufrufer bleiben unverändert. Darunter liegen ein Store ohne `react-native`-Import (`scopeSheetStore`) und ein Wirt im Root-Layout (`ScopeSheetHost`) — dasselbe Muster wie Toast und Konflikt-Dialog. Eine zweite Anfrage löst die offene mit `null` auf, statt zu warten.
4. **Ein Routenwechsel bei offenem Sheet gilt als Abbruch.** Browser-Zurück, ein AuthGate-Redirect oder ein Deep Link können den aufrufenden Screen abbauen, während das Sheet im Root-Layout stehen bleibt; ohne Abbruch liefe die alte Fortsetzung (`router.back()`, Speichern, Löschen) auf dem neuen Screen.
5. **„Fertig" im `DateTimePickerSheet` übernimmt den angezeigten Wert** (iOS und Web); Scrim, Escape und Android-Zurück schließen, ohne ihn zu übernehmen. Zurückgenommen wird dabei nichts: Web-Input, iOS-Kalender und -Spinner melden jede Änderung sofort über `onPick` — das war vorher schon so. Androids System-Dialog übernimmt mit „OK" schon immer den angezeigten Wert; ohne das blieb ein unberührtes Geburtstagsfeld leer und Speichern ohne Erklärung gesperrt. Folge im Aufgaben-Formular: „Fertig" auf einem leeren Uhrzeitfeld setzt jetzt die angezeigte Uhrzeit, wie auf Android; „Zeit entfernen" nimmt sie zurück.
6. **Ein Tag nach `maximumDate` wird auf Web geklemmt, nicht verworfen** — Abweichung von Spec §3.6. Chrome meldet das Jahr eines `<input type="date">` pro Tastendruck (`0002` → `0020` → `0203` → `2031`); verworfen wurde nur der letzte, und im Feld blieb das Jahr `0203` stehen (im Browser nachgemessen). Geklemmt landet ein getipptes Zukunftsjahr sichtbar auf heute. `maximumDate` gilt nur im Datums-Modus, wie das `max`-Attribut.

### Consequences

- Auf Web lassen sich Termine und Serien löschen und Serien speichern, Abmelden und Kind-Löschen fragen nach, alle Meldungen erscheinen (`window.confirm`/`window.alert`). Geprüft per Playwright gegen den Web-Build; Screens und Sheets haben keinen automatisierten Test, weil der RN-Render-Pfad fehlt (Roadmap Block 5). Store, `pickScope`, die Helfer und `parseWebPickerValue` haben eigene Suiten.
- Auf Android sind Abmelden, Termin- und Kind-Löschen jetzt `cancelable` (Tipp neben den Dialog bricht ab) — die Vorgabe von `confirmDestructive`, wie schon in `TaskEditScreen`.
- Die Geburtstagsfelder sind auf iOS dasselbe Bottom-Sheet wie im Termin-Formular statt des kompakten Inline-Pickers.
- Die Regel erkennt `Alert.alert` am Namen; `import { Alert as X }` umgeht sie. Sie ist eine Leitplanke gegen Versehen, keine Durchsetzung.

## ADR-040 — Web-Eigenheiten: `AuthGate` behält den Root-Navigator mit Sitzung, das Web-Datumsfeld hält den Zwischenstand (2026-10-01)

### Status

Accepted. Löst nichts ab; präzisiert die Begründung in [ADR-030](#adr-030--live-sync-für-den-kalender-broadcast-from-database-ein-familien-topic-ein-mountpunkt-2026-09-02) Decision 5 (siehe Consequences). Setzt den zweiten PR aus Roadmap Block 3 um. Spec: [2026-10-01-web-parity-quirks-design.md](./superpowers/specs/2026-10-01-web-parity-quirks-design.md) — mit einer Abweichung, Decision 2.

### Context

Die Roadmap verlangte für drei Web-Eigenheiten zuerst eine Diagnose. Gemessen im Web-Build mit Playwright: (1) Der „Agenda-Klick auf eine unsichtbare Kalendertag-Fläche" war ein Testartefakt — inaktive Tabs bleiben verdeckt und `aria-hidden` im DOM, Dashboard und Agenda vergeben dasselbe `aria-label`, und der Testlauf griff die verdeckte Zeile; ein echter Klick auf die Agenda navigiert. (2) Die Render-Schleife beim Login-Übergang entsteht, weil `AuthGate` im Root-Layout bei Splash und Redirect **statt** des `<Stack>` rendert: Ein `<Redirect>`, der einen schon gemounteten Root-Navigator ersetzt, lässt expo-routers `useSyncState.flushUpdates` in „Maximum update depth exceeded" laufen. Expo-Router verlangt einen gemounteten Root-Navigator; nur verschachtelte Layouts dürfen ihn aufschieben. (3) Das kontrollierte Web-Datumsfeld springt zurück, sobald der Browser einen leeren Wert meldet — bei einem gelöschten Segment und bei ungültigen Kombinationen wie 29.02. im Nicht-Schaltjahr, was das Datum in Feldreihenfolge unerreichbar machte.

### Decisions

1. **Agenda: keine Code-Änderung.** Dass verdeckte Tabs auf Web den Tastaturfokus annehmen (`aria-hidden`, aber nicht `inert`), ist ein eigener Befund und steht in Roadmap Block 4.
2. **`AuthGate` hängt den Root-Navigator nicht mehr aus, solange eine Sitzung besteht.** Ist er einmal gemountet, steht ein anstehender Redirect neben ihm, und Warten zeigt den Splash als Deckfläche darüber. Beim Kaltstart und immer, wenn keine Sitzung besteht, ersetzt der Gate seine Kinder wie bisher. **Abweichung von der Spec**, die den Navigator nach dem ersten Mount ausnahmslos stehen ließ: Die Schluss-Review fand, dass beim Abmelden dann `(tabs)` unter `/login` gemountet blieb (`router.replace` tauscht nur die fokussierte Route), nach `qc.clear()` ohne Sitzung nachlud und leere Ergebnisse cachte — nach einem schnellen Wieder-Login zeigte die Familie keine Aufgaben, und der Stack wuchs mit jedem Zyklus. Das Ersetzen beim Abmelden setzt den Stack zurück; die Schleife trat nur beim Umleiten _in_ die App auf.
3. **Die Regel ist eine reine Funktion**, `gateLayout` in `features/auth/gateLayout.ts` neben `decideRoute`, damit sie unter `bun test` steht; `AuthGate` rendert nur noch ihr Ergebnis. Den Merker „schon gemountet" setzt der Gate beim Rendern, nicht im Effekt — die Lint-Regel `react-hooks/set-state-in-effect` lehnt den Effekt ab, und React verwirft Render-Updates eines abgebrochenen Renders.
4. **Das Web-Datumsfeld zeigt einen unparsbaren Rohwert als lokalen Entwurf**, statt auf den letzten gültigen Wert zurückzuspringen. Gültige Werte gehen weiter sofort über `onPick` hinaus, der Vertrag aus [ADR-039](#adr-039--web-parität-der-dialoge-alertalert-nur-über-die-helfer-scope-auswahl-als-sheet-auf-web-und-android-2026-10-01) bleibt auf allen Plattformen gleich; „Fertig" bei unvollständigem Entwurf übernimmt den letzten gültigen Wert. Der Entwurf lebt nur, solange das Sheet offen ist. Verworfen: das Feld unkontrolliert führen und erst bei „Fertig" übernehmen — dann verwürfe der Scrim auf Web die Eingabe, auf iOS nicht.

Verworfen für Decision 2: `Stack.Protected` (die Regel, dass der Onboarding-Flow nicht verlassen wird, wenn mitten darin der Parent entsteht — [ADR-005](#adr-005--supabase-auth--onboarding-approach-c-2026-06-01) Decision 5 —, und das Warten auf den Parent ließen sich nicht ohne zusätzlichen Zustand als Guards ausdrücken) und Redirects in den Gruppen-Layouts nach Expo-Doku (die geschützten Root-Routen wie `event/*`, `task/*`, `settings` hätten dann keinen Gate oder müssten in eine neue Gruppe umziehen).

### Consequences

- Die Konsole ist beim Login-Übergang auf Web sauber. Geprüft per Playwright: Login, Kaltstart mit und ohne Sitzung, echtes Abmelden aus dem Settings-Sheet mit schnellem Wieder-Login, das Datumsfeld in deutscher Segmentreihenfolge. **Nicht geprüft: iOS und Android** — `AuthGate` gilt dort genauso.
- Beim Login-Übergang bleibt der Login-Screen unter der Deckfläche gemountet. Sie fängt Taps ab, nicht Tastatur und Screenreader — vermerkt beim Fokus-Befund in Block 4.
- ADR-030 Decision 5 begründet den Platz von `useFamilyRealtime()` vor dem Gate damit, dass dieser bei Redirects `<Redirect>` statt seiner Kinder rendere. Das gilt jetzt nur noch beim Kaltstart und ohne Sitzung; der Platz bleibt richtig.
- Die Familien-Queries (`useFamilyEvents`, `useFamilyTasks`, `useMealPlans`) haben weiter keinen Sitzungs-Guard. Harmlos, solange der Gate die geschützten Screens ohne Sitzung abhängt — als Lücke in [TODO.md](./TODO.md) vermerkt.

## ADR-041 — Touch-Targets über die Box statt über `hitSlop`; verdeckte Szenen und der Screen unter der Gate-Deckfläche verlassen auf Web die Tab-Reihenfolge (2026-10-05)

### Status

Accepted. Löst nichts ab; präzisiert eine Consequence von [ADR-040](#adr-040--web-eigenheiten-authgate-behält-den-root-navigator-mit-sitzung-das-web-datumsfeld-hält-den-zwischenstand-2026-10-01) (Decision 5). Setzt Roadmap Block 4 um. Spec: [2026-10-05-touch-targets-a11y-design.md](./superpowers/specs/2026-10-05-touch-targets-a11y-design.md) — mit einer Abweichung, Decision 1.

### Context

CLAUDE.md verlangt Touch-Targets von mindestens 44×44. Drei Pillen-Reihen und die Farbfelder im Kinderprofil sind sichtbar kleiner und verließen sich dafür auf `hitSlop`. Das trägt auf keiner Plattform zuverlässig: React Native beschneidet `hitSlop` an den Grenzen des Elternteils, und react-native-web kennt die Eigenschaft gar nicht — im Web-Build gemessen blieben alle diese Flächen bei ihrer sichtbaren Größe. Der zweite Befund stammt aus [ADR-040](#adr-040--web-eigenheiten-authgate-behält-den-root-navigator-mit-sitzung-das-web-datumsfeld-hält-den-zwischenstand-2026-10-01) Decision 1: Inaktive Tab-Szenen bleiben auf Web im DOM. Der Tab-Navigator blendet sie eigentlich über `react-native-screens` aus, das sich auf Web aber als abgeschaltet meldet; übrig bleibt `aria-hidden`, das Screenreader fernhält, die Tab-Taste nicht. Dazu kamen zwei kleine Lücken: ein Kind-Filter, der nach dem Löschen des Kindes auf nichts mehr zeigt, und das Kürzel der Eltern, das nur an zwei Stellen erschien.

### Decisions

1. **Die Tippfläche ist eine Box, kein `hitSlop` — und ihr Maß ist eine Zahl.** Das `Pressable` ist 44 hoch, die sichtbare Pille eine innere `View` mit der bisherigen Optik; die Reihen haben keinen senkrechten Abstand mehr, umbrochene Zeilen liegen im 44er-Raster. Gilt für `TypePicker`, `MemberPicker` und `FilterChipRow`; die Farbfelder in Kinder- und Elternprofil sitzen in 44×44-Boxen. **Abweichung von der Spec**, die dafür `h-11` vorsah und die Tippflächen nativ für „reines Layout" hielt: Die Schluss-Review fand, dass NativeWind `rem` auf iOS und Android mit 14 rechnet statt mit 16 — `h-11` sind dort 38,5 pt. Das Maß kommt deshalb aus dem Token `touchTarget.min` im `style`. Verworfen: `py-1` am Container, wie es `FilterChipRow` bisher löste — das rettet `hitSlop` nur nativ. Ebenfalls nicht hier: `inlineRem: 16` in `metro.config.js`. Es behöbe die Wurzel, skaliert aber jedes rem-Maß der App und braucht einen nativen Sichtlauf (siehe Consequences). Ein geteilter Pillen-Baustein für die drei Reihen ist bewusst nicht Teil dieser Änderung.
2. **Der Kind-Filter wird beim Lesen gegen die Kinderliste abgeglichen.** `resolveChildFilter` liest eine unbekannte Kind-ID als „Alle"; solange die Liste lädt, bleibt die Auswahl unangetastet. `useTaskFilter` liefert die abgeglichene Auswahl und lebt deshalb in `features/tasks/queries.ts` statt im Store-Modul. Verworfen: die Auswahl per Effekt in den Store zurückschreiben — das zeigt ein Zwischenbild mit leerer Liste und legt Server-Wissen in den Store.
3. **Das Kürzel der Eltern erscheint an den 32-px-Avataren** (Dashboard-Reihe, Profil-Karte der Einstellungen, `MemberPicker`). Die 24-px-Avatare in Tagesagenda und Termin-Detail leiten weiter aus dem Namen ab: Das Kürzel darf drei Zeichen lang sein, und die passen dort nicht hinein.
4. **Verdeckte Tab-Szenen sind auf Web `visibility: hidden`**, gesetzt über die Tab-Option `sceneStyle` nach der Regel in `tabSceneStyle`. Das nimmt sie aus Tab-Reihenfolge und Screenreader-Baum und behält Layout und Scrollposition; Welche Szene fokussiert ist, liest der Aufrufer aus dem Zustand des Tab-Navigators, nicht über `navigation.isFocused()`: Das meldet auch dann `false`, wenn ein Root-Screen über den Tabs liegt, und die Optionen werden nur neu berechnet, wenn der Tab-Navigator selbst rendert — rendert er in dieser Zeit, wären alle Szenen versteckt und blieben es nach dem Schließen des Root-Screens. Verworfen: `enableScreens(true)` auf Web (gilt für jeden Navigator der App und setzt inaktive Szenen auf `display: none`).
5. **Unter der Deckfläche von `AuthGate` ist der Screen auf Web `inert`.** Im `app`-Zweig stehen die Kinder dort in einem dauerhaften Container (`GateFrame`), der das Attribut trägt, solange die Deckfläche liegt. react-native-web reicht `inert` erst ab 0.21.2 ans DOM durch; `package.json` nennt diese Untergrenze. Dauerhaft, weil ein nur während der Deckfläche eingefügter Container den Root-Navigator neu mounten würde — genau das, was ADR-040 Decision 2 verhindert. Nativ rendert der Gate unverändert ein Fragment; `gateLayout` bleibt, wie es ist. Nebenwirkung auf Web: Der Container bildet einen eigenen Stapelkontext, Toasts lägen während der Deckfläche unter ihr — in diesem Übergang löst heute kein Ablauf einen aus.

### Consequences

- Geprüft per Playwright im Web-Build: die Maße aller geänderten Tippflächen bis hinunter zu 320 px Breite, die Tab-Taste über alle fünf Tabs, die Scrollposition über einen Tab-Wechsel, die Läufe aus ADR-040 (Login-Übergang, Kaltstart mit und ohne Sitzung, Abmelden mit schnellem Wieder-Login) und die fünf betroffenen Screens in beiden Themes. **Nicht geprüft: iOS und Android.** Decision 4 und 5 ändern den nativen Baum nicht. Die Tippflächen messen dort durch die Zahl ebenfalls 44; weil alle rem-Maße drumherum nativ kleiner ausfallen, rücken umbrochene Pillenzeilen und die Farbfelder dort etwas weiter auseinander als zuvor. Im Web ändert sich an den Abständen nichts.
- **NativeWind rechnet `rem` nativ mit 14.** `metro.config.js` setzt kein `inlineRem`; jedes rem-Maß der App ist auf iOS und Android damit ein Achtel kleiner als im Web und im Design. Messungen im Web-Build sagen deshalb nichts über native Größen, sobald eine rem-Klasse im Spiel ist. Betroffen sind auch `Button` und weitere Tippflächen außerhalb dieses Branches; die Entscheidung über `inlineRem` steht als eigener Punkt in [TODO.md](./TODO.md) und in der Roadmap.
- ADR-040 hielt fest, die Deckfläche fange Taps ab, nicht Tastatur und Screenreader. Auf Web gilt das nicht mehr; für native Screenreader bleibt es so und steht in [TODO.md](./TODO.md).
- `features/tasks/queries.ts` importiert jetzt aus `@/features/auth`. Eine Testsuite, die das Modul zur Laufzeit lädt, muss den Barrel mocken; `mutations.test.ts` tut das.
- Neue Konvention in CLAUDE.md: Tippflächen über die Box, das Maß als Zahl. Die übrigen Stellen, die noch an `hitSlop` hängen, sind als Lücke in [TODO.md](./TODO.md) vermerkt — ebenso, dass `accessibilityState` auf Web nicht im DOM ankommt und der Auswahlzustand der Pillen dort für Screenreader unsichtbar ist.

## ADR-042 — Komponenten-Tests unter `jest` mit `jest-expo`, alles Übrige unter `bun`; getrennt über `*.jest.tsx` (2026-10-21)

### Status

Accepted. Setzt Roadmap Block 5 um. Spec: [2026-10-20-rn-component-test-path-design.md](./superpowers/specs/2026-10-20-rn-component-test-path-design.md), mit einer Abweichung (Decision 4).

### Context

Im Repo ließ sich keine React-Native-Komponente im Test rendern. `bun test` liest die Flow-Syntax in `react-native/index.js` nicht, und `features/calendar/hooks.ts` scheitert unter Bun am nativewind-Runtime. Am teuersten war das bei der Hydrations-Invariante ([ADR-031](#adr-031--conflict-detection-updated_at-beleben-dreiwertig-vergleichen-ein-dialog-im-root-layout-2026-09-04) Decision 6): Läsen `EventEditScreen` oder `TaskEditScreen` die Version aus der lebenden Query statt aus der Hydration, träfe das CAS nach einem fremden Refetch anstandslos und überschriebe die fremde Änderung lautlos. Geschützt hat das bisher nur ein Kommentar. Ein Wegwerf-Versuch zeigte, dass `jest` mit `jest-expo` echte Komponenten samt nativewind-Klassen rendert.

### Decisions

1. **Zwei Runner, getrennt über den Dateinamen.** Komponenten- und Hook-Tests heißen `*.jest.tsx` bzw. `*.jest.ts` und liegen neben dem Code, den sie prüfen. Sie laufen unter `jest` mit `jest-expo` (`bun run test:rn`, eigener Schritt in `ci.yml`). Alle übrigen Tests bleiben unter `bun test`. Dessen Erkennung verlangt `.test.` oder `.spec.` im Namen und sieht die `.jest.`-Dateien deshalb nie. Verworfen: Bun mit nachgebautem Preset, denn Flow-Entfernung und die Mocks der nativen Module müssten in Bun neu entstehen. Ebenfalls verworfen: ein DOM-Pfad über react-native-web. Er rendert weder iOS noch Android und löst `.web.tsx` anders auf als die Apps.
2. **Das Setup unter `testing/` macht Lärm zum Fehler.** Ein Konsolen-Wächter lässt jeden Test scheitern, der `console.error` oder `console.warn` auslöst, auch während des Unmounts. Eine `act()`-Warnung ist damit ein Testfehler. Supabase ist durch einen Stub ersetzt, der bei jeder Benutzung wirft. Der Test-`QueryClient` meldet Fehler aus `queryFn` und `mutationFn` auf der Konsole, damit eine vergessene Vorbefüllung nicht still in einen Fehlerzustand läuft. Erwartet ein Test bewusst eine Fehlerausgabe, schaltet er sie selbst stumm.
3. **Die Invariante wird am Schreibpfad abgelesen.** Die Tests ersetzen nur die Mutations-Hooks (`jest.mock` mit `requireActual`). Sie legen Fassung A in den Cache, rendern den Screen und legen danach eine neuere Fassung B darüber. Erst dann lösen sie Speichern oder Löschen aus und erwarten die Version von A. Vor der Aktion prüft jeder Test, dass die Query mit B einen Observer hat. Sonst wäre er grün, ohne einen Refetch nachgestellt zu haben. Das Rot vor dem Grün liefert eine Probe: Jeder Screen wurde kurz so verdorben, dass er die Version aus der lebenden Query liest, und die Refetch-Tests wurden rot.
4. **Die Aufgabenliste wird über ihr Key-Präfix vorbefüllt**, nämlich `setQueryDefaults` mit `initialData`, und der Refetch über `setQueriesData`. **Abweichung von der Spec**, die `setQueryData` auf dem exakten Key vorsah. Der Key trägt ein Datum aus `useToday()`. Ihn im Test nachzurechnen hieße, `DONE_WINDOW_DAYS` zu duplizieren, und um Mitternacht entstünde ein Rennen.
5. **Löschen läuft ohne Warten** über `flush()` des Pending-Delete-Stores. Das ist der Produktionspfad, den auch das Abmelden nimmt, Fake-Timer sind nicht nötig. Die Bestätigung kommt über einen `Alert`-Spy, weil `jest-expo` als iOS rendert.

### Consequences

- Kein Produktionscode wurde für die Tests umgebaut.
- `features/calendar/hooks.ts` ist unter `jest` ladbar, unter `bun test` weiterhin nicht. Tests für `useFamilyRealtime`, `useEvent` und weitere Screens sind damit möglich. Sie fehlen noch und stehen in [TODO.md](./TODO.md).
- Zwei Runner heißen zwei Befehle und zwei CI-Schritte. `jest-expo` hängt am SDK und folgt `expo install --check`. Die Bun-Suiten bleiben von dessen Versionsdrift unberührt.
- `ci.yml` installiert nur Bun. `jest` läuft dort deshalb mit der Node-Version des Runners, und `@testing-library/react-native` 14 verlangt mindestens Node 22.13.

## ADR-043 — Essen einplanen: Schutz über die gesehene `recipe_id`, Cache-Patch statt Overlay, ein gemeinsamer Einplan-Ablauf (2026-10-21)

### Status

Accepted. Setzt Roadmap Block 6 um. Spec: [2026-10-21-meal-plan-mutations-design.md](./superpowers/specs/2026-10-21-meal-plan-mutations-design.md), mit zwei Abweichungen (Decision 5 und 6).

### Context

Der Essensplan war rein lesend. Gebraucht werden zwei Wege: die Wochenplanung (freitags für die kommende Woche) und das spontane Eintragen vom Rezept aus. `meal_plan_entries` hat Policies für alle Schreibbefehle und `unique (family_id, date, meal_slot)`, aber kein `updated_at`. Zwei Eltern können denselben Platz gleichzeitig planen. Ein Rezept mit einem Familien-Allergen darf nie ohne Hinweis im Plan landen.

### Decisions

1. **Schreibpfad nach dem Muster der Aufgaben** ([ADR-036](#adr-036--der-aufgaben-schreibpfad-bekommt-den-schnitt-des-kalenders-2026-09-17)): ein injizierbarer `MealOps`-Schnitt, reine Funktionen `planMeal`/`replaceMeal`/`removeMeal`, darüber Hooks. Die reinen Funktionen (`features/meals/mutations.ts`) importieren weder React noch `@/features/auth`, die Hooks liegen in `useMealMutations.ts`. So laufen die bun-Tests ohne einen zweiten prozessweiten Auth-Mock.
2. **Schutz vor fremden Änderungen über die gesehene `recipe_id`, keine Migration.**
   - Ersetzen und Löschen schreiben nur, solange die Zeile noch das Rezept trägt, das der Nutzer gesehen hat. Es ist das einzige Feld, das sich ändert, und vertritt hier `updated_at` aus [ADR-031](#adr-031--conflict-detection-updated_at-beleben-dreiwertig-vergleichen-ein-dialog-im-root-layout-2026-09-04).
   - Den Wettlauf erkennt das INSERT selbst. `23505` führt zum frischen Stand und von dort zum Ersetzen-Dialog.
   - Ist die gesehene Zeile ganz verschwunden, plant Ersetzen neu, denn es wird nichts Fremdes überschrieben. Ausgenommen ist das Rückgängig nach dem Hero-Tausch (`planIfGone: false`), das dann nichts schreibt.
3. **Optimistik als Cache-Patch auf der einen Wochen-Query, nicht als Overlay** wie im Kalender ([ADR-027](#adr-027--optimistische-kalender-updates-ein-occurrence-overlay-auf-der-anzeige-keine-cache-patches-2026-08-31)).
   - Ein Essens-Eintrag ist eine Zeile ohne Regel-Expansion. Damit bleibt der Eintrag zur Vereinigung der Overlays geparkt.
   - Eine optimistische Zeile (vorläufige ID) zählt nicht als Belegung und hat kein Menü. Nach dem Erfolg ersetzt die echte Zeile sie.
4. **Ein Einplan-Ablauf für alle Einstiege.**
   - `planningSteps` legt rein die Reihenfolge fest: erst der Allergie-Hinweis, dann der Ersetzen-Dialog. Bewusstes Ersetzen fragt nicht nach dem Ersetzen.
   - `runPlanning` führt den Ablauf mit injizierten Abhängigkeiten aus, `useMealPlanning` bindet ihn.
   - Der Allergie-Hinweis kommt nur bei `unsafe`/`caution`, nicht bei `unverified`, sonst stünde er vor fast jedem importierten Rezept. Während die Familien-Allergien laden, ist Einplanen gesperrt. Ist ihr Laden gescheitert, kommt ein eigener Hinweis.
   - Ein vorgemerktes Löschen auf demselben Platz wird über `commit(id)` am Pending-Delete-Store abgeschlossen, bevor die Belegung gelesen wird.
5. **Fehler in den Essens-Sheets stehen im Sheet, nicht im Toast.** Auf iOS liegt ein Toast, den ein formSheet auslöst, unter dem Sheet. **Abweichung von der Spec**, die einen Fehler-Toast vorsah.
6. **Allergie-Texte enden mit „Trotzdem einplanen?".** `window.confirm` zeigt auf Web nur OK/Abbrechen, ein Aussagesatz läse sich dort wie „verstanden". **Abweichung vom Plan-Wortlaut.**
7. **Das `⋯`-Menü einer Zeile ist eine ausklappende Leiste, kein ActionSheet.** Sie verhält sich auf iOS, Android und Web gleich und braucht keinen Host im Root-Layout. Kosten: ein kurzer Layout-Sprung, kein Schließen per Tipp daneben.
8. **Wochen blättern ohne Grenze.** Der gewählte Slot und das offene Menü liegen im `EssenScreen`, damit das Laden einer neuen Woche den Slot nicht zurücksetzt.

### Consequences

- Zwei neue Root-Routen als formSheet: `meal/pick` (Rezept für einen festen Platz) und `meal/schedule` (Platz für ein festes Rezept).
- Änderungen eines anderen Geräts erscheinen erst beim nächsten Laden, ein Live-Sync des Essensplans fehlt. Ebenso fehlen Portionen und Notizen pro Eintrag. Beides steht in [TODO.md](./TODO.md).
- Eine pausierte oder deaktivierte Allergie-Query zählt im Urteil weiterhin als „keine Allergien". Das betrifft alle Urteile und steht als eigener Punkt in [TODO.md](./TODO.md).
- Die Fragen an den Designer (Aktionen des Menüs, Wochen blättern in V1, Platz des Einplanen-Knopfs, Text des Tausch-Knopfs, neue Copy-Keys) stehen gesammelt in [TODO.md](./TODO.md).
- Geprüft per Playwright im Web-Build, mit abgefangenen Schreibzugriffen: Blättern behält den Slot, Einplanen über eine leere Zeile, Menü, Löschen mit Rückgängig, Fehler im Sheet, Einplanen vom Dashboard, Ersetzen-Dialog vom Rezept im Wortlaut. **Nicht geprüft: iOS und Android.**

## ADR-044 — Kalender-Schreibvorgänge als eine Transaktion auf dem Server: `apply_event_change` mit Kennung, `delete_task`, lokale Supabase als Testumgebung (2026-10-26)

### Status

Accepted. Setzt Roadmap Block 7 um. Spec: [2026-10-21-calendar-transaction-rpc-design.md](./superpowers/specs/2026-10-21-calendar-transaction-rpc-design.md), mit den Abweichungen in Decision 3 und 8.

Supersedes Teile von drei ADRs; alles Übrige dort gilt weiter:

- [ADR-031](#adr-031--conflict-detection-updated_at-beleben-dreiwertig-vergleichen-ein-dialog-im-root-layout-2026-09-04) Decision 4 für den Kalender (Pre-Flight als Detektor, CAS als Absicherung) und Decision 5 (CAS auf `updateMaster` gegen den gerade gelesenen Stempel, kein CAS für Exception und Forward-Split). Ebenso die dort bewusst offene Grenze der fünf unbedingten Ops. Dreiwertiger Vergleich, eingefrorene Basis, Dialog und Lösch-Toast (Decisions 6–14) bleiben.
- [ADR-036](#adr-036--der-aufgaben-schreibpfad-bekommt-den-schnitt-des-kalenders-2026-09-17) Decision 4 (Löschen per CAS plus Nachlese) und die Consequence zur RLS-Mehrdeutigkeit. Decision 5 („schon weg" ist beim Löschen ein Erfolg) bleibt.
- [ADR-037](#adr-037--der-compare-and-swap-fall-trägt-seine-zeile-updatemaster-liest-nach-eventconflicterrorrow-wird-nicht-nullable-2026-09-18) Decisions 1 und 2 (Nachlese in `updateMaster`): Die Nachlese wandert an den RPC-Aufruf. Decisions 3, 5 und 6 bleiben im Ergebnis gleich.

### Context

Eine Kalenderänderung bestand aus bis zu drei einzelnen PostgREST-Aufrufen. Nur `updateMaster` prüfte die Version; `modifyOccurrence`, `cancelOccurrence`, `deleteMaster`, `setRruleCount` und `setRruleUntil` schrieben unbedingt, und ein Regelwechsel löschte die Exceptions, bevor das CAS am Master scheitern konnte — die Exceptions waren dann weg, die Regel unverändert. Dazu legte „Erneut versuchen" nach einer verlorenen Antwort einen zweiten Termin an oder spaltete eine Serie ein zweites Mal ([#111](https://github.com/SvenSonnborn/ElternFlowAI/issues/111), Serverhälfte). Beim Aufgaben-Löschen sah eine RLS-Ablehnung aus wie „schon gelöscht". Eine Testumgebung außer der Live-Datenbank gab es nicht.

### Decisions

1. **Der Client berechnet die Schritte, der Server führt sie in einer Transaktion aus.** `applyEditScope`/`applyDeleteScope` bleiben unverändert; sie schreiben in einen aufzeichnenden `EventOps` (`createRecordingEventOps` in [features/calendar/eventChange.ts](../features/calendar/eventChange.ts)), dessen Schritte ein einziger Aufruf von `public.apply_event_change` ausführt. Die Schritte tragen weder Termin-ID noch Occurrence-Schlüssel — beides kommt einmal als Parameter, der Recorder wirft bei einer fremden ID. Die Felder eines Forward-Splits nimmt der Server vom gesperrten Master; fehlt ein Schlüssel in `changes`, gilt der Wert des Masters, wie `update_master` nur vorhandene Schlüssel schreibt. Erlaubt sind ein bis vier Schritte, `delete_master` nur als letzter, Schlüssel nur aus einer festen Liste.
2. **Die Version prüft der Server, gegen das, was das Formular gesehen hat.** Er sperrt erst den Master, dann die Exception an `p_occurrence_key` (immer in dieser Reihenfolge, `for update`), und vergleicht beide mit den Stempeln aus `baseVersion`. `parseOccurrenceVersion` reicht die Strings von PostgREST unverändert durch, sonst gingen die Mikrosekunden verloren. Konflikt heißt `EF409` mit `details` `master` oder `exception`; der Client liest dann nach und wirft `EventConflictError(row)` oder, wenn der Termin weg ist, `EventNotFoundError`. Der Client-seitige Pre-Flight-Vergleich entfällt. Abgebildet wird auf `code`, nie auf den HTTP-Status: PostgREST liefert alle drei eigenen Codes als 400.
3. **Idempotenz über eine Kennung, verbucht am Anfang der Transaktion.** Jede Nutzer-Absicht trägt eine `request_id`; `private.event_change_requests` verbucht sie vor allem anderen, eine Wiederholung antwortet `already_applied`. **Abweichung von Spec §6:** Primärschlüssel ist `(user_id, request_id)`, nicht `request_id` allein — ein Unique-Index sieht durch RLS hindurch, ein fremder Nutzer könnte eine Kennung vorab belegen und die Änderung des Besitzers als `already_applied` verschlucken lassen. Die Verbuchung ist zusätzlich an die `event_id` gebunden (andere ID → `22023`), hängt per Cascade an `auth.users` und wird nach 30 Tagen bei jedem Aufruf des Nutzers aufgeräumt. Weil `EF409` die Verbuchung mit zurückrollt, verwenden Retry, automatisches Neuspeichern und „Deine Fassung speichern" dieselbe Kennung; „Trotzdem löschen" ist eine neue Absicht mit neuer Kennung. Ein vorgemerktes Löschen behält seine Kennung über das Undo-Fenster.
4. **Anlegen ist idempotent über die vom Client vergebene ID**: `upsert` mit `ignoreDuplicates`, danach eine Sichtbarkeitsprüfung. Kommt die Zeile nicht zurück, gehört die ID einem fremden Termin, und das ist ein Fehler. Das ist kein neues Orakel: Ein `insert` mit fremder ID verrät dasselbe schon über `23505`.
5. **Die Kennung kommt aus `newRequestId`** ([app-sections/shared/newRequestId.ts](../app-sections/shared/newRequestId.ts)), nicht aus `features/`, weil dort kein natives Modul geladen werden darf (bun-Tests). `expo-crypto.randomUUID()`; fehlt es (Web ohne sicheren Kontext, etwa eine LAN-Vorschau über http), eine v4 aus `getRandomValues`. Nicht aus `getRandomBytes`: Das füllt im Dev-Build ohne `nativeCallSyncHook` — auf Web immer — mit `Math.random`.
6. **Zwei Prüfungen schließen Fenster, die die Sperre allein offen ließe.** Nach jedem Schreibzugriff auf den Master wird die Trefferzahl geprüft (`EF404`), und vor `applied` steht noch einmal, dass der Aufrufer zur Familie des Masters gehört — ein `parents: delete self` von einem zweiten Gerät mitten im Aufruf endet sonst halb geschrieben. Das trägt nur, solange `parents.family_id` unveränderlich ist (heute über die `with check`-Policy). Ungültige Eingaben (fehlende Termin-ID, `null` auf Titel, Start oder Ende, unparsbare Werte) enden in `22023`, bevor irgendetwas gesperrt ist. `42501` wird zu `EventNotFoundError`: Es heißt hier abgelehnter Schreibzugriff in einem Schritt, fehlendes `sub` oder ein Aufruf ohne Sitzung — in allen Fällen erreicht der Aufrufer den Termin nicht.
7. **`security invoker` für beide neuen Funktionen**, `search_path = ''`, alles schema-qualifiziert, `execute` nur für `authenticated`. Die RPC braucht dieselben Tabellenrechte wie die direkten Schreibzugriffe; ein alter App-Stand schreibt deshalb unverändert weiter.
8. **`delete_task` antwortet `deleted`, `missing` oder `forbidden`, bei Konflikt `EF409`.** `forbidden` heißt: keine Familie, und wird zu `TaskForbiddenError` mit dem vorhandenen Key `hw.error.notAuthenticated`. Eine fremde Aufgabe ist `missing`, ein Konflikt auf ihr ebenfalls — kein Orakel. **Abweichung von Spec §7:** erst sperren, dann vergleichen; ohne Sperre könnte eine Änderung zwischen Vergleich und `delete` durchrutschen. Ein unbekannter Rückgabewert wirft im Client, statt als Erfolg zu gelten.
9. **Sicherheitsdurchgang in derselben Migration.** `execute` auf den Trigger-Funktionen `broadcast_family_change`, `set_updated_at` und `set_reminder_family_id` entzogen — Trigger brauchen es nicht, und sie feuern belegt weiter. Einladungen darf `authenticated` nur noch mit `family_id` einfügen (Spalten-Grant); das Token setzt der Server-Default, der heutige Client schickt ohnehin nur `family_id`. Die vier `security definer`-Funktionen sind ohne Mangel: `current_family_id` braucht `definer` gegen die RLS-Rekursion auf `parents` und liefert nur die eigene Familie; `create_family` prüft `auth.uid()` und scheitert für Mitglieder am Unique-Index; `accept_invitation` prüft die eigene Mitgliedschaft vor dem Token, sperrt es per `for update` und antwortet auf unbekannt, abgelaufen und benutzt mit demselben Fehler; `regenerate_invitation` greift ohne Familie ins Leere und rotiert nur, was ein Mitglied per RLS ohnehin löschen und anlegen darf. Schutz vor geleakten Passwörtern bleibt aus, weil der Free-Plan ihn nicht bietet.
10. **Die lokale Supabase ist die Testumgebung.** CLI über `mise.toml` gepinnt, `supabase/config.toml` und `supabase/seed.sql` im Repo, drei Konten in zwei Familien. „Identisch mit live" heißt Schema und Konfiguration, nicht Daten — echte Familiendaten verlassen das Live-Projekt nie. `supabase/parity.sql` vergleicht beide Seiten; die erlaubten Abweichungen und der Rollout-Ablauf stehen in [supabase/SETUP.md](../supabase/SETUP.md). Bei einer Abweichung gilt live. Die App läuft gegen die lokale Instanz nur als Produktions-Export, nie als Dev-Server: Im Dev-Modus legt Expo `.env.local` über die Prozessumgebung, und eine per Variable auf lokal gestellte App spräche mit live.
11. **Datenbank-Tests als eigener Pfad.** pgTAP unter `supabase/tests/database/`, Integrationstests mit zwei angemeldeten Clients unter `supabase/tests/integration/*.db.ts`, beide über `bun run test:db`, in der CI über `db.yml` auf jedem PR. Die Integrationstests bauen ihre Clients aus `supabase status` und laufen nur gegen `127.0.0.1`/`localhost`. Das Test-Preload setzt die Supabase-Platzhalter seither unbedingt: mise lädt `.env.local` mit den Live-Werten in die Shell, und ein Testlauf in der Umsetzung hat dadurch anonyme Anfragen an live geschickt (alle mit 400 abgelehnt, nichts geschrieben).

### Consequences

- Die Migration ist additiv und mit dem Client auf `main` verträglich: direkte Schreibzugriffe auf Termine, Exceptions und Aufgaben sowie das Anlegen von Einladungen funktionieren unverändert.
- `expo-crypto` ist ein natives Modul; Dev-Builds müssen nach dem Merge neu gebaut werden.
- `cancel_occurrence` schreibt `override = null` auch über eine vorhandene `modified`-Zeile; der alte `upsert` ließ das Feld stehen. Ohne Wirkung, denn eine abgesagte Occurrence liest kein Override.
- Offen bleiben, je mit Eintrag in [TODO.md](./TODO.md): Änderungen an _anderen_ Occurrences derselben Serie prüft ein Regelwechsel nicht (Spec §5.5, im 🎨-Eintrag zum Konfliktdialog), ein eigener Text für `forbidden`, die Overlay-Hälfte von #111, die Rechte von `anon`/`authenticated` auf `public`. Der Schutz vor geleakten Passwörtern braucht den Pro-Plan und steht in [supabase/SETUP.md](../supabase/SETUP.md) §4.
- `features/supabase/database.types.ts` trägt die zwei Funktionen von Hand im Stil des Generators; nach dem Rollout wird die Datei über den MCP neu erzeugt.

---

## ADR-045 — Renovate ohne Automerge, auf `config:best-practices`, mit fester Bun-Version für Lockfile-Updates (2026-10-27)

### Status

Accepted. Supersediert [ADR-013](#adr-013--renovate-als-gehostete-app-expo-kompatibilität-bleibt-bei-expo-install---fix-2026-08-13) Decision 4 (Automerge-Umfang, Renovate als Bypass-Actor) samt der Consequence zum Bypass-Actor und Decision 5 (`customManagers` für `bun-version:`). Alles Übrige aus ADR-013 und [ADR-015](#adr-015--renovate-expos-versionshoheit-deckt-beide-vorgabe-kanäle-ab-2026-08-14) gilt weiter.

### Context

- **Der Automerge hat nie gegriffen.** Renovate wurde nie als Bypass-Actor im Ruleset eingetragen; jeder Renovate-PR wurde von Hand gemergt. Die Config behauptete eine Automatik, die es nicht gab.
- **Grüne CI ist kein Funktionsnachweis.** Ein tailwindcss-v4-PR kann alle Checks bestehen und das Styling trotzdem brechen, weil NativeWind v4 auf Tailwind 3.4 baut. Dasselbe gilt für Kopplungen an das Expo-SDK und für Laufzeitverhalten, das weder Web-Export noch Native-Compile sehen.
- **Die Lockfile-Maintenance schlug wochenlang fehl.** Ohne Vorgabe installiert Renovate die neueste Bun-Version. Die schrieb ein Lockfile-Format, das die Bun-Version der CI nicht lesen konnte (`Unknown lockfile version`). Weil Renovates bun-Manager keine `lockedVersion` liest, kommen In-Range-Patches der Expo-Pakete nur über diese Maintenance — sie standen damit ebenfalls still.
- **Exakt gepinnte dependencies erzeugen je einen Einzel-PR**, und jeder durchläuft `native-build.yml` mit rund 30 Minuten.
- **Majors lagen monatelang als offene PRs** (eslint v10, tailwindcss v4), obwohl keiner davon ohne eigenen Migrationsschritt mergebar war.
- Renovates `github-actions`-Manager liest den `bun-version:`-Input von `oven-sh/setup-bun` inzwischen selbst; der Regex-Manager aus ADR-013 meldete dieselben Fundstellen ein zweites Mal.

### Decisions

1. **Kein Automerge, an keiner Stelle.** Jeder Renovate-PR wird von einem Menschen gemergt, der die Änderung kennt. Die Alternative — Renovate als Bypass-Actor eintragen — hätte den ursprünglich geplanten Zustand hergestellt, aber genau die Fälle aus dem Context automatisch gemergt. `automerge`, `automergeStrategy` und `platformAutomerge` sind entfernt statt auf `false` gesetzt; der Default ist aus.
2. **`config:best-practices` statt `config:recommended`.** Übernommen wird alles, was der Preset mitbringt: Actions auf Commit-SHAs, gepinnte devDependencies, drei Tage Mindestalter für npm-Releases, wöchentliche Lockfile-Maintenance, Hinweise auf verwaiste Pakete und Config-Migrations-PRs. Regel 3 setzt `in-range-only` über den Pin, die Expo-Toolchain behält ihre Tilde-Ranges. Ein Migrations-PR kann die JSON5-Kommentare verlieren und wird deshalb von Hand übernommen, nicht gemergt.
3. **`constraints.bun` steht auf derselben Version wie `mise.toml` und die Workflows.** Renovate schreibt Lockfiles damit mit der Bun-Version, die CI liest. Der `renovate-config`-Manager meldet die Constraint unter dem depName `bun`, Regel 8 hebt sie mit den übrigen Fundstellen in einem PR.
4. **Neue Gruppe `dependencies` (minor+patch) als Regel 1b**, vor der Expo-Regel, die ihre Pakete wieder herausnimmt. Die Zählung 1a/1b statt einer Umnummerierung hält die Regelnummern gültig, auf die ADR-013, ADR-015 und die Doku verweisen.
5. **Majors nur nach Freigabe im Dependency Dashboard (Regel 9).** Ein Major ist eine Migration mit eigenem Plan, kein Wochen-Update. Sicherheitsupdates sind ausgenommen, weil `vulnerabilityAlerts` die Freigabepflicht für sie zurücksetzt.
6. **tailwindcss bleibt per `allowedVersions: "<4"` auf v3 (Regel 10)**, bis die Tailwind-Migration aus [TODO.md](./TODO.md) die Sperre im selben PR aufhebt.
7. **Der Regex-Manager entfällt, `rebaseWhen` steht auf dem Default.** Ohne Automerge und ohne „up to date"-Pflicht im Ruleset rebased `auto` ohnehin nur bei Konflikten, und einen Branch mit fremdem Commit — den Sync-Commit aus `expo-sdk-sync.yml` — fasst Renovate nicht an.

### Consequences

- Jeder Montag bringt Handarbeit. Die Gruppen halten sie klein: `dev-dependencies`, `dependencies`, `github actions`, `expo sdk (in-range)`, `bun toolchain` und die Lockfile-Maintenance, dazu wenige Einzel-PRs.
- Der erste Lauf öffnet einen großen PR „Pin dependencies" mit den Action-Digests und den devDependency-Pins. Danach laufen Digest-Updates in der Gruppe `github actions`.
- Durch das Mindestalter und den Montags-Schedule kommt ein npm-Release bis zu eine Woche später. Für die Lockfile-Maintenance gilt das Mindestalter nicht; offen in [TODO.md](./TODO.md).
- Die bisher offenen Major-PRs verlieren ihre Grundlage und wandern ins Dashboard.
- Ein Bun-Bump-PR, der `constraints.bun` nicht mit anhebt, ist ein Fehler in Regel 8 und kein Versehen beim Mergen.

## ADR-046 — Renovate öffnet Majors als PR, ohne Limit offener PRs (2026-10-27)

### Status

Accepted. Supersediert [ADR-045](#adr-045--renovate-ohne-automerge-auf-configbest-practices-mit-fester-bun-version-für-lockfile-updates-2026-10-27) Decision 5 (Majors nur nach Freigabe im Dependency Dashboard) samt der Consequence, dass die offenen Major-PRs ins Dashboard wandern. Alles Übrige aus ADR-045 gilt weiter.

### Context

- **Ein zurückgehaltener Major fällt niemandem auf.** Renovate führt ihn nur als Checkbox im Dashboard-Issue, und eine Änderung an diesem Issue löst keine Benachrichtigung aus. Ob es einen neuen Major gibt, müsste man selbst nachsehen. Ein offener PR dagegen meldet sich, bringt die Release Notes mit und zeigt in der CI, was bricht.
- **Offene Majors belegen Plätze im Limit offener PRs.** Bleiben sie liegen, bis ihre Migration ansteht, stünden die wöchentlichen Updates dahinter an.
- **Das Pinnen aus `config:best-practices` stand mit zur Frage**, weil es nach einer Sperre für Majors aussah. Es hängt nicht mit ihnen zusammen: Renovate findet einen Major, ob die Version gepinnt ist oder als Range steht.

### Decisions

1. **Majors kommen als eigener PR, die Regel 9 entfällt.** Ein Major, der noch nicht passt, bleibt offen, bis seine Migration ansteht. Die Nummer 9 bleibt frei, damit die Verweise auf die übrigen Regeln gültig bleiben. Zwei Ausnahmen bleiben: der Expo-SDK-Sprung (Regel 6), weil `expo-sdk-sync.yml` ihn auflöst und er nur zusammen mit allen Expo-Paketen gehen darf, und tailwindcss unter v4 (Regel 10), weil ein v4-PR grün sein und das Styling trotzdem brechen kann.
2. **`prConcurrentLimit: 0`, also kein Limit offener PRs.** Der Montags-Schedule und die Gruppen halten die Zahl klein; liegende Majors sollen die Wochen-Updates nicht verdrängen.
3. **Das Pinnen bleibt.** Ein gepinntes devDependency erscheint mit jedem Update als PR mit Changelog. Als Range bewegte es nur die Lockfile-Maintenance, weil Renovates bun-Manager keine `lockedVersion` liest. Ausgenommen ist typescript-eslint (Regel 11), das dieselbe Version auflösen muss wie eslint-config-expo.

### Consequences

- Ein offener Major-PR ist kein Auftrag, ihn zu mergen. Er wird erst mit dem zugehörigen Migrationsschritt gemergt und bis dahin offen gelassen, nicht geschlossen.
- Renovate rebased offene PRs bei Konflikten, und `bun.lock` ändert sich fast jede Woche. Jeder liegende Major läuft dadurch wiederholt durch `ci.yml` und `native-build.yml`.
- Sicherheitsupdates laufen unverändert sofort über `vulnerabilityAlerts`.

## ADR-047 — Expo SDK 58: der Sync hebt das Jest-Preset mit, die Tab-Szene liest den Navigationszustand, die CI nach dem Sync wartet auf Freigabe (2026-10-27)

### Status

Accepted. Supersediert in [ADR-013](#adr-013--renovate-als-gehostete-app-expo-kompatibilität-bleibt-bei-expo-install---fix-2026-08-13) die Consequence, der Sync-Push löse keine Workflow-Läufe aus und der PR sei danach zu schließen und wieder zu öffnen. Präzisiert [ADR-041](#adr-041--touch-targets-über-die-box-statt-über-hitslop-verdeckte-szenen-und-der-screen-unter-der-gate-deckfläche-verlassen-auf-web-die-tab-reihenfolge-2026-10-05) Decision 4 in der Frage, woher die fokussierte Szene kommt. Alles Übrige aus beiden gilt weiter.

### Context

- **Renovates SDK-PR hebt das Repo auf SDK 58** (react-native 0.88, React 19.3, expo-router 58). Nach `expo install --fix` brachen trotzdem `test:rn`, der Typecheck und auf Web die Sichtbarkeit der Tab-Szenen.
- **`@react-native/jest-preset` blieb auf dem alten Pin.** `expo install --fix` kennt das Paket nicht, und Renovate hebt den exakten Pin unter `in-range-only` nie. Das alte Preset kennt die `exports`-Einstiege des neuen react-native nicht.
- **jest-expo 58 mockt den `AssetRegistry` an einer Stelle, die react-native 0.88 nicht mehr liest** (expo/expo#51834).
- **expo-router 58 frischt die Quelle von `navigation.getState()` erst im Commit auf** (per `useInsertionEffect`). Im Options-Callback des Tab-Navigators liegt der Zustand damit einen Tab-Wechsel zurück, und auf Web blieb die falsche Szene sichtbar.
- **Der Sync-Push erzeugt sehr wohl Workflow-Läufe.** Jeder Push von `expo-sdk-sync.yml` auf den SDK-PR legte `pull_request`-Läufe an, die auf Freigabe warteten (`action_required`). Nach einer Freigabe liefen sie über den vollständigen Diff, ohne Schließen und Wiederöffnen.

### Decisions

1. **`expo-sdk-sync.yml` setzt `@react-native/jest-preset` exakt auf die installierte react-native-Version**, direkt nach `expo install --fix`. Renovates Regel 3 bleibt, wie sie ist; der Pin bewegt sich nur mit dem SDK-Sprung.
2. **Das Jest-Setup biegt den internen Pfad auf den `AssetRegistry`-Mock um**, bis eine jest-expo-Version den Fix mitbringt. Das Entfernen steht in `docs/TODO.md`.
3. **Das Tab-Layout liest die fokussierte Route per `useNavigationState` aus dem Root-Stack** und reicht sie an `tabSceneStyle`. Der Kern von ADR-041 Decision 4 bleibt: nicht `isFocused()`. Neu ist, dass auch `getState()` im Options-Callback als Quelle ausscheidet. Ein RN-Test hält Tab-Wechsel und das Schließen eines Root-Screens fest.
4. **Nach dem Sync-Push genügt die Freigabe der wartenden Läufe.** Kein GitHub-App-Token, um sie zu sparen: ein Klick pro SDK-Sprung rechtfertigt kein Secret, das der gehosteten Renovate-Variante ihren Vorteil nähme. Der TODO-Eintrag dazu entfällt.

### Consequences

- Bis zur Freigabe fehlt der Gate-Lauf über den vollständigen Diff. Der Kommentar des Sync-Workflows im PR weist darauf hin.
- Der freigegebene Lauf startet auch `expo-sdk-sync.yml` erneut (`synchronize`). Er findet keinen Diff und pusht nicht; die Schleife, gegen die ADR-013 die Token-Eigenschaft anführte, verhindert jetzt die Idempotenz des Workflows.

## ADR-048 — Native-Build: unveränderter nativer Stand wird übersprungen, iOS nur arm64, React Native vorkompiliert (2026-10-28)

### Status

Accepted. Ersetzt in [ADR-016](#adr-016--native-build-gate-auf-jedem-pr-auf-github-runnern-statt-eas-2026-08-14) Decision 1 in der Aussage, jeder PR kompiliere beide Plattformen voll, die dortigen Cache-Regeln (jede Ref speichert) und in Decision 5 die Assertion des React-Native-Pins; die JDK-Assertion bleibt. Ersetzt in [ADR-007](#adr-007--dependency-update-expo-sdk-54--57--non-expo-deps-2026-07-21) den Pin `RCT_USE_PREBUILT_RNCORE=0`. ADR-016 Decision 7 (kein ccache) und der Rest beider ADRs gelten weiter.

### Context

- **Der iOS-Job bestimmte die PR-Dauer** und kompilierte React Native aus dem Quelltext, auch wenn ein PR nur TypeScript änderte. Die macOS-Runner derselben Image-Version schwanken in der Compile-Geschwindigkeit um ein Mehrfaches; die Entscheidungen stützen sich deshalb auf die Menge der Compile-Einheiten, nicht auf Laufzeiten.
- **`main` schrieb nie einen Gradle-Cache**, weil dort kein Workflow lief. Nur PR-Refs schrieben, und andere PRs können deren Caches nicht lesen; jeder PR holte die Android-Abhängigkeiten kalt.

### Decisions

1. **iOS baut nur arm64.** Die generische Simulator-Destination baut arm64 und x86_64. Der Runner ist arm64, x86_64 prüft nichts zusätzlich, und arm64 ist die Architektur der Geräte.
2. **React Native kommt vorkompiliert.** Der `RCT_USE_PREBUILT_RNCORE=0`-Pin entfällt, Expos Default gilt. Der Pin war die Antwort auf ein veraltetes, versions-mismatchtes Binary aus CocoaPods ([ADR-007](#adr-007--dependency-update-expo-sdk-54--57--non-expo-deps-2026-07-21)); `ios/Pods` wird weiterhin nicht gecacht, damit kein Fallback-Schlüssel Binaries einer anderen Version zurückholt.
3. **Die großen Caches (Bun, Gradle, CocoaPods) speichert nur `main`.** Ein PR-Cache ist für andere PRs unsichtbar und verdrängt bei 10 GB Repo-Limit die nützlichen von `main`. Dafür läuft `native-build.yml` auch auf `push` nach `main`, was nebenbei den kalten Android-Abruf auf jedem PR beendet. Die Concurrency-Gruppe trägt den Event-Namen, damit ein Push den Wochenbuild nicht abbricht; nur PRs brechen einander ab.
4. **Gleicher nativer Stand, kein Compile.** Die Compile-Jobs berechnen vor dem Prebuild einen Schlüssel ([scripts/native-build-key.sh](../scripts/native-build-key.sh)) und suchen darunter eine Marke, einen kleinen Cache-Eintrag, den jeder grüne Vollbuild auf jedem Ereignis schreibt. Gibt es die Marke, entfallen Prebuild und Compile, und der Job endet grün unter seinem Namen. Das ist sicher, weil der Schlüssel den nativen Stand aus dem Repo abbildet, bis auf die Lücke aus Decision 6; Workflow, Toolchain oder Abhängigkeiten zu ändern heißt voll bauen. Das Skript bricht ohne Ausgabe ab, wenn der Fingerprint unvollständig ist oder `ios/` bzw. `android/` schon existieren: Ein leerer oder konstanter Schlüssel ließe jeden Lauf überspringen.
5. **Der Fingerprint nutzt das Preset `balanced`, nicht `strict`.** `balanced` lässt die Versionsfelder in `app.json` und die absoluten Autolinking-Pfade weg und hasht native Pakete als Name und Version; `strict` hasht ihre Dateien und jede Versionsnummer mit. Das macht den Schlüssel stabiler, aber gröber: Was nur in den Dateien eines Pakets steckt, ohne dass sich seine Version ändert, sieht er nicht.
6. **`bun.lock` steht im Schlüssel, das Ubuntu-Image nicht.** Der Fingerprint kennt native Pakete nur als Name und Version. Die Werkzeuge, die Prebuild und Autolinking ausführen (`@expo/cli`, `@expo/prebuild-config`, `@expo/config-plugins`, `expo-modules-autolinking`), und deren eigene Abhängigkeiten stehen nur in `bun.lock`. Folge: Jede Abhängigkeitsänderung baut voll, reine TypeScript-Änderungen überspringen. Das Image des Android-Runners bleibt draußen, sonst wäre der Schlüssel nach jedem Image-Update ungültig. Diese Lücke, bei iOS auch Ruby/CocoaPods des macOS-Images und die Pods vom CocoaPods-CDN, deckt ein Wochenbuild (`schedule`) ab, der die Marke ignoriert. `workflow_dispatch` baut ebenfalls immer; der `bundle`-Job überspringt nie, denn er prüft JS, nicht den nativen Stand.

### Consequences

- **Das Ziel aus ADR-016, jede Änderung zu kompilieren, gilt nur noch für geänderten nativen Stand.** Für alles andere beweist die Marke eines früheren, identisch geschlüsselten Laufs dasselbe.
- **Der Wochenbuild frischt keine Marke auf.** Cache-Schlüssel sind unveränderlich, Speichern unter einem vorhandenen Schlüssel ist ein No-op; der Wochenbuild legt nur eine verdrängte Marke neu an.
- **Ein übersprungener iOS-Job braucht trotzdem einen macOS-Runner**, weil er unter seinem Required-Check-Namen berichten muss. Bei knappen Runnern kann er minutenlang warten, obwohl seine Arbeit Sekunden dauert. Das zu vermeiden bräuchte `needs:` oder ein Job-`if`, was die Required-Check-Regeln ausschließen.
- **Der erste Lauf nach jeder Änderung am Schlüssel baut voll**, und die Marken aus `main` entstehen erst mit dem ersten Push dorthin.

## ADR-049 — Stille Fehler: kein Rückfall in `useEvent`, Ganztägig in der Terminzone, Allergien „unbekannt" statt „keine" (2026-10-28)

### Status

Accepted.

### Context

Drei Fehler lieferten still falsche Daten, ohne Meldung und plausibel aussehend: Fehlten die Familien-Allergien, weil eine Abfrage pausiert oder deaktiviert war, galten sie als „keine", und der Rezept-Browser zeigte „sicher". `toAllDayRange` schnappte in der Zone des Geräts und verschob einen unverändert gespeicherten ganztägigen Termin um bis zu einen Tag, für alle Familienmitglieder. `useEvent` fiel bei einer nicht gefundenen Occurrence auf die erste der Serie zurück, sodass ein folgendes „Nur diesen" die falsche traf.

### Decisions

1. **Allergien ohne Daten gelten als unbekannt.** Die Regel steht an einer Stelle und gilt für das Rezept-Urteil, das Ausweichgericht und das Einplanen. Ein Fehler und Fehlen ohne laufenden Abruf sind `unknown` (Einplanen fragt nach, „Trotzdem hinzufügen" bleibt möglich), nur ein laufender Abruf ist `loading`. Ein pausierter Zustand zählt als `unknown`, nicht als lädt, sonst wartete das Einplanen offline ohne Ende.
2. **Ganztägig schnappt in der Zone des Termins.** `toAllDayRange` bekommt die Zone als Pflichtparameter; Bearbeiten übergibt die Terminzone, Anlegen `deviceTimeZone()`. Ein unverändert gespeicherter Termin bleibt in jeder Gerätezone bit-genau erhalten. Weil das Formular in der Zone des Lesers rechnet, kann ein Ende am lokalen Tag des Starts in der Terminzone davor liegen; das Bearbeiten prüft darum auch den geschnappten Bereich und zeigt sonst den vorhandenen Datumsfehler.
3. **`useEvent` fällt nicht mehr zurück.** Ein Termin ohne Wiederholungsregel ignoriert `occ` und zeigt seine eine Occurrence. Eine Serie mit `occ` liefert genau diese Occurrence, sonst `null`; ein kaputter oder unbekannter `occ` führt damit in den vorhandenen Zustand „Der Termin existiert nicht mehr.". Eine Serie ohne `occ` zeigt die erste.
4. **Nach `forward` oder `all` schließen Bearbeiten und Detail gemeinsam** (`dismiss(2)`, `closeAfterSave` in `EventEditScreen`), damit kein verwaistes Detail bleibt. Die Entscheidung traf Sven. Ebenso, wenn ein Einzeltermin eine Wiederholungsregel erhält: Sein Detail trägt das alte `occ`, das in der neuen Serie oft fehlt. Es greift nur, wenn direkt unter dem Bearbeiten-Sheet das Detail desselben Termins liegt. Steht dieses Detail ohne Tab darunter (Neuladen oder Deep-Link), ließe `dismiss(2)` es stehen; dann `dismissAll` und `replace("/(tabs)/kalender")`. Scope `this` und Einzeltermine ohne neue Regel kehren wie bisher ins Detail zurück.
5. **Zwei kleine Fehler aus demselben Bereich:** Das optimistische Update einer Aufgabe setzt das eingebettete `task_types` aus dem Cache; fehlt der Typ dort, wird es `null`, denn kurz kein Badge ist besser als ein falsches. Der Fehler beim Schalten einer Erinnerung zeigt eine übersetzte Meldung statt der rohen Server-Antwort.

### Consequences

- **Das Anzeige-Modell ganztägiger Termine bleibt, wie es ist.** Ein Leser in einer anderen Zone sieht einen Ganztages-Termin weiterhin über zwei seiner Tage. Das zonenlose Datum berührt Expansion, Raster und Formular und ist ein eigenes Thema.
- **Alte, schon verschobene Termine werden nicht repariert.** Man kann sie von gewollten nicht unterscheiden; der Fix verschiebt sie nur nicht weiter.
- **Alte Deep-Links**, die zufällig die Nachbar-Occurrence einer Serie treffen, bleiben ein offener Punkt in `docs/TODO.md`.
- **Der 0-Zeilen-Guard von `useToggleTaskDone` bleibt offen**, weil eine Meldung neue Copy bräuchte.

## ADR-050 — Nebenbefunde: Begrüßung nach Tageszeit, Verwerfen-Rückfrage für Formular-Sheets, „Titel fehlt" erst nach Eingabe (2026-10-29)

### Status

Accepted.

### Context

Drei Dinge fielen im Betrieb auf: Das Dashboard begrüßte um jede Uhrzeit mit „Guten Morgen". Ein Formular-Sheet ließ sich mit einem Wisch schließen und verwarf dabei stumm alles, was jemand getippt hatte. Und das Neuer-Termin-Formular zeigte „Titel fehlt" schon im frisch geöffneten, leeren Zustand.

### Decisions

1. **Die Begrüßung folgt der Gerätezeit.** 05:00–10:59 `morning`, 11:00–17:59 `day`, 18:00–04:59 `evening`; die Nacht gehört zum Abend, weil es keine eigene Nacht-Begrüßung gibt. Die Grenzen sind eine Entscheidung von Claude, nicht aus dem Handoff-Bundle. `dash.greeting.evening` ist neu.
2. **Formular-Sheets fragen vor dem Verwerfen nach.** `useDiscardGuard(dirty)` in `app-sections/shared/` sitzt auf `usePreventRemove` aus `expo-router` und fragt über `confirmDestructive`; die Sperre fängt das Wegwischen wie „Abbrechen" ab, weil beides die Route entfernt. Termin und Aufgabe, Anlegen und Bearbeiten, melden dem Hook nur „geändert". Als Änderung zählt nur, was der Nutzer tut: der automatisch gesetzte Standardtyp und die Hydration des Bearbeiten-Formulars nicht.
3. **Wer nach dem Speichern oder Löschen selbst navigiert, ruft `allowLeave()` zuerst.** Der Aufruf hebt die Sperre im selben Handler vor dem Navigationsaufruf auf; das trägt, weil der Navigations-Reducer die Sperrliste bei jedem Render neu liest. Im Termin-Bearbeiten ist es die erste Zeile von `closeAfterSave`, nicht der Anfang von `onSave`: Bricht jemand die Scope-Auswahl ab, bleibt das Formular offen und geändert, und die Sperre muss stehen bleiben. In `TaskEditScreen` rufen alle programmatischen Schließwege es zuerst auf (Speichern, Schließen nach dem Konflikt-Dialog, Löschen); nur „Abbrechen" und „Zurück" im Nicht-gefunden-Zustand laufen durch die Rückfrage.
4. **„Titel fehlt" erscheint erst, nachdem der Titel einmal geändert wurde,** beim Anlegen von Termin und Aufgabe (Vorbild `nameTouched` im Eltern-Profil). Speichern bleibt gesperrt, solange der Titel leer ist.
5. **Die neue Copy steht nur in den Katalogen** (`form.discard.*`, `dash.greeting.evening`), nicht in `docs/COPY.md`, das dem Designer gehört. Den Nachtrag führt `docs/TODO.md`.

### Consequences

- **Ein Wechsel der Begrüßung zeigt sich erst beim nächsten Render.** Bleibt das Dashboard über 11:00 oder 18:00 hinweg unverändert offen, steht die alte Begrüßung bis dahin; ein Timer dafür wäre mehr Aufwand, als die Stelle wert ist.
- **Auf Android verwirft das Wegwischen eines geänderten `formSheet` ohne Rückfrage.** `preventNativeDismiss` in react-native-screens gibt es nur auf iOS; wenn die Sperre auf Android greifen könnte, ist das Sheet nativ schon geschlossen, und eine Rückfrage danach ließe bei „Weiter bearbeiten“ eine Geisterroute zurück. `useDiscardGuard` lässt diesen Dismiss deshalb bewusst durch; die Zurück-Taste und „Abbrechen“ fragen weiter. Am Gerät ungeprüft, Einzelheiten in `docs/TODO.md`.
- **Jeder neue Weg, ein gesperrtes Sheet programmatisch zu schließen, muss `allowLeave()` zuerst aufrufen,** sonst fragt die App nach dem Speichern „Änderungen verwerfen?".

## ADR-051 — Kalender-Cache: Overlay-Einträge leben bis zur bestätigten Serverprojektion jeder Ansicht (2026-10-30)

### Status

Accepted. Löst ADR-027 teilweise ab (Decision 2, die Watchdog-Konsequenz und die Begründung von Decision 7, siehe Consequences). Schließt die Overlay-Hälfte von Issue #111; die Server-Hälfte kam mit ADR-044.

### Context

Die Kalender-Mutationen räumten ihren Overlay-Eintrag ab, sobald `invalidateQueries` aufgelöst hatte. Dieses Promise löst auch auf, wenn der Refetch scheitert, und es wartet auf alle aktiven Range-Queries. Daraus folgten vier Fehler: Ein gespeicherter Termin oder eine gespeicherte Änderung verschwand bei gescheitertem Neuladen stumm. Ein gelöschter Termin kam aus dem alten Cache zurück, sobald der Pending-Delete-Store ihn freigab. Mit zwei offenen Monatsansichten (Expo Router lässt besuchte Tabs montiert) stand ein neuer Termin zweimal im Kalender, bis auch die zweite Query zurück war. Und das Dashboard blendete die „Heute"-Liste aus, sobald ein Refetch scheiterte, obwohl die alten Daten noch da waren.

### Decisions

1. **Ein Overlay-Eintrag hat zwei Phasen.** „Unterwegs" von `onMutate` bis zur Antwort: Er gilt in jeder Ansicht, ein Watchdog begrenzt ihn. „Gespeichert" ab dem Erfolg: `savedAt` wird gesetzt, der Watchdog endet, denn der Eintrag zeigt jetzt, was gespeichert ist, auch offline über Stunden. Ein Fehler entfernt den Eintrag sofort und invalidiert nichts.
2. **Ein gespeicherter Eintrag gilt pro Ansicht.** In einer Range-Query gilt er, solange sie keine Daten hat oder ihre Daten nicht neuer sind als das Speichern (`appliesToView`: `dataUpdatedAt <= savedAt`, Gleichstand zählt als älter). Sonst gilt dort allein der Server, auch wenn jemand anderes den Termin seitdem geändert hat. Ein Create trägt zusätzlich die Server-Id (`vars.id`): Enthält eine Ansicht diese Zeile schon, gilt der Server in jeder Phase, und ein späteres Update oder Delete auf diese Id trifft auch die Overlay-Zeile. Angezeigt wird weiter `optimistic-<n>`; der neue Termin bleibt bis zum Neuladen seiner Ansicht nicht antippbar (Sven). Damit zeigt jede Ansicht einen Termin genau einmal, aus dem Server oder aus dem Overlay.
3. **Der Store hält einen gespeicherten Eintrag, solange irgendeine Range-Query im Cache ihn braucht**, aktiv oder nicht, mit oder ohne Daten, bis TanStack sie nach `gcTime` verwirft. Geprüft wird über ein `QueryCache`-Abo pro Eintrag, nicht beim Rendern: Jede Ansicht kennt nur ihre eigene Query, und der Store wüchse sonst über die Sitzung.
4. **`confirmEventSave` ist der gemeinsame Erfolgsweg aller drei Mutationen:** `confirm`, dann `cancelQueries(eventsRoot)`, dann `invalidateQueries` für `eventsRoot` und `oneRoot`, ohne auf das Neuladen zu warten. `confirm` steht vorn, damit `savedAt` vor jedem Neuladen feststeht. `cancelQueries` bricht ein vor dem Speichern begonnenes Laden ab, das sonst als „neuer" zählte; `invalidateQueries` allein bricht nur Queries mit Daten ab und lädt nur aktive neu. Die Reihenfolge Abbrechen vor Invalidieren ist tragend: Vertauscht bräche das Abbrechen genau den Refetch ab, den das Invalidieren für die aktive Ansicht gestartet hat. Invalidiert wird so eng wie im Realtime-Pfad (ADR-030); `types` und `reminders` hängen an keiner Termin-Änderung.
5. **Löschen bekommt einen Overlay-Eintrag.** `useDeleteEvent` legt bei Erfolg einen Eintrag der Art `delete` an, mit demselben Ziel wie `PendingEventDelete`, direkt „gespeichert" und bevor der Pending-Delete-Store den Termin freigibt, damit kein Frame ohne Ausblendung dazwischenliegt. Ausgeblendet wird mit `hidesOccurrence`, und „erst filtern, dann patchen" (ADR-027 Decision 9) gilt auch für Overlay-Zeilen. Der geteilte Pending-Delete-Store bleibt unverändert; Aufgaben und Essen patchen ihren Cache und sind nicht betroffen. Das Overlay-Modell bleibt (ADR-027 Decision 1): Cache-Patches scheitern beim Bearbeiten und Löschen, weil `apply_event_change` nur einen Status liefert und der Client die Zeile eines `forward`-Splits nicht kennt.
6. **Ein später Erfolg nach dem Watchdog legt den Eintrag gespeichert neu an**, sonst kehrte der stumme Verlust genau auf langsamen Netzen zurück, wo Refetches am ehesten scheitern. Nur dann: Hat `remove` oder `clear` den Eintrag verworfen, legt ein später Erfolg nichts an. `useSignOut` wartet nicht auf laufende Mutationen, und die Range-Keys tragen keine Familie; ohne diese Grenze stünde der Termin des Vorgängers im Kalender des nächsten Kontos auf demselben Gerät. Ein Löschen hat vor dem Erfolg keinen Eintrag, den `clear` verwerfen könnte. Es merkt sich darum beim Start die Generation des Stores, die nur `clear` erhöht. Ein Löscherfolg nach einem `clear` legt nichts an und lädt nichts neu.
7. **`useFamilyEvents` meldet `hasData` statt `isLoading` und `error`.** Das Dashboard knüpft die „Heute"-Liste und die Termin-Hälfte von `prepPending` daran: leer nur, solange noch nie Daten kamen, sonst der letzte bekannte Stand. Die Aufgaben-Hälfte von `prepPending` hat dasselbe Muster und steht in `docs/TODO.md`.

### Consequences

- **Von ADR-027 gilt dreierlei nicht mehr.** Decision 2 („`useDeleteEvent` bleibt unangetastet") ist durch Decision 5 oben ersetzt. Die Watchdog-Konsequenz gilt nur noch für die Phase „unterwegs". Die Begründung von Decision 7, die Abweichung im Detail-Sheet sei nur im Refetch-Fenster erreichbar, trägt nicht mehr, weil die Phase „gespeichert" offline lange dauern kann; die Entscheidung bleibt, und das Detail zeigt bis zum nächsten gelungenen Laden den alten Stand aus `calendarKeys.one`. Decision 9 nennt `withOptimistic`; die Funktion ist in `visibleOccurrences` aufgegangen, die Reihenfolge gilt dort.
- **Von ADR-030 trägt die Begründung von Decision 6 nicht mehr.** Ein Eintrag überlebt einen Refetch nicht mehr, weil `onSettled` ihn erst nach der eigenen Invalidierung freigibt, sondern über `savedAt` und das Cache-Abo; der Schluss, kein Sonderfall für die Overlays, gilt weiter. Die Consequence zu `calendarKeys.all` in den `onSettled`-Blöcken ist mit Decision 4 erledigt.
- **Keine Kalender-Mutation wartet mehr auf ihren Refetch.** Ein offenes Termin-Löschen hält das Abmelden damit nicht mehr hinter einem hängenden Refetch bis zum Watchdog des Pending-Delete-Stores; `flush()` braucht dafür nur das abgeschlossene DELETE. Aufgaben und Essen geben ihr Invalidieren weiter aus `onSettled` zurück, und TanStack wartet darauf: Dort bleibt das Warten bis `COMMIT_TIMEOUT_MS`.
- **Eine Query ohne Daten hält einen gespeicherten Eintrag bis zu ihrem `gcTime`.** Das betrifft einen nie geladenen Monat, dessen erstes Laden scheiterte.
- **Springt die Uhr zwischen Speichern und Neuladen zurück,** wirken die neuen Daten älter als das Speichern, und der Eintrag gilt weiter, bis ein Laden nach dem Speicherzeitpunkt landet oder die Query verworfen ist. Hingenommen: Der Fall ist selten, und `dataUpdatedAt` ist selbst `Date.now()`, eine monotone Uhr ließe sich damit nicht vergleichen.
- **Anlegen und Bearbeiten laden nach einem `clear` weiter neu.** Ein später Erfolg legt keinen Eintrag an (Decision 6), bricht aber ein laufendes Laden der Termine ab und stößt es neu an. Hat das nächste Konto den Kalender schon geöffnet, lädt es seine eigenen Daten einmal mehr. Hingenommen: Falsche Daten entstehen dabei nicht.
- **Änderungen ohne Overlay-Eintrag bleiben, wie sie sind** (Regeländerung, `all`/`forward` mit geändertem Datum, siehe `canApplyOptimistically`): Scheitert das Neuladen, zeigt der Kalender den alten Stand bis zum nächsten gelungenen Laden.

## ADR-052 — Realtime: `useFamilyRealtime` unter Test, kein Retry nach `setAuth()` (2026-11-02)

### Status

Accepted. Löst zwei Consequences von ADR-030 ab: „`useFamilyRealtime` selbst bleibt ungetestet" und „Nach einem abgelehnten `setAuth()` versucht es niemand erneut".

### Context

ADR-030 ließ den Hook ohne Test, weil es keinen Render-Pfad gab; den gibt es seit ADR-042. Die zweite Consequence nahm an, `client.realtime.setAuth()` lehne ohne Token oder ohne Netz ab, und `docs/TODO.md` schlug dafür einen begrenzten Retry mit Backoff im Fehlerzweig vor. Beobachtet wurde eine solche Ablehnung nie; die Annahme stammte aus einem Review.

### Decisions

1. **Kein Retry nach `setAuth()`.** In realtime-js fängt `_performAuth` einen Fehler des `accessToken`-Callbacks ab und nimmt den zuletzt bekannten Token. supabase-js übergibt als Callback `_getAccessToken`, das ohne Sitzung den anon-Key liefert. `setAuth()` lehnt damit in keinem der angenommenen Fälle ab, und ein Retry hätte nichts zu wiederholen. Der Fehlerzweig in `useFamilyRealtime` bleibt als Absicherung gegen eine unerwartete Ablehnung von `subscribeToFamilyChanges`: Er meldet `error`, und nach der Frist erscheint der Offline-Hinweis.
2. **Der Test spielt den Kanal, die Regeln darunter laufen echt.** `useFamilyRealtime.jest.tsx` ersetzt `subscribeToFamilyChanges` durch einen Fake, über den der Test Status und Änderungen meldet und den Aufbau abschließt oder scheitern lässt. `coalesce`, `reconnect` und `dispatch` bleiben echt, die Zeit läuft über Jests Fake-Timer. Geprüft wird das Zusammenspiel im Hook: Sammelfenster, Frist des Offline-Hinweises (auch wenn derselbe Status erneut kommt und wenn ein neuer Kanal mit dem letzten Status des alten beginnt), Nachladen nach dem Wiederverbinden, die `cancelled`-Guards aus ADR-030 Decision 9, das Zurücksetzen beim Abmelden und der Fehlerzweig.

### Consequences

- **Was in `subscribeToFamilyChanges` passiert, sieht der Hook-Test nicht.** Die Reihenfolge `setAuth()` vor `channel()` und das Entsorgen von Altkanälen prüft weiter `subscribe.test.ts`; das Zusammenspiel mit einem echten Server nur ein Sichtlauf.
- **Ändert supabase-js das Verhalten von `setAuth()`, kehrt die alte Lücke zurück.** Eine Ablehnung landet dann im Fehlerzweig, und der Kanal bleibt bis zum nächsten Wechsel von `familyId` tot. Ein Retry wäre dann neu zu bewerten.

## ADR-053 — DB-Aufräumen: pg_cron für abgelaufene Einladungen, gezielte Entzüge der Tabellenrechte, Einladungslink nach Kontostand (2026-11-03)

### Status

Accepted.

### Context

Drei Reste aus Block 7 und 8. Abgelaufene, unbenutzte Einladungen blieben für immer in `family_invitations`. Auf den Tabellen in `public` hielt `anon` weiter die Supabase-Defaults und `authenticated` zusätzlich `truncate`, `references`, `trigger` und `maintain`; geschützt hat allein RLS. Und ein Einladungslink führte jede Sitzung nach Onboarding-Schritt 2: Ein Konto mit Familie sah das Namensformular und erst beim Absenden `23505`, ein abgemeldeter Eingeladener landete im Login statt in der Registrierung. Ein Konto gehört zu genau einer Familie; wer in eine zweite eingeladen wird (Patchwork) oder den Link auf dem Gerät eines anderen Familienmitglieds öffnet, braucht ein zweites Konto.

### Decisions

1. **Ein pg_cron-Job räumt auf, kein Client.** `private.purge_expired_invitations()` löscht einmal am Tag, nachts in UTC, was `used_at is null and expires_at < now()` erfüllt; benutzte Einladungen bleiben. Eine Funktion statt Inline-SQL im Job, damit der pgTAP-Test genau das ausführt, was der Job ausführt; `execute` hat nur ihr Besitzer. Mit dem Reminder-Worker, wie `docs/TODO.md` es vorschlug, wird er nicht gebaut: Der wartet auf Expo Notifications, dieser Job auf nichts.
2. **Gezielte Entzüge statt `revoke all` und neuem `grant`.** `anon` verliert jedes Tabellenrecht in `public`, `authenticated` nur `truncate`, `references`, `trigger` und `maintain`. Ein `revoke all` mit anschließendem `grant select, insert, update, delete` gäbe `authenticated` das volle Tabellenrecht `insert` auf `family_invitations` zurück, das die Migration `calendar_transaction_rpc` auf `insert (family_id)` verengt hat — Token und Ablauf wären wieder vom Client setzbar. Dieselben Entzüge gelten über `alter default privileges for role postgres` für künftige Tabellen.
3. **Ein Eingeladener ohne Sitzung landet in der Registrierung, der Login liegt darunter.** Wer einen Einladungslink bekommt, hat meist noch kein Konto; wer eins hat, kommt mit einem Schritt zurück zum Login.
4. **Ein Konto mit Familie bekommt einen Dialog, keinen Hinweis-Toast.** Es gibt eine Entscheidung zu treffen. „Mit anderem Konto fortfahren" behält den Token, meldet ab und führt zur Registrierung; „Abbrechen" verwirft den Token. Abgemeldet wird nur über diesen Button.
5. **Der Kontowechsel meldet nur dieses Gerät ab.** `useSignOut` nimmt den Supabase-Scope, der Kontowechsel übergibt `local`. Der Default `global` beendete alle Sitzungen des Kontos — auf einem fremden Gerät also auch die des Besitzers auf seinen eigenen Geräten. Das Abmelden in den Einstellungen bleibt global.
6. **Genau ein Host handelt, und nach dem Abmelden navigiert er nicht.** `InviteLinkHost` unter `AuthGate` setzt um, was die reine Funktion `decideInviteLink` aus Sitzung, Parent-Zeile, Routengruppe und gemerktem Token ableitet. Im Onboarding fragt er nicht, denn nach einem erfolgreichen Beitritt steht die Parent-Zeile, bevor der Token geräumt ist. Pro Token fragt er höchstens einmal; das „erledigt" liegt im Store `pendingInvite`, nicht in der Instanz. Nach dem Abmelden führt der Redirect von `AuthGate` zum Login, und der dort neu gemountete Host öffnet die Registrierung. Ein eigenes Navigieren liefe gegen den Redirect (ADR-040).
7. **Der Link-Handler merkt nur den Token; `+native-intent.tsx` schreibt allein den Kaltstart um.** `redirectSystemPath` macht aus einem Einladungslink beim Kaltstart `/`, damit Expo Router nicht auf `+not-found` fällt. Bei laufender App gibt es `null` zurück, Expo Router navigiert dann nicht, und der Nutzer bleibt, wo er ist — auch mitten im Onboarding.
8. **Die Start-URL wird einmal pro JS-Laufzeit gelesen.** Das Root-Layout mountet beim Kaltstart zweimal, und `Linking.getInitialURL()` liefert jedem Mount denselben Link. Der zweite Mount merkte den Token neu, setzte damit „erledigt" zurück und öffnete die Registrierung ein zweites Mal; ein Auth-Link löste `verifyOtp` doppelt aus. Ein Modul-Flag in `deepLinkHandler.ts` verbraucht die Start-URL einmal. Den Token stattdessen idempotent zu merken, verböte „Link erneut öffnen, Dialog erneut".

### Consequences

- **Ohne Sitzung antwortet Postgres mit `42501` statt mit einer leeren Liste.** Heute ohne Wirkung, weil `AuthGate` die geschützten Screens ohne Sitzung abhängt; was ein künftiger Pfad ohne Sitzung sähe, beschreibt [ADR-059](#adr-059--stille-fehlschläge-in-hooks-und-formularen-aufgaben-formulare-sperren-beim-speichern-sitzungs-guard-über-enabled-0-zeilen-guard-beim-abhaken-2026-11-25).
- **Die Default-ACLs decken nur Tabellen, die `postgres` anlegt.** Supabase gibt `anon` über die Default-ACL von `supabase_admin` alle Rechte auf Tabellen, die diese Rolle in `public` anlegt; `postgres` ist kein Mitglied von `supabase_admin` und kann das nicht ändern. Hingenommen, weil Migrationen als `postgres` anlegen; eine Tabelle anderer Herkunft fiele im Abgleich über `supabase/parity.sql` auf, der die Tabellenrechte mitvergleicht.
- **Funktionsrechte bleiben, wie sie sind.** `execute` liegt per Default bei `PUBLIC`; das Inventar in `security.test.sql` meldet jedes `execute` für `anon`.
- **Ein abgebrochener Kontowechsel lässt den Token liegen.** Das nächste Konto ohne Familie auf diesem Gerät landet auf dem Einladungspfad, ein Familienkonto sieht den Dialog wieder. Auch nach Ablauf bleibt er liegen; Schritt 2 bietet dann nur den Beitritt an, der mit „Link abgelaufen" scheitert — diese Sackgasse gab es für jeden gemerkten Token schon vorher (TODO-Eintrag „Ein abgelaufener gemerkter Einladungstoken sperrt Schritt 2 auf den Beitritt"). Hingenommen, weil ein Aufräumen beim Verlassen des Login-Stapels mehr Verdrahtung wäre, als der Fall wert ist.

## ADR-054 — a11y nativ: `inlineRem: 16`, Inter auf allen Plattformen, `aria-*` statt `accessibilityState`, Gate-Deckfläche nativ (2026-11-04)

### Status

Accepted. Ersetzt in ADR-041 die Begründung von Decision 1 („NativeWind rechnet `rem` nativ mit 14 … 38,5 pt"), nicht die Entscheidung: Tippflächen über die Box, das Maß als Zahl. Ersetzt außerdem die ADR-041-Consequence „NativeWind rechnet `rem` nativ mit 14", in Decision 5 den Satz „Nativ rendert der Gate unverändert ein Fragment" und die Consequence, native Screenreader erreichten den Screen unter der Deckfläche (dort und in ADR-040). Setzt Roadmap 4.1 und den Branch „a11y nativ" um. Spec: [2026-11-04-a11y-nativ-design.md](./superpowers/specs/2026-11-04-a11y-nativ-design.md).

### Context

Sechs Einträge aus `docs/TODO.md`, die die Roadmap auf zwei Branches verteilt hatte: NativeWind rechnete `rem` nativ mit 14, Inter wurde nirgends geladen (nativ SF bzw. Roboto, Eingabefelder auf Web in der Serifenschrift des Browsers), Tippflächen hingen an `hitSlop`, `accessibilityState` kam auf Web nicht im DOM an, Eingabefelder waren für Screenreader unbeschriftet, und unter der Gate-Deckfläche blieb der Screen für native Screenreader erreichbar. Sven hat Vorher/Nachher-Screenshots mit `inlineRem: 16` im iOS-Simulator verglichen und sich für 16 entschieden („rechts wirkt angenehmer"; zu klein wirkte vorher nichts).

### Decisions

1. **`inlineRem: 16` in `metro.config.js`.** Nativ gilt `1rem = 16` wie im Web; jede rem-Klasse wächst nativ um ein Siebtel, Radien und Schriftgrößen (px-Tokens) bleiben. **Die Regel „Maß als Zahl" bleibt** mit neuer Begründung: `touchTarget.min` ist die eine Quelle für 44, und eine rem-Klasse hängt an einer Metro-Einstellung, die neben dem `Pressable` niemand sieht.
2. **Inter nativ eingebettet, im Web geladen, nie abgewartet.** Nativ legt der Config-Plugin von `expo-font` die Schnitte ins Binary, im Web lädt `useAppFonts` sie; wie ein Schnitt gewählt wird, steht in [architecture.md](./architecture.md#theme-system). Kein Gating: Ein Warten auf `loaded` ersetzte den Root-`<Stack>` (ADR-040), der statische Export bringt die Schrift ohnehin vor dem Hydrieren mit, und schlägt das Laden fehl, bleibt die Ausweichschrift. Inter kommt über `Text` und die Stellen, die an `Text` vorbei rendern, nicht über die Handoff-Token-Datei; die Schriftdateien kommen aus `@expo-google-fonts/inter`, nicht aus dem Repo.
3. **`aria-*` ersetzt `accessibilityState`, statt daneben zu stehen.** react-native-web 0.21 liest `aria-checked`, `aria-selected` und `aria-disabled`, aber nicht `accessibilityState`; React Native 0.88 führt `aria-*` in den nativen `accessibilityState` zusammen. Eine Prop wirkt so auf beiden Plattformen, zwei für denselben Zustand liefen auseinander. Wo `selected` an `button` stand, folgt die Rolle der Semantik: Einfachauswahl `radio`, Mehrfachauswahl `checkbox` mit `aria-checked`. **„Deaktiviert“ geht über die `disabled`-Prop des `Pressable`**: Dessen Web-Fassung setzt `aria-disabled` aus der eigenen Prop und überschreibt ein übergebenes; die Prop nimmt das Element zugleich aus der Tab-Reihenfolge.
4. **Zwei Lint-Selektoren halten das.** `no-restricted-syntax` verbietet die JSX-Attribute `accessibilityState` und `hitSlop`, in App- und Testcode, wie die Regel gegen `Alert.alert` (ADR-039). Als Objekt-Schlüssel, etwa in Navigator-Optionen, deckt sie beides bewusst nicht ab.
5. **Der Gate-Container steht auf allen Plattformen.** `GateFrame` ist nativ wie auf Web derselbe dauerhafte `View` (`flex: 1`), nie abhängig von `covered` ausgetauscht (ADR-040). Nativ trägt er `aria-hidden={covered}`, React Native macht daraus `accessibilityElementsHidden` bzw. `importantForAccessibility="no-hide-descendants"`. Web bleibt bei `inert` allein; `aria-hidden` über einem fokussierten Element löst dort Browserwarnungen aus.
6. **Eine Zeile mit Schalter ist ein Bedienelement.** Der Zeilen-`Pressable` trägt Rolle `switch`, `aria-checked` und den Zeilentext als Namen; der Schalter darin ist `DecorativeSwitch`, für Screenreader und Tab-Reihenfolge ausgeblendet und nicht antippbar. Sonst stünde ein zweiter, namenloser Tab-Stopp unter 44 in der Zeile. Eine gesperrte Zeile dimmt ihren Schalter über die Deckkraft, weil `disabled` ihn auf Web grau färbt.
7. **Die Tab-Leiste wächst nur so weit, dass jeder Tab 44 hoch ist.** React Navigation zählt den unteren Systemrand in die gesetzte Höhe hinein; mit den festen 72 des Designs blieben die Tabs nativ unter 44. `tabBarSize` nimmt das Maximum aus 72 und Polster plus `touchTarget.min` plus Systemrand; ohne Rand (Web) bleibt es bei 72. Der Mic-FAB rückt um dasselbe Stück nach oben (`fabBottom`); an seinem festen Abstand zum Bildschirmrand hätte er die gewachsene Leiste überlappt.
8. **Auswahlrollen nehmen auf Web die Leertaste.** react-native-web löst ein `Pressable` per Leertaste nur bei Rolle `button` aus, `radio`, `checkbox` und `switch` nur per Enter — mit den Rollen aus Decision 3 und 6 hätte die Leertaste nichts mehr gewählt. `SelectionPressable` ergänzt sie auf Web; ein dritter Lint-Selektor verlangt ihn für diese Rollen. Pfeiltasten innerhalb einer Radiogruppe sind neue Tastaturführung und stehen in [TODO.md](./TODO.md).

### Consequences

- **Web-Messungen gelten jetzt auch nativ**, solange rem-Klassen im Spiel sind.
- **Inter wirkt nativ erst nach Prebuild und neuem nativen Build.** Ein älterer Dev-Build zeigt weiter die Systemschrift. Systemoberflächen (nativer Datumswähler, `confirmDialog`) bleiben in der Systemschrift.
- **Wer an `Text` vorbei rendert, setzt `fontFamily.sans` selbst** — `TextInput`, das Web-`<input>`, `tabBarLabelStyle`, das Theme von `react-native-calendars`. Sonst fällt die Stelle in die Systemschrift.
- **Auf Geräten mit Systemrand sind Tab-Leiste und Mic-FAB höher als im Design.** Hingenommen, weil 44 Non-negotiable ist; ohne Systemrand bleibt die Design-Höhe.
- Nebenbei behoben, je mit Kommentar am Code: Feldbeschriftung über `accessibilityLabel` mit `aria-hidden` am sichtbaren Label, Icon-Glyphen ohne Ansage, Kopfzeilen-Labels über i18n.
- **Offen**, in [TODO.md](./TODO.md): Kalender-Tageszellen bei 320 pt schmaler als 44 („Boxen überlappen nie" geht vor), die Monatspfeile von `react-native-calendars` ohne Rolle, Tag-Pillen ohne Hinweis aufs Entfernen, dazu die Theming- und Ansage-Funde des Sichtlaufs außerhalb der sechs Punkte.

## ADR-055 — CI: `expo-doctor` als Warnung im `bundle`-Job, `ci.yml` liest den Bun-Cache nur (2026-11-09)

### Status

Accepted. Setzt Block 9 der Roadmap um und überträgt ADR-048 Decision 3 auf `ci.yml`.

### Context

- `expo-doctor` lief nur in `expo-sdk-sync.yml`, also nur bei SDK-Sprüngen. Der Native-Build zeigt, dass die App kompiliert, nicht, dass die Paketversionen der SDK-Vorgabe folgen. Bei der Umsetzung wich `main` bereits davon ab, nachdem eine Lockfile-Wartung `expo` angehoben hatte, und kein Check hatte es gezeigt.
- `ci.yml` stellte den Bun-Cache mit dem kombinierten `actions/cache` wieder her und speicherte ihn auch. Jeder PR, der `bun.lock` ändert, legte so einen Eintrag an, den kein anderer PR lesen kann.

### Decisions

1. **`expo-doctor` läuft im `bundle`-Job von `native-build.yml`**, nach den beiden nativen Exports, auf den dort schon installierten Abhängigkeiten. Damit läuft er auf jedem PR, auf `main` und im Wochenbuild.
2. **Ein Befund ist eine Warnung, kein Gate.** Der Step endet immer grün und setzt bei einem Befund eine `::warning::`-Annotation, die im Checks-Tab des PRs steht. Ein Zeitlimit von fünf Minuten im Step beendet einen hängenden Abruf, bevor der Job ins Joblimit läuft, und führt in dieselbe Warnung. Kein Gate, weil `expo-doctor` Expos API und das React Native Directory abfragt, deren Ausfall einen Required Check rot färben würde, und weil jede Lockfile-Wartung, die `expo` anhebt, die Vorgabe verschiebt und jeden folgenden PR rot färben würde, bis jemand nachzieht. Nicht `continue-on-error` allein wie im Sync-Workflow: Dort trägt ein PR-Kommentar das Ergebnis, hier stünde es nur im Log.
3. **`ci.yml` liest den Bun-Cache nur** (`actions/cache/restore`), mit Pfad und Schlüssel des `bundle`-Jobs, der ihn auf `main` schreibt.

### Consequences

- **Die Warnung hält niemanden auf.** Wer einen Renovate-PR von Hand mergt, sieht sie im Checks-Tab; die Abweichung behebt `bunx expo install --fix`, solange die Lockfile-Wartung SDK-Pakete nicht selbst nachzieht ([TODO.md](./TODO.md)).
- **`ci.yml` hängt an `native-build.yml`.** Ändert der `bundle`-Job Pfad oder Schlüssel, findet `ci.yml` keinen Cache mehr und installiert kalt: langsamer, nicht falsch. Kommentare an beiden Stellen nennen die Kopplung.
- **`bunx expo-doctor` ist nicht gepinnt**, wie im Sync-Workflow. Eine neue Version kann neue Prüfungen und damit neue Warnungen mitbringen.

## ADR-056 — Kalender-Korrekturen: Init-Guard in `typeLabelsForSlug`, Ladefenster der Kollisionsprüfung bis zum Monat des Endes (2026-11-12)

### Status

Accepted. Schließt 8.3 der Roadmap ab. Spec: [2026-11-12-kalender-korrekturen-design.md](./superpowers/specs/2026-11-12-kalender-korrekturen-design.md).

### Context

- `typeLabelsForSlug` fragt i18next ab. Vor `init()` liefert i18next 26 aus `t` und `getFixedT` einen leeren String und ignoriert den `defaultValue`. Unter `bun test` initialisiert niemand das globale i18next, also bekam jede Zeile ohne `label`-Objekt eine leere Bezeichnung, ohne dass ein Test sie las.
- `EventCreateScreen` prüfte Kollisionen auf `useFamilyEvents(startAt)`, dem Monat des Starts ±7 Tage. Ein Termin, der darüber hinausreicht, wurde nur im geladenen Ausschnitt geprüft.
- Der Kompositions-Test der Filterkette fehlte für Serien und die Scopes `forward` und `all`.

### Decisions

1. **`typeLabelsForSlug` hat einen Init-Guard.** Ist i18next nicht initialisiert, liefert die Funktion `{ de: slug, en: slug }`, den Wert, den der `defaultValue` bei fehlendem Key liefert. Kein `getFixedT`-Paar: Auch das fixierte `t` liest vor der Initialisierung nichts, es ersetzte nur die zwei `lng`-Optionen. Der Guard setzt an der Ursache an und ändert keinen Aufrufer. Er prüft auf „nicht wahr“, weil `isInitialized` vor `init()` `undefined` ist, nicht `false`.
2. **`useFamilyEvents(firstMonth, lastMonth = firstMonth)`** lädt von `startOfMonth(firstMonth)` − 7 Tage bis `endOfMonth(lastMonth)` + 7 Tage. `EventCreateScreen` übergibt Start und das spätere von Start und Ende, damit sich das Fenster bei ungültiger Eingabe nicht umkehrt. Monatsgrenzen statt der genauen Formular-Spanne, weil ein Termin im Monat seines Starts (der Normalfall) denselben Query-Key wie Kalender und Dashboard behält und deren Cache trifft, wie vor dieser Änderung; eine Spanne auf die Minute wäre bei jeder Uhrzeit-Änderung ein neuer Key. Kein eigener Hook, weil die Prüfung dieselbe Kette (Expansion, Overlay, Löschfilter, Ansichtsregel aus ADR-051) braucht und ein zweiter Hook sie kopieren müsste. Keine Obergrenze: `expandEvents` wächst linear mit dem Fenster, und mehrjährige Spannen legt niemand absichtlich an.
3. **Der Kompositions-Test** schickt eine wöchentliche Serie durch das echte `expandEvents` und `visibleOccurrences`, mit offenen Löschungen in allen drei Scopes und einer Exception, die eine Occurrence über die `forward`-Grenze verschiebt (der Fall aus [ADR-034](#adr-034--der-occurrence-schlüssel-occurrencekey-trennt-regel-datum-von-anzeigedatum-2026-09-14)). Er liegt neben der bestehenden Pipeline-Fixture in `optimisticEvents.test.ts`.

### Consequences

- **Die Warnung fehlt kurz beim Monatswechsel.** Wechselt das Formular in einen Monat, dessen Fenster noch nicht im Cache liegt, erscheint die Kollisionswarnung erst nach dem Laden. Scheitert das Laden, bleibt sie aus, auch für Konflikte im schon geladenen Startmonat. Hingenommen für einen Hinweis; `placeholderData` ginge für Kalender und Dashboard mit, die den Hook teilen.
- **Das längere Fenster ist eine weitere Range-Query** unter `calendarKeys.eventsRoot` und damit eine weitere Ansicht im Sinne von ADR-051; Realtime, Mutationen und Ansichtsregel greifen ohne Sonderfall.
- **Geprüft wird weiter nur die erste Occurrence einer neuen Serie.** Kollisionen der Folgetermine stehen als eigener Eintrag in [TODO.md](./TODO.md).
- **Unter `bun test` tragen Termine ohne Bezeichnung jetzt den Slug**, nicht mehr einen leeren String. Wer dort eine übersetzte Bezeichnung erwartet, braucht ein initialisiertes i18next (`*.jest.ts`).

## ADR-057 — Native-Build: Release statt Debug, Startcheck bis zum Login-Screen im Simulator und Emulator (2026-11-13)

### Status

Accepted. Ersetzt in [ADR-016](#adr-016--native-build-gate-auf-jedem-pr-auf-github-runnern-statt-eas-2026-08-14) die Wahl, Debug zu bauen (Decision 4: „weil Debug-Varianten JS gar nicht bundeln“), und in den Consequences den Satz „Was weiterhin ungeprüft bleibt: dass die App _startet_“ samt „dass ein Release-Build durchgeht“; ungeprüft bleiben das signierte Artefakt und echte Hardware. Ersetzt in [ADR-048](#adr-048--native-build-unveränderter-nativer-stand-wird-übersprungen-ios-nur-arm64-react-native-vorkompiliert-2026-10-28) Decision 4 die Aussage, jeder grüne Vollbuild schreibe die Marke. Setzt den Smoke-Start aus [Block 10 der Roadmap](./roadmap.md#block-10--große-migrationen) um. Spec: [2026-11-12-smoke-start-design.md](./superpowers/specs/2026-11-12-smoke-start-design.md).

### Context

- `native-build.yml` bewies „kompiliert“, nicht „startet“. Ein Absturz beim Start mit nativer Ursache (Native-Modul fehlt zur Laufzeit, Autolinking-Registrierung kaputt, Splash- oder Font-Ladepfad defekt) käme erst am Gerät heraus. Das Risiko sitzt bei Renovate-Updates und SDK-Sprüngen, wo sich native Pakete ändern; der Check ist Vorsorge, ein solcher Absturz ist bisher nicht passiert.
- Die Compile-Jobs bauten Debug, und Debug lädt das JS zur Laufzeit von Metro. Ein Metro-Prozess im Job wäre die größte Quelle für Fehlschläge gewesen.
- Die CI hat keine Supabase und keine Sitzung, `AuthGate` leitet deshalb verlässlich zum Login.
- Ein grundlos roter Check wiegt schwerer als ein durchgerutschter Absturz: Er erzieht zum „einfach neu starten“, auch beim echten Fehler.

### Decisions

1. **Release statt Debug, auf beiden Plattformen.** Release bündelt das JS ins Paket, der Job braucht kein Metro, und `__DEV__` ist `false`: Ein fataler JS-Fehler beim Start beendet die App, statt einen roten Fehlerbildschirm zu zeigen. Android signiert mit dem Debug-Keystore der Vorlage, iOS bleibt unsigniert für den Simulator; kein Secret, kein Konto. Weil die Compile-Jobs jetzt selbst bündeln, brauchen auch sie die Supabase-Platzhalter, sonst wirft der Client beim Start. Der Debug-Compile wird nicht mehr geprüft, Debug-only-Code kann unbemerkt brechen; hingenommen, weil Release die ausgelieferte Konfiguration ist.
2. **Maestro wartet auf die `testID` `login-screen`.** Eine Flow-Datei für beide Plattformen, das Warten und der Screenshot sind eingebaut, und derselbe Flow läuft lokal. Die Version ist samt Prüfsumme gepinnt, ohne Maestro Cloud und ohne Konto. Die `testID` statt des Texts, weil der Text an Gerätesprache und Copy hängt.
3. **Prüfumgebung und App werden getrennt gewertet.** Maestro installieren und Simulator oder Emulator booten gehört der Umgebung; scheitert ein Umgebungsschritt (nach seiner Wiederholung, wo es eine gibt) oder hängt er bis zum Step-Limit, endet der Job grün mit einer Warnung im Checks-Tab, wie `expo-doctor` ([ADR-055](#adr-055--ci-expo-doctor-als-warnung-im-bundle-job-ciyml-liest-den-bun-cache-nur-2026-11-09)). Ab dem Installieren der App zählt jeder Fehler gegen die App und färbt den Step `Startcheck verdict` rot, auch ein Maestro-Treiber, der sich nicht verbindet.
4. **Die Marke entsteht nur nach geprüftem Start.** Mit Marke übersprünge der nächste Lauf Compile und Startcheck, und ein ungeprüfter Stand gälte als gestartet; nach einer Umgebungswarnung baut und prüft der nächste Lauf deshalb erneut. Das Ergebnis steht zuerst auf `fail` und erst nach bestandenem Flow auf `ok`, damit ein Abbruch dazwischen weder als Erfolg noch als Umgebungsausfall zählt.
5. **Eine Wiederholung, und sie installiert die App neu.** Ein echter Startabsturz wiederholt sich, ein Aussetzer von Gerät oder Treiber meist nicht. Die Installation gehört zur Wiederholung, sonst wäre ein `adb`-Aussetzer beim Installieren rot. Ein Absturz, der nur manchmal auftritt, kann so durchrutschen; das nimmt die Maßgabe aus dem Context in Kauf.
6. **Die Wiederholung heilt keinen Gerätezustand, deshalb behandelt der Flow den ANR-Dialog des Launchers.** Direkt nach dem Boot kann der Pixel Launcher hängen, und sein Dialog liegt dann über der gerenderten App; er übersteht die Wiederholung, weil er zum Gerät gehört. Der Flow tippt „Wait“ nur, wenn der Titel des Systemdialogs wörtlich den Launcher nennt. Ein ANR der App trägt einen anderen Titel und bleibt rot. Ändern sich Launcher, Sprache oder Image, greift die Bedingung nicht mehr, und der Check wird sichtbar rot; einen Fehler verdeckt sie nie.
7. **Der Emulator bekommt 4 GB statt der automatisch gewählten 2,5 GB.** Eine Maßnahme auf eine einzelne Beobachtung: Einmal riss die `adb`-Verbindung ab, während der Speicher nach dem Boot knapp war. Dass das die Ursache war, ist nicht belegt; der Speicher kostet auf dem Runner nichts.

### Consequences

- **Die Marke heißt jetzt „gebaut und gestartet“.** Flow und Startcheck-Skript stehen im Schlüssel, ein PR, der nur sie ändert, prüft also neu. Die Änderung am Workflow hat alle Debug-Marken ungültig gemacht.
- **Die Required Checks heißen anders**, `Android (prebuild · assembleRelease · Startcheck)` und `iOS (prebuild · pod install · xcodebuild · Startcheck)`. Das Ruleset „main protection“ muss von Hand nachgezogen werden.
- **Ein Vollbuild dauert länger**, um Release-Compile, Boot und Flow. PRs, deren nativer Stand schon eine Marke hat, warten wie bisher; die Ausweichregel der Spec, den iOS-Startcheck von PRs zu nehmen, war nicht nötig.
- **Ein reiner JS-Startabsturz auf einem übersprungenen PR fällt nicht auf.** Dort entfallen Compile und Startcheck, und das native JS-Bundle prüft weiterhin nur der `bundle`-Job aus ADR-016 Decision 4.
- **Grenzen.** Erscheint der Launcher-Dialog erst, nachdem der Flow auf ihn geprüft hat, tippt ihn frühestens die Wiederholung weg; kommt er auch dort zu spät, wird der Check rot, mit Screenshot. Die Kurzdiagnose im Job-Log liest die Ausgabe von `maestro hierarchy` per Muster; ändert Maestro das Format, fehlt diese Zeile, das Artefakt bleibt vollständig.

## ADR-058 — Kalender: stille Fehler im Schreibpfad, Laden über `events_in_range`, Regel-Occurrence als Anker (2026-11-24)

### Status

Accepted. Schließt Schritt 1 der Roadmap ab. Löst die Aussage über das Ladefenster aus [ADR-035](#adr-035--der-override-vertrag-kandidaten-aus-event_exceptions-description-im-vertrag-2026-09-15) ab (Decision 1: „Die Sichtbarkeit endet am Fetch-Prädikat“). Spec: [2026-11-19-kalender-stille-fehler-design.md](./superpowers/specs/2026-11-19-kalender-stille-fehler-design.md).

### Context

Sechs Stellen des Kalenders verloren oder versteckten Daten, ohne dass es jemand merkte: der Forward-Split ließ die Erinnerungen der Serie zurück, eine per Override weit verschobene Occurrence lag außerhalb dessen, was die Abfrage lud, ein Override nur mit `start_at` wurde im Fenster strenger beurteilt als aufgelöst, eine verschobene Occurrence versteckte den Recurrence-Editor, das Bearbeiten warnte nicht vor Kollisionen, und die Datenbank nahm unbekannte Zeitzonen an, die der Client dann still als UTC las.

### Decisions

1. **Der Forward-Split kopiert die Erinnerungen.** `apply_event_change` legt für die abgespaltene Serie je Erinnerung der alten eine Zeile an (`offset_minutes`, `recipient_parent_id`); `sent_at` bleibt leer, die alte Serie behält ihre. Eine Kopie entsteht unter der neuen Event-Id, deshalb braucht sie keine Invalidierung (siehe Consequences).
2. **Geladen wird über die RPC `events_in_range`, nicht über zwei PostgREST-Filter.** Das Prädikat liegt in SQL, weil es in den JSON-Override schauen muss: Eine Zeile kommt mit, wenn ihr eigener Bereich das Fenster berührt oder das Override-Intervall einer `modified`-Exception das gepolsterte Fenster schneidet. `private.override_instant` castet sicher und liefert bei kaputtem Inhalt `null`, damit ein einziger schlechter Override nicht den ganzen Familienkalender am Laden scheitern lässt. Das Polster von einem Tag an beiden Grenzen deckt zweierlei ab: Fehlt `end_at` im Override, rechnet SQL mit Start plus der absoluten Dauer des Masters, die über eine Zeitumstellung bis zu eine Stunde kürzer ist als die Wandzeit-Dauer, die der Client erbt; und einen ISO-Wert ohne Offset liest SQL in der Sitzungszone (bei Supabase UTC), `overrideDate` in der Gerätezone, bis zu 14 Stunden daneben. Zu viel zu laden ist harmlos, `expandEvents` verwirft den Überschuss. Kein neuer Index.
3. **Ein Override ohne `end_at` erbt die Dauer der Serie.** `overrideWindowDurationMs` ([expand.ts](../features/calendar/expand.ts)) ist die Obergrenze für die Dauer, die ein Override ohne `end_at` erbt: das Maximum aus absoluter und Wandzeit-Dauer des Masters plus eine Zonenreserve (`MAX_ZONE_SHIFT_MS`); `overrideInterval` und die Vorprüfung in `expandEvents` rechnen mit derselben Zahl, sodass Fenster und aufgelöste Occurrence dieselbe Antwort geben.
4. **Zonen prüft ein Trigger, nicht ein `CHECK`.** Ein `CHECK` darf keine Subquery auf `pg_timezone_names` enthalten. Der Trigger `events_timezone_known` lässt die Offset-Form (`+00:00`) durch, weil `deviceTimeZone()` sie unter `TZ=GMT` legitim liefert, prüft bei `UPDATE` nur eine geänderte Zone, damit eine Altlast schreibbar bleibt, und wirft `23514`.
5. **Die Kollisionslogik steht einmal.** `findConflicts` ([eventConflicts.ts](../app-sections/event/eventConflicts.ts)) bedient Anlegen und Bearbeiten; beim Bearbeiten zählt die bearbeitete Occurrence nicht mit sich selbst, andere Occurrences derselben Serie schon. Geprüft wird die Spanne im Formular, nicht die nach dem Scope gespeicherte. Die Folgetermine einer Serie bleiben ungeprüft; beim Bearbeiten prüft die Funktion nur die bearbeitete Occurrence. Der Eintrag in TODO.md deckt Anlegen und Bearbeiten ab.
6. **Die Regel-Occurrence ist der Anker für alles, was die Serie betrifft.** `pickRuleOccurrence` ([eventWindow.ts](../features/calendar/eventWindow.ts)) liefert die Occurrence mit den Werten des Masters am Tag der geöffneten; `EventEditScreen` hält sie als `initial.ruleOccurrence` und `ruleAnchor`. Der Recurrence-Editor rechnet auf ihr, auch wenn die geöffnete per „Nur diesen“ verschoben ist. Beim Speichern gilt der Anker nur, solange das Datum im Formular unverändert ist.
7. **Unter „Alle“ gehen nur geänderte Felder in die Serie.** `seriesChanges` ([seriesChanges.ts](../app-sections/event/seriesChanges.ts)) vergleicht das Formular mit dem geöffneten Stand; unveränderte Felder behalten den Wert des Masters. Die Uhrzeit zählt als eine Einheit aus Start-Tageszeit und Dauer, eine reine Datumsänderung zählt nicht, und `anchorChangesToDate` ([recurrence.ts](../features/calendar/recurrence.ts)) verankert eine geänderte Zeit am Tag der Regel-Occurrence, außer sie fiele dort in die Lücke der Sommerzeit-Umstellung; dann gelten die Formularzeiten. Sonst trüge jede Änderung der Anzahl den Override (Titel, Ort, 18:00 am Dienstag) in die ganze Serie. Mit „Keine Wiederholung“ gelten die Formularzeiten wörtlich.

### Consequences

- **Dass eine Termin-Änderung `reminders` „nie betrifft“, gilt nicht mehr uneingeschränkt.** [ADR-030](#adr-030--live-sync-für-den-kalender-broadcast-from-database-ein-familien-topic-ein-mountpunkt-2026-09-02) (Decision 7) und die Kommentare in `realtimeKeys.ts` gehen davon aus, ein Event-Schreibpfad berühre `reminders` nicht. Der Forward-Split legt jetzt Zeilen an, aber unter der **neuen** Event-Id: Die `reminders`-Query dieser Id hat noch nie im Cache gestanden, also ist keine Invalidierung nötig. Die Aussage bleibt für bestehende Ids richtig.
- **„Keine Wiederholung“ auf einer verschobenen Occurrence ohne weitere Änderung** lässt den Einzeltermin am Regel-Tag mit dem Titel des Masters zurück (Mo 16 Uhr, nicht der verschobene Di 18 Uhr). Das ist gewollt: Ohne Änderung am Formular gibt es nichts, was vom Override übernommen würde.
- **Unter „Alle“ ohne Regeländerung bleibt die Exception der bearbeiteten Occurrence auf dem Server.** Nur eine Regeländerung löscht alle Exceptions der Serie (ADR-008, Decision 2). Eine Änderung am Master erreicht die verschobene Occurrence deshalb nur in den Feldern, die ihr Override nicht überschreibt.
- **Ein Master mit unbekannter Zone lässt sich nach der Zonenprüfung nicht vorwärts spalten.** Der Split-INSERT hat keine `OLD`-Zeile, der Trigger prüft die Zone der Kopie und wirft. Vor dem Ausrollen läuft deshalb eine lesende Prüfung der Live-Daten; null Zeilen machen den Fall unmöglich.
- **Ausrollreihenfolge: Split-Migration, Zonen-Trigger, `events_in_range`.** `events_in_range` muss live sein, bevor der Client ausgeliefert wird, denn der Client lädt nur noch darüber und hat keinen Rückfallweg.
- **Offen bleibt „Diesen und alle folgenden“ von einer verschobenen Occurrence:** Wo und mit welchen Werten die abgespaltene Serie beginnt, braucht ein eigenes Design (TODO.md).

## ADR-059 — Stille Fehlschläge in Hooks und Formularen: Aufgaben-Formulare sperren beim Speichern, Sitzungs-Guard über `enabled`, 0-Zeilen-Guard beim Abhaken (2026-11-25)

### Status

Accepted. Schließt Schritt 2 der Roadmap ab. Spec: [2026-11-25-stille-fehlschlaege-hooks-design.md](./superpowers/specs/2026-11-25-stille-fehlschlaege-hooks-design.md).

### Context

Dieselbe Fehlerklasse wie in [ADR-058](#adr-058--kalender-stille-fehler-im-schreibpfad-laden-über-events_in_range-regel-occurrence-als-anker-2026-11-24), diesmal außerhalb des Kalenders: Vier Stellen schwiegen oder fragten falsch. Das Abhaken einer fremdgelöschten Aufgabe „gelang“, weil PostgREST bei null getroffenen Zeilen `error: null` meldet. Während eines laufenden Speicherns fragten „Abbrechen“ und Wischen nach „Änderungen verwerfen?“, obwohl das Speichern durchlief, und das Formular blieb bis zur Antwort editierbar. Die Familien-Queries fragten ohne Sitzung anonym ab und bekämen `42501` — heute ohne Wirkung, weil `AuthGate` die Screens ohne Sitzung abhängt, aber jeder künftige Pfad ohne Sitzung stünde im Fehler. Die Prep-Karte des Dashboards verschwand, wenn das Neuladen der Aufgaben scheiterte, obwohl alte Daten da waren.

### Decisions

1. **Aufgaben-Formulare sperren bis zur Serverantwort.** `useDiscardGuard(dirty, saving)` hält den Screen auch ohne Änderungen fest, solange gespeichert wird; statt der Rückfrage passiert nichts. `TaskForm` sperrt Felder, Picker, Datum und Uhrzeit, „Abbrechen“ ist aus, die Tastatur schließt sich. So fehlt keine Eingabe im Request, und es gibt nichts zu verwerfen. Termin-Sheets sind nicht betroffen: Sie schließen seit [ADR-027](#adr-027--optimistische-kalender-updates-ein-occurrence-overlay-auf-der-anzeige-keine-cache-patches-2026-08-31) beim Tippen auf „Speichern“, der alte TODO-Eintrag nannte `EventEditScreen` aus der Zeit davor.
2. **Ein Fehler nach dem Verlassen kommt als Toast.** Wer das Formular während des Speicherns doch verlässt (Android-Wischen), sieht den Fehler nicht inline, sondern als Toast (`hw.create.error.saveFailed`, `hw.edit.error.saveFailed`). Der Erfolgs-Handler navigiert nur, solange der Screen steht. Die Ref `hasLeft` ersetzt `leftAfterConflict` und deckt beides ab; der Konfliktdialog öffnet auch nach dem Verlassen, damit eine Änderung nicht still verloren geht, navigiert dann aber nicht ein zweites Mal.
3. **Der Sitzungs-Guard hängt als `enabled` an der Query.** `useIsSignedIn()` ([features/auth/session.ts](../features/auth/session.ts)) liefert, ob eine Sitzung besteht; die Familien-Queries verunden es mit ihrem bisherigen `enabled`. Ohne Sitzung ruht die Query, statt `42501` zu holen, und läuft nach dem Wieder-Login an. Importiert wird aus `@/features/auth/session`, nicht aus dem Barrel, der unter `bun test` NativeWind nachzieht.
4. **Abhaken einer verschwundenen Aufgabe meldet `hw.notFound`.** Das Abhaken läuft als reine Funktion hinter `TaskOps` und liest beim Treffer null Zeilen nach: Ist die Aufgabe weg, wirft es `TaskGoneError`, ist sie da, `TaskForbiddenError`. Heute ist das nur ein Netz: SELECT- und UPDATE-Policy tragen denselben USING-Ausdruck, ein aus der Familie Entfernter sieht beim Abhaken `hw.notFound`. Ein Compare-and-Swap bekommt das Abhaken nicht.
5. **`prepPending` liest `hasData` auch für die Aufgaben.** `useFamilyTasks` meldet `hasData` wie `useFamilyEvents` ([ADR-051](#adr-051--kalender-cache-overlay-einträge-leben-bis-zur-bestätigten-serverprojektion-jeder-ansicht-2026-10-30) Decision 7); ein gescheitertes Neuladen lässt die Karte stehen.

### Consequences

- **Eine abgeschaltete Query hat `isLoading: false`.** Wer die Familien-Queries liest, darf „lädt nicht“ nicht als „hat geladen“ deuten; `hasData` und die Sitzung entscheiden. Ohne Sitzung ist heute kein Screen mit Familien-Queries gemountet ([ADR-040](#adr-040--web-eigenheiten-authgate-behält-den-root-navigator-mit-sitzung-das-web-datumsfeld-hält-den-zwischenstand-2026-10-01)); ein künftiger Pfad, der das ändert, sähe Leer- statt Ladezustände.
- **Android-Wischen geht während des Speicherns durch.** Das native Wegwischen lässt sich nicht sperren; dafür gibt es den Toast aus Decision 2. iOS federt zurück, Android-Zurück tut nichts.
- **Das Abhaken hat weiterhin kein Compare-and-Swap.** Wer gleichzeitig dieselbe Aufgabe abhakt, überschreibt den anderen; der Wert ist ein Schalter, kein Text, den man zusammenführen müsste.
- **Das jest-Setup meldet eine Test-Sitzung an.** Sonst ruhten alle Familien-Queries in den Komponententests. Eine Suite, die ohne Sitzung laufen muss, setzt `session: null` lokal.

### Rejected alternatives

- **B2: sofort schließen und im Hintergrund speichern.** Das Formular wäre weg, bevor der Server geantwortet hat; ein Fehler hätte keinen Ort mehr und der Nutzer verlöre seine Eingabe. B1 hält den Fehler beim Formular.
- **Nutzerbezogene Query-Keys.** Ein Key je Nutzer trennte die Caches, ließe aber die anonyme Abfrage ohne Sitzung bestehen. `enabled` verhindert sie an der Wurzel und ändert keinen Key.
- **Das Abhaken einer verschwundenen Aufgabe still als Erfolg behandeln.** Der Nutzer erführe nicht, dass seine Aktion nichts bewirkt hat; die Zeile verschwände erst mit dem nächsten Neuladen.

## ADR-060 — Datenbank-Hygiene: Grenzen für Name, Kürzel und Farbe, `updated_at`-Trigger, Fremdschlüssel- und Rezept-Indizes, Default-ACL für Funktionen und Sequenzen (2026-11-26)

### Status

Accepted. Schließt Schritt 3 der Roadmap ab. Spec: [2026-11-25-datenbank-hygiene-design.md](./superpowers/specs/2026-11-25-datenbank-hygiene-design.md).

### Context

Vier Lücken lagen in der Datenbank offen: Name, Kürzel und Farbe hatten serverseitig keine Grenzen, `updated_at` auf `families`, `parents` und `children` wurde nie fortgeschrieben, mehrere Fremdschlüssel und der Rezept-Query-Pfad hatten keinen Index, und neue Funktionen und Sequenzen bekamen `anon` über die Default-ACL von `postgres`. Eine Migration schließt alle vier; der Client begrenzt Namensfelder auf dieselbe Länge.

### Decisions

1. **Grenzen als validierte CHECK-Constraints.** Namen (`families_name_length`, `parents_name_length`, `children_name_length`): nicht leer und höchstens 50 Zeichen. Kürzel (`parents_short_length`): nicht leer und höchstens 3. Farbe (`parents_color_hex`, `children_color_hex`): Format `#RRGGBB`. Der Server zählt Code-Points (`char_length`), der Client mit `maxLength` UTF-16-Einheiten und ist damit nie großzügiger als der Server. `NAME_MAX_LENGTH` in [avatarColor.ts](../features/auth/avatarColor.ts) verweist auf die Migration. Das Minimum ist serverseitig ein nicht-leeres Zeichen; die Farbe wird als Format geprüft, nicht gegen die Palette.
2. **Leer heißt: nur Leerzeichen.** `btrim` entfernt ausschließlich Leerzeichen; ein Name aus Tabs oder Zeilenumbrüchen besteht die Prüfung. Das ist bewusst: Die Grenze soll leere und überlange Werte abfangen, nicht jede Form von Unsichtbarkeit.
3. **`updated_at` wird per Trigger gestempelt.** `families_set_updated_at`, `parents_set_updated_at` und `children_set_updated_at` rufen `public.set_updated_at()` vor jedem Update auf; ein vom Client mitgeschickter Wert wird überschrieben.
4. **Fremdschlüssel-Indizes nach der Regel des Advisors.** Jeder Fremdschlüssel in `public` ist von einem Index abgedeckt, Spalten in Fremdschlüssel-Reihenfolge. Die drei einspaltigen `events`-Indizes (`events_child_id_idx`, `events_parent_id_idx`, `events_created_by_idx`) sind durch zweispaltige ersetzt, weil sie nur eine Spalte ihres zweispaltigen Fremdschlüssels deckten. Teilindizes zählen in der Abdeckungsprüfung des pgTAP-Tests mit.
5. **Rezept-Query-Pfad mit Trigram-Ausdrucksindizes.** `title` ist `jsonb`, PostgREST erzeugt `title->>'de'`; die Indizes liegen deshalb auf genau diesen Ausdrücken (`recipes_title_de_trgm_idx`, `recipes_title_en_trgm_idx`), dazu `recipes_created_at_id_idx` für die Sortierung. `pg_trgm` liegt im Schema `extensions`.
6. **Default-ACL für Funktionen und Sequenzen, vier Anweisungen.** (1) `execute` für `PUBLIC` wird global entzogen: Das Recht stammt aus dem eingebauten globalen Default, `anon` ist Mitglied von `PUBLIC`, und ein Schema-Default kann zum globalen nur hinzufügen, nie abziehen. (2) `authenticated` und `service_role` bekommen zurück, was sie über `PUBLIC` hatten; ohne das liefen neue Funktionen nur für ihren Besitzer, und `pg_temp`-Helfer sowie Funktionen in `private` (RLS-Policies) scheiterten mit `42501`. (3) In `public` entfällt der Schema-Default, den Supabase ausdrücklich für `anon` setzt. (4) Dasselbe für Sequenzen, die keinen globalen `PUBLIC`-Default haben.
7. **Unbenutzte Indizes bleiben.** Der Advisor meldet sie bei der heutigen Datenmenge, aber „nie benutzt“ sagt bei so wenig Zeilen wenig; der offene Eintrag in [TODO.md](./TODO.md) hält das fest.

### Consequences

- **Der globale Entzug trifft jedes Mitglied von `PUBLIC`, nicht nur `anon`.** `supabase_auth_admin`, `storage_admin`, `realtime_admin` und `authenticator` verlieren `execute` auf künftige Funktionen von `postgres`. Ein künftiger Auth-Hook oder eine Trigger-Funktion auf `auth.*` oder `storage.*`, die eine neue Funktion aufruft, braucht ein ausdrückliches `grant`.
- **Getestet ist „neue Funktionen sind für `anon` nicht erreichbar“ in `public`, `private` und `pg_temp`, „neue Sequenzen“ in `public`.** Das Schema `storage` hat einen eigenen Schema-Default, der `anon` weiter bedient. Bestehende Objekte bleiben unberührt; für sie gelten weiter das Inventar in `security.test.sql` und der Entzug je Migration.
- **Ein Name aus Tabs besteht die Prüfung** (Decision 2). Wer das ändern will, braucht einen Regex statt `btrim`.
- **Ein Aufrufer, der die Grenze überschreitet, scheitert mit `23514`**, nicht still. Der Client ab diesem Stand ist nie großzügiger als der Server; treffen kann es fremde Aufrufer und ältere App-Stände ohne `maxLength`. Daten gehen dabei nicht verloren, das Speichern schlägt fehl.

### Rejected alternatives

- **Ein gemeinsamer Postgres-Typ (`domain`) für Namen.** Das Projekt nutzt keine Domains, die erzeugten TypeScript-Typen zeigen sie nicht, die RPC-Parameter blieben `text`; bei drei Spalten spart das zu wenig.
- **Aufteilen auf mehrere Branches.** Das hieße mehrere Live-Einspielungen für Änderungen, die sich nicht gegenseitig blockieren.
- **Constraints als `NOT VALID`.** Ungeprüfte Constraints sicherten nur neue Zeilen; die Grenzen sollen für jede Zeile gelten.
- **Die unbenutzten Indizes entfernen.** Bei so wenig Zeilen ist die Statistik wertlos; ein Index, der Löschen und Joins trägt, fiele ohne Last nicht auf.

## ADR-061 — Allergen-Urteil: Selbstbezeichnungen und Teilstücke, `allergens_classified_at` statt `'none'` (2026-11-26)

### Status

Accepted. Schließt Schritt 4 der Roadmap ab. Verfeinert Decision 5 von [ADR-014](#adr-014--allergen-filter-eu-14-vokabular-vierwertiges-urteil-regelwerk-als-geteiltes-ts-modul-2026-08-14) und löst die `'none'`-Ausnahme in Decision 3 sowie die Consequence „Ein geprüftes Rezept ohne Fund hat keine saubere Ausdrucksform“ dort ab. ADR-014 bleibt unverändert. Spec: [2026-11-26-allergen-urteil-design.md](./superpowers/specs/2026-11-26-allergen-urteil-design.md).

### Context

Zwei Lücken aus ADR-014 blieben offen. Der Negations-Guard räumte ein Vorkommen nur, wenn das Wort selbst verneint war: „glutenfreie Nudeln“ meldete weiter `gluten`, weil `nudeln` ein eigener Term ist und `gluten` das verneinte Allergen nur im Wort davor trägt. Und „geprüft, nichts gefunden“ ließ sich nur über den Platzhalter `'none'` in `contains_allergens` ausdrücken, der als „bekannter Code“ durchging, kein Allergen benannte und damit die Spalte für zwei Dinge zugleich benutzte.

### Decisions

1. **Selbstbezeichnungen räumen ihren Key ab.** `Term.self` in [terms.ts](../features/meals/allergens/terms.ts) markiert Begriffe, die das Allergen selbst benennen (`gluten`, `milch`, `nuss`), im Gegensatz zu Sorten und Begleitstoffen (`nudeln`, `butter`, `mandel`). Ein Key fällt aus einem Teilstück, wenn (1) ein verneinter Selbstbegriff am Wortanfang steht und (2) kein Selbstbegriff-Vorkommen unverneint ist. Zu (1): „haselnussfreie Mandelschokolade“ darf `nuss` in der Mitte von „haselnuss“ nicht als Selbstbegriff räumen lassen, sonst verlöre sie den Treffer auf `mandel`; ebenso „thunfischfreie Lachspasta“ den auf `lachs`. Zu (2): jede Stelle zählt, auch mitten im Wort, deshalb bleibt „Vollmilch, milchfrei“ bei `milk`. `laktose` ist keine Selbstbezeichnung von `milk`; die Unterscheidung aus ADR-014 Decision 5 bleibt.
2. **Teilstücke trennen an mehr als „oder“ und „und“.** `segments` in [classify.ts](../features/meals/allergens/classify.ts) zerlegt den Text an `/`, `&` und `+` und an den ganzen Wörtern aus `SEGMENT_WORDS` (oder/or, und/and, bzw, mit/with, in/im, wahlweise, alternativ/alternatively, ersatzweise, optional/optionally, statt, anstatt, anstelle, instead, ggf, evtl, eventuell, gegebenenfalls); jedes Teilstück wird einzeln bewertet, die Treffer werden vereinigt. Komma und Klammer trennen nicht: „Nudeln, glutenfrei“ ist eine Aussage über dieselbe Zutat. Ebenso „aus“: „Nudeln aus glutenfreiem Mehl“ beschreibt die Nudeln selbst. Ohne die Erweiterung verlören „Spaghetti, wahlweise glutenfrei“, „Nudeln mit glutenfreier Soße“, „Spaghetti in glutenfreier Brühe“ und „Weizenmehl + glutenfreies Mehl“ ihren Gluten-Treffer; die Regel zu erweitern war eine ausdrückliche Wahl vom 2026-11-26. Grundsatz bleibt „Im Zweifel bleibt der Treffer“. `alternative` und `ersatz` sind bewusst keine Trennwörter, weil sie Negationssuffixe sind: ein Trennwort darf nie selbst verneinen.
3. **„nicht“ und „not“ sperren das Abräumen im ganzen Text.** Steht das ganze Wort irgendwo im Zutatentext, räumt kein Teilstück ab. „Nudeln, nicht glutenfrei“ ist keine Entwarnung, und „Nudeln, glutenfrei oder nicht“ auch nicht, obwohl `oder` das „nicht“ in ein eigenes Teilstück trennt; dieser Fall hätte ein falsches `safe` ergeben. Preis: Ein beiläufiges „nicht“ wie in „glutenfreie Nudeln, nicht scharf“ zeigt Vorsicht statt Grün.
4. **Überlappende Selbstbegriffe blockieren nicht.** Ein Selbstbegriff, der in einem längeren steckt („soy“ in „soya“, „sesam“ in „sesame“), zählt nicht eigens. Sonst bliebe „soya-free chocolate“ bei `soy`, weil der Wortrest „a“ als unverneintes Vorkommen gälte.
5. **`allergens_classified_at` statt `'none'`.** `recipes.allergens_classified_at timestamptz`, nullable, ohne Default: Nur der Klassifizierer stempelt. Der Zeitstempel trägt „wurde geprüft“, `contains_allergens` nur noch „das wurde gefunden“. `JudgeableRecipe.allergens_classified_at` in [judge.ts](../features/meals/allergens/judge.ts) ist Pflichtfeld, nicht optional, damit kein Aufrufer das Feld vergisst und still „nie geprüft“ liest.
6. **Fail-closed.** `safe` verlangt `typeof allergens_classified_at === "string"`. Ein Client gegen eine Datenbank ohne die Spalte bekommt `undefined` und zeigt nie Grün, etwa ein Dev-Build gegen live vor der Migration. Ein unbekannter Code, auch das alte `'none'`, ergibt weiterhin `unverified`; `NO_ALLERGENS_CODE` entfällt.
7. **Rückfüllung mit `created_at`.** Die Migration [20261126134102_allergens_classified_at.sql](../supabase/migrations/20261126134102_allergens_classified_at.sql) stempelt Rezepte mit nicht leerem `contains_allergens` mit `created_at`; `now()` behauptete eine Prüfung zu einem Zeitpunkt, an dem sie nicht stattfand. Danach entfernt sie `'none'` aus den Arrays, in dieser Reihenfolge, weil erst der Stempel die Zeile als geprüft festhält. Idempotent; live eingespielt.

### Consequences

- **„nussfreie Mandelcreme“ verliert `nuts`.** Eine in sich widersprüchliche Zutat: `mandel` ist keine Selbstbezeichnung, die Verneinung von `nuss` räumt den Key ab. Das ist die unsichere Richtung (False Negative), als Preis von Decision 1 hingenommen, weil der Text selbst „nussfrei“ erklärt.
- **„gluten- und laktosefreie Nudeln“ behält `gluten`.** Der Text zerfällt an `und` in „gluten“ und „laktosefreie nudeln“, `gluten` steht ohne Verneinung. Das ist die sichere Richtung (False Positive).
- **Bekannte Grenzen, weil das Komma nicht trennt:** „Kartoffelpüree mit Butter, ohne Milch“, „Weizenmehl (Type 405), glutenfrei möglich“ und „Weizenmehl, z.B. auch glutenfrei“ räumen den Key ab, obwohl der Treffer bleiben müsste. Dasselbe gilt für Präpositionen außer „mit“ und „in“/„im“, etwa „Spaghetti auf glutenfreier Soße“. Die Fälle sind nicht getestet und bleiben so; sie benennen die Grenze der Teilstück-Regel.
- **Ältere App-Stände urteilen das frühere `'none'`-Rezept `unverified`.** Sie kennen den Code nicht mehr als verstanden und lesen die neue Spalte nicht. Das ist fail-closed und kostet nur einen Hinweis.
- **Die Edge Function muss stempeln und zurücksetzen.** Sie setzt `allergens_classified_at` beim Klassifizieren und setzt es zurück, sobald sich die Zutaten eines Rezepts ändern; offen in [TODO.md](./TODO.md).
- **Clients können den Stempel schreiben, wie sie vorher `'{none}'` schreiben konnten.** Die Insert-Policy auf `recipes` erlaubt jeder angemeldeten Familie ein globales Rezept (`created_by_family_id is null`), die Update-Policy ändert eigene private Rezepte; damit kann ein Client `allergens_classified_at` setzen und `safe` erzeugen. Das ist keine Regression. Die Abhilfe gehört zur Edge Function: Sobald sie den Stempel besitzt, verlieren Clients das Schreibrecht darauf.
- **Die Begriffslisten bleiben ein lebender Korpus** (ADR-014); Nachschärfen an echten gustar.io-Daten ist weiter offen.

## ADR-062 — Radiogruppen über `RadioGroup` mit einem Tab-Stopp und Pfeiltasten auf Web; Avatare ansagbar als Standard (2026-11-30)

### Status

Accepted. Schließt Schritt 6 der Roadmap ab. Ergänzt [ADR-054](#adr-054--a11y-nativ-inlinerem-16-inter-auf-allen-plattformen-aria--statt-accessibilitystate-gate-deckfläche-nativ-2026-11-04) (`SelectionPressable`, `aria-*`), ersetzt nichts davon. Spec: [2026-11-30-a11y-theming-design.md](./superpowers/specs/2026-11-30-a11y-theming-design.md).

### Context

Auf Web war jede Option einer Radiogruppe ein eigener Tab-Stopp, und Pfeiltasten taten nichts. Das ARIA-Muster für Radiogruppen verlangt einen Tab-Stopp je Gruppe und Pfeiltasten zum Wechseln. Die App hat neun Gruppen, jede mit eigenem Optionslayout: Chips, Farbfelder, Avatare, Listenzeilen. Unabhängig davon stand das Initialen-Kürzel eines Avatars in der Ansage ganzer Zeilen („SV, Sven“).

### Decisions

1. **`RadioGroup` stellt einen Kontext, die Optionen bleiben, wie sie sind.** [RadioGroup.tsx](../app-sections/shared/RadioGroup.tsx) rendert die Hülle mit Rolle `radiogroup`; ein `SelectionPressable` mit Rolle `radio` darin meldet sich an und bekommt von der Gruppe Tab-Stopp und Tastensteuerung. Verworfen: die Tastenlogik in jeder Gruppe (neunmal derselbe Code) und eine `RadioGroup`, die ihre Optionen aus `options`/`renderOption` selbst rendert (alle neun Optionslayouts hätten umgeschrieben werden müssen).
2. **Nur auf Web.** Nativ führen VoiceOver und TalkBack selbst durch die Gruppe; dort setzt die Gruppe weder `tabIndex` noch einen Tastatur-Handler.
3. **Tab-Stopp ist die gewählte Option, die nicht deaktiviert ist; gibt es keine, die erste freie.** Ein Pfeil setzt Fokus und Auswahl, läuft am Ende um, überspringt deaktivierte Optionen und verhindert das Scrollen der Seite; nur ein Pfeil ohne Modifikatortaste (Alt, Strg, Cmd, Umschalt) wirkt, damit Browser-Kürzel wie Alt+Links weiter gelten. Leertaste und Enter bleiben, wie sie waren.
4. **Die Reihenfolge folgt dem DOM, nicht der Anmeldung.** Eine später eingehängte Option meldet sich zuletzt an, steht aber womöglich vorn; die Gruppe sortiert deshalb nach `compareDocumentPosition`. Unter Jest fehlt die Methode, dort gilt die Anmeldereihenfolge.
5. **Eine ESLint-Regel meldet die Rolle `radiogroup` außerhalb von `RadioGroup`.** Ohne sie fiele eine neue Gruppe still auf eine Gruppe ohne Pfeiltasten zurück, nach dem Vorbild der `SelectionPressable`-Regel aus ADR-054.
6. **Ein Avatar sagt standardmäßig den vollen Namen an, `decorative` lässt ihn schweigen.** `decorative` setzt, wer den Namen schon daneben zeigt oder im Label des umgebenden Bedienelements trägt. Andersherum (stumm als Standard) verschwiege eine neue Verwendung ohne Namen daneben die Person; eine doppelte Ansage schadet weniger als eine fehlende.

### Consequences

- **Native Radiogruppen bleiben unverändert.** Pfeiltasten und ein einziger Tab-Stopp gelten nur auf Web.
- **Wer `decorative` vergisst, erzeugt eine doppelte Ansage, keine fehlende.** Keine Regel erzwingt die Prop.
- **Die Auswahl einer Kalender-Tageszelle hören Web-Screenreader nicht.** Sie trägt `aria-selected` an Rolle `button`; der Browser wertet das dort nicht aus, VoiceOver und TalkBack sagen „ausgewählt“. Die Alternativen hätten neue Copy („ausgewählt“ im Label) oder eine Radiogruppe mit 42 Tagen gebraucht.
- **Statusleiste und die neuen Ansagen sind nur unter Jest und auf Web geprüft.** Der Gerätelauf steht in [TODO.md](./TODO.md) und gehört zu Roadmap-Schritt 10.

## ADR-063 — Serienänderungen optimistisch: die Masterzeile vorausrechnen und ersetzen (2026-11-30)

### Status

Accepted. Schließt Roadmap-Schritt 7 („Kalender-Komfort“) ab. Löst [ADR-027](#adr-027--optimistische-kalender-updates-ein-occurrence-overlay-auf-der-anzeige-keine-cache-patches-2026-08-31) an zwei Grenzen ab: Regeländerungen und die bearbeitete verschobene Occurrence waren dort ausgenommen. [ADR-026](#adr-026--rückgängig-nach-dem-löschen-verzögern-statt-wiederherstellen-2026-08-31) (Löschen gewinnt) und [ADR-051](#adr-051--kalender-cache-overlay-einträge-leben-bis-zur-bestätigten-serverprojektion-jeder-ansicht-2026-10-30) (Lebensdauer der Einträge) gelten unverändert. Spec: [2026-11-30-kalender-komfort-design.md](./superpowers/specs/2026-11-30-kalender-komfort-design.md).

### Context

Der Occurrence-Patch aus ADR-027 kann zwei Dinge nicht zeigen. Eine geänderte Regel verschiebt die Occurrences selbst, und unter „Alle“ trifft der Patch die bearbeitete verschobene Occurrence mit Master-Werten, bis der Refetch den Override zurückbringt. In beiden Fällen sah der Nutzer kurz den alten Stand seiner gerade gespeicherten Änderung. ADR-027 Decision 1 hatte einen Patch auf Master-Ebene verworfen, weil er `applyEditScope` im Client hätte nachbauen müssen.

### Decisions

1. **Die Masterzeile wird über dieselben aufgezeichneten Schritte vorausgerechnet.** `projectSeries` in [seriesProjection.ts](../features/calendar/seriesProjection.ts) führt `applyEditScope` gegen den aufzeichnenden `createRecordingEventOps` aus und wendet die gesammelten Schritte auf eine Kopie der Masterzeile an. Anker, Regelvergleich und das Löschen der Exceptions kommen aus derselben Rechnung wie das Schreiben; nachgebaut wird nichts, der Einwand aus ADR-027 trifft nicht mehr zu.
2. **Eine neue Eintragsart `series` ersetzt, statt zu patchen.** Wo ein gültiger Eintrag gilt, ersetzt `expand([row])` alle Occurrences seiner `eventId` in `visibleOccurrences`, die Overlay-Zeilen eines Creates mit dieser `serverId` eingeschlossen. Die Zeile durchläuft dasselbe `expandEvents` wie Serverdaten, samt den Exceptions, die nach dem Speichern noch stehen.
3. **Die Store-Reihenfolge entscheidet.** Ein Update derselben Id, das vor dem `series`-Eintrag steht, patcht nicht mehr, denn die Serie ist danach neu gerechnet; ein Update danach patcht wie gewohnt. Gilt mehr als ein `series`-Eintrag, zählt der letzte.
4. **Rückfall auf den bisherigen Weg.** `useUpdateEvent` legt keinen `series`-Eintrag an, wenn die Masterzeile nicht im Cache liegt, ihre Version nicht zur Basis des Formulars passt oder die Schritte einen anderen Schritt als `update_master` und `delete_all_exceptions` enthalten (`projectSeriesRow` ergibt dann `null`). Dann gilt der Patch aus ADR-027, und ohne `canApplyOptimistically` gar kein Eintrag.

### Consequences

- **Der Konfliktpfad rechnet nur auf frischem Master voraus.** `err.row` schreibt niemand nach `calendarKeys.one`; hat der Refetch (Realtime oder `confirmEventSave`) den Master dort noch nicht erneuert, passt seine Version nicht zu `theirs.version`, und die Versionsprüfung aus Decision 4 fällt auf den Patch zurück.
- **„Diesen und alle folgenden“ bleibt beim Patch.** Es spaltet die Serie in zwei Zeilen; eine Zeile, die das nur halb abbildete, zeigte etwas, das der Server nicht schreibt.
- **Ein spät bestätigter Eintrag kann ein neueres Update verdecken.** Meldet der Server den Erfolg erst nach dem Watchdog, legt `confirm` den Eintrag am Ende des Stores neu an; steht er dann hinter einem Update derselben Serie, das tatsächlich später kam, patcht dieses nach Decision 3 nicht, bis die bestätigte Serverprojektion beide Einträge abräumt. Der Refetch heilt das.

## ADR-064 — „+X weitere“ klappt in der Karte auf, statt in einen Tab zu führen (2026-11-30)

### Status

Accepted. Löst [ADR-019](#adr-019--morgen-vorbereiten-zeigt-aufgaben-und-termine-von-morgen-nicht-abgeleitete-handlungen-2026-08-25) Decision 5 ab, soweit sie die Overflow-Zeile betrifft; die Zeilen selbst führen weiter ins Detail. Spec: [2026-11-30-kalender-komfort-design.md](./superpowers/specs/2026-11-30-kalender-komfort-design.md), §5.

### Context

Der verborgene Rest der „Morgen vorbereiten“-Karte mischt Aufgaben und Termine, und ein Zieltab zeigt nur eine der beiden Arten. ADR-019 wählte den Aufgaben-Tab, sobald im Rest eine Aufgabe steckt, sonst den Kalender; bei gemischtem Rest blieb damit eine Hälfte hinter dem falschen Tab. Ein Ziel, das beides zeigt, gibt es nicht: Weder der Kalender noch der Aufgaben-Tab nimmt ein Datum entgegen.

### Decisions

1. **Die Overflow-Zeile klappt die Karte auf.** Sie hebt das Limit von drei Zeilen für die Karte auf; `overflowTarget` und `PrepOverflowTarget` entfallen. Alle Zeilen stehen dort, wo der Nutzer schon ist.
2. **Der Fokus wandert auf den ersten neu sichtbaren Eintrag.** Die gedrückte Zeile verschwindet beim Aufklappen; ohne Umzug fiele der Tastatur- und Screenreader-Fokus ins Leere.
3. **Die Karte klappt beim Tabwechsel wieder zu, nicht beim Öffnen einer Zeile** (`blur`-Listener in [DashboardScreen.tsx](<../app-sections/(tabs)/dashboard/DashboardScreen.tsx>)). Expo Router hält besuchte Tabs montiert; ohne das käme das Dashboard nach einem Abstecher aufgeklappt zurück. Ein Detail (`/task/edit/[id]`, `/event/[id]`) legt sich über die Tabs und entzieht dem Dashboard ebenfalls den Fokus; der Listener klappt nur zu, wenn der Tab-Zustand einen anderen Tab als aktiv zeigt. Wer eine Zeile öffnet und zurückkommt, findet die Karte offen.

### Consequences

- **Es gibt kein Zurückklappen auf der Karte.** Das Zuklappen geschieht über den Tabwechsel; eine eigene Zeile dafür war nicht verlangt.

## ADR-065 — Live-Sync für Essensplan und Aufgaben: eigene Mutationen halten das Nachladen zurück (2026-12-01)

### Status

Accepted. Ergänzt [ADR-030](#adr-030--live-sync-für-den-kalender-broadcast-from-database-ein-familien-topic-ein-mountpunkt-2026-09-02): Decision 6 („kein Sonderfall“) gilt weiter für Overlays, für Cache-Patches gelten Decision 1 bis 3 hier. Löst die Folgerung „Aufgaben haben keine Realtime-Schicht“ aus [ADR-031](#adr-031--conflict-detection-updated_at-beleben-dreiwertig-vergleichen-ein-dialog-im-root-layout-2026-09-04) ab und die Folgerung „ein Live-Sync des Essensplans fehlt“ aus [ADR-043](#adr-043--essen-einplanen-schutz-über-die-gesehene-recipe_id-cache-patch-statt-overlay-ein-gemeinsamer-einplan-ablauf-2026-10-21). Schließt Roadmap-Schritt 8 ab. Spec: [2026-12-01-live-sync-essen-aufgaben-design.md](./superpowers/specs/2026-12-01-live-sync-essen-aufgaben-design.md).

### Context

ADR-030 hatte das Familien-Topic für Aufgaben und Essen vorgesehen: ein Trigger, eine Zeile im Mapper. Offen war, wie ein eingehendes Nachladen mit der sofortigen Anzeige eigener Schreibvorgänge zusammenspielt. Der Kalender legt ein Overlay hinter die Query (ADR-027), dort stört ein Nachladen nichts. Essen und Aufgaben patchen dagegen den Query-Cache; ein Nachladen mitten im Schreibvorgang überschreibt den Patch mit dem Serverstand ohne die eigene Änderung. Beim gleichzeitigen Abhaken zu zweit, dem häufigsten gleichzeitigen Schreibvorgang der App, verschwände der eigene Haken kurz wieder. Die Aufgaben kamen auf Svens Wunsch in denselben Branch.

### Decisions

1. **Zurückhalten statt Flackern hinnehmen oder umbauen.** Verworfen: das Flackern wie im Kalender hinnehmen (trifft den häufigsten Fall) und Essen und Aufgaben auf Overlays umbauen (zwei Schreibpfade gegen Entscheidungen aus Block 6, zu groß für diesen Branch). Gewählt: Die Sync-Schicht fragt vor dem Invalidieren, ob eine eigene Mutation mit passendem `mutationKey` läuft.
2. **Zurückstellen statt verwerfen, ohne Obergrenze.** Das `onSettled`-Nachladen der eigenen Mutation reicht nicht: Sein `select` kann vor dem Commit der fremden Änderung gelaufen sein, deren Broadcast dann währenddessen ankommt; verworfen bliebe sie bis zum nächsten Laden unsichtbar. Zurückgestellt kostet es höchstens ein Nachladen. Das gilt, solange die Mutation läuft, auch pausiert (auf Web pausiert TanStack Schreibvorgänge offline): Erst muss der gepufferte Schreibvorgang beim Server sein, sonst überschreibt das Nachladen seine Anzeige. Eine Frist brächte das Flackern zurück. Es gilt für das Sammelfenster wie für das Nachladen nach dem Wiederverbinden.
3. **Die `mutationKey`-Regel: Wer eine Familien-Query per Cache-Patch ändert, trägt deren Wurzel als `mutationKey`.** Alle Schreib-Hooks in `features/meals/useMealMutations.ts` und `features/tasks/mutations.ts` tragen sie, auch `useCreateTask`, das nicht patcht: eine Regel ohne Ausnahme ist leichter zu halten. TanStack vergleicht per Präfix in einer Richtung, der Invalidierungsschlüssel ist der Filter und muss Präfix des `mutationKey` sein. Darum trägt jeder Hook genau die Wurzel, die der Mapper liefert, oder einen längeren Schlüssel darunter. Kalender-Mutationen haben keinen `mutationKey` und werden nie zurückgehalten; am Kalender ändert sich nichts. Die Sync-Schicht bleibt generisch und kennt keine Features.
4. **Die Rückstellung ist eine reine Funktion plus ein Neustellen des Sammelfensters.** `splitByPendingMutations` in `features/realtime/coalesce.ts` teilt die Schlüssel mit `isMutating` als Parameter. `useFamilyRealtime` hält Zurückgestelltes in einer Ref neben dem Puffer und stellt das Fenster neu, statt den `MutationCache` zu abonnieren. Das Nachfragen läuft nur, solange eine eigene Mutation läuft.
5. **Wurzel statt Woche.** `mealPlanInvalidationKeys` invalidiert `mealKeys.plansRoot`, nicht die eine Woche. Aktive Wochen laden neu, inaktive werden nur als veraltet markiert, und der Mapper muss kein Datum in eine Wochen-Kennung umrechnen. `taskInvalidationKeys` invalidiert `taskKeys.familyRoot`, nicht `taskKeys.all`: `types` ist eine Nachschlagetabelle (Begründung wie ADR-030 Decision 7). Das Nachladen nach dem Wiederverbinden nimmt beide Wurzeln dazu.
6. **Der Trigger verzweigt weiter erst nach Tabelle, dann nach `TG_OP`** (ADR-030 Decision 4). `events`, `meal_plan_entries` und `tasks` tragen `family_id` selbst und teilen sich einen Zweig. `event_exceptions` bekommt seinen Lookup ausdrücklich über `elsif TG_TABLE_NAME = 'event_exceptions'`: Das bisherige `else` hätte jede neue Tabelle als Exception behandelt und auf `NEW.event_id` zugegriffen. Eine unbekannte Tabelle läuft über `fid is null` ohne Broadcast aus. Attribute und Rechte von `public.broadcast_family_change()` bleiben (`security definer`, leerer `search_path`, kein `execute` für `anon`/`authenticated`).
7. **`updateTask` wirft `TaskGoneError`, und `TaskEditScreen` prüft beim Speichern und Löschen den eingefrorenen `baseTask`.** Live-Sync macht „Aufgabe fremd gelöscht, während das Formular offen ist“ alltäglich. Die Wächter prüften die lebende Zeile, die das Live-Update aus dem Cache nimmt; Speichern tat dann stumm nichts. Jetzt geht das Speichern zum Server, `updateTask` wirft `TaskGoneError` statt eines schlichten `Error`, und `mapTaskError` zeigt `hw.notFound` („Aufgabe nicht gefunden“) statt „Etwas ist schiefgelaufen“. Neue Copy ist nicht nötig. Das Essen braucht es nicht: `replaceMeal` fängt „Eintrag weg“ über `planIfGone` ab.
8. **Kein `<SyncNotice />` auf Essen und Aufgaben.** `docs/COPY.md` nennt `sync.*` nur für Kalender und Dashboard (die Keys sind seit ADR-030 Decision 15 familienweit benannt). Ob die beiden Tabs den Hinweis bekommen, entscheidet der Designer; der Eintrag steht in [TODO.md](./TODO.md).
9. **Keine Echo-Unterdrückung, keine weiteren Tabellen.** Der eigene Schreibvorgang kommt als Broadcast zurück und löst ein zusätzliches Nachladen aus (ADR-030 Decision 6). `reminders`, `children`, `recipes` und `task_types` bekommen keinen Trigger.
10. **`taskKeys` zieht nach `features/tasks/keys.ts` um** (rein, ohne Importe); `queries.ts` importiert und re-exportiert es. `features/tasks/queries.ts` lädt das `@/features/auth`-Barrel, das unter `bun test` NativeWind abstürzen lässt, und `features/realtime/*.test.ts` müssen ohne NativeWind laden (ADR-030 Decision 14). `dispatch.ts` importiert deshalb `taskKeys` über den Modulpfad.

### Consequences

- **Eine fremde Änderung kommt einen Augenblick später, geht aber nicht verloren.** Läuft eine eigene Mutation lange oder hängt sie pausiert, erscheint die fremde Änderung erst danach. Das ist der Preis dafür, dass der eigene Haken nicht verschwindet.
- **Ein neuer Schreib-Hook auf Essen oder Aufgaben ohne `mutationKey` fällt nicht auf.** Er verliert nur den Schutz: Ein Live-Update kann seine Anzeige kurz überschreiben. Die Regel steht in [CLAUDE.md](../CLAUDE.md) und in `.coderabbit.yaml`; keine Lint-Regel erzwingt sie.
- **Der Mapper-Schlüssel und der `mutationKey` müssen in Präfix-Richtung zusammenpassen.** Ein Mapper, der einen engeren Schlüssel als die Wurzel der Mutation liefert, würde nie zurückgehalten.
- **`features/meals/realtimeKeys.ts` importiert `mealKeys` aus `./queries`.** Das hält nur, solange `meals/queries.ts` kein Auth-Barrel lädt; sonst scheitert `dispatch.test.ts` unter `bun test`. Wer dort einen Import ergänzt, zieht `mealKeys` nach dem Vorbild von `tasks/keys.ts` in eine eigene Datei.
- **Eigene schnelle Schreibvorgänge hintereinander können weiter flackern.** Das `onSettled` der ersten Mutation lädt neu, während die zweite läuft; das war schon vor dem Live-Sync so und ist kein Gegenstand dieses ADR. Die `mutationKey`s machen den Fix später zu einer Bedingung je Hook ([TODO.md](./TODO.md)).
- **Jede Essens- und Aufgaben-Mutation schreibt jetzt zusätzlich eine Zeile in `realtime.messages`** — derselbe Preis wie für Termine (ADR-030, Consequences). Auch das Ereignisvolumen, das jeden Client erreicht und im Mapper weggefiltert wird, wächst mit den beiden Tabellen.

## ADR-066 — Werkzeug und Renovate: feste Testzone, ehrliche Index-Typen, drei Tage Mindestalter, Nachladen durch die letzte Mutation (2026-12-02)

### Status

Accepted. Löst die Folgerung „Eigene schnelle Schreibvorgänge hintereinander können weiter flackern“ aus [ADR-065](#adr-065--live-sync-für-essensplan-und-aufgaben-eigene-mutationen-halten-das-nachladen-zurück-2026-12-01) ab. Ergänzt [ADR-047](#adr-047--expo-sdk-58-der-sync-hebt-das-jest-preset-mit-die-tab-szene-liest-den-navigationszustand-die-ci-nach-dem-sync-wartet-auf-freigabe-2026-10-27): Der Expo-Sync läuft auch auf der Lockfile-Wartung. Ergänzt [ADR-057](#adr-057--native-build-release-statt-debug-startcheck-bis-zum-login-screen-im-simulator-und-emulator-2026-11-13) um einen Update-Pfad für den Maestro-Pin. Schließt Roadmap-Schritt 9 ab. Spec: [2026-12-02-werkzeug-renovate-design.md](./superpowers/specs/2026-12-02-werkzeug-renovate-design.md).

### Context

Neun Einträge aus `docs/TODO.md`, die das Werkzeug betreffen, nicht die App. Gemeinsam ist ihnen, dass ein Werkzeug einen Fehler still durchließ: Die Tests hingen an der Zone der Shell, der Linter sah tote Null-Prüfungen nicht, Bun installierte Pakete am Tag ihrer Veröffentlichung, und Renovate kannte den Maestro-Pin des Startchecks nicht. Dazu kam ein sichtbarer Fehler, das Haken-Flackern, der an derselben Mechanik hängt wie ADR-065.

### Decisions

1. **Beide Test-Runner laufen fest in `Europe/Berlin`.** `bun.test.preload.ts` und `jest.config.js` setzen `TZ`, je ein Wächtertest (`testing/timeZone.test.ts`, `testing/timeZone.jest.ts`) prüft den Versatz im Winter und im Sommer. Berlin statt UTC, weil UTC ohne Versatz und Sommerzeit genau die Verwechslung von lokaler und UTC-Zeit verdeckt. Verworfen: die Tests zonenunabhängig umschreiben, das kostet viel und schützt vor wenig. Vor dem Festlegen ist jeder Fehlschlag unter `Pacific/Auckland` und `Asia/Bangkok` eingeordnet worden: Alle waren Testannahmen, kein Produktfehler. `occurrenceDate` und der Zeitwähler rechnen absichtlich in der Leserzone ([ADR-034](#adr-034--der-occurrence-schlüssel-occurrencekey-trennt-regel-datum-von-anzeigedatum-2026-09-14)), die Fixtures setzen einen Leser nahe Berlin voraus.
2. **`noUncheckedIndexedAccess` und `@typescript-eslint/no-unnecessary-condition` kommen zusammen** (Sven). Ohne das Flag riete die Regel bei `arr[i]` dazu, eine nötige Prüfung zu löschen. Konventionen: In Tests steht `!` am Zugriff, ohne Helfer. Im Produktionscode bekommt ein `!` einen Kommentar, der die Invariante nennt; kann der Fall eintreten, wird geprüft. Eine Prüfung gegen Daten von außen (Netz, Storage, Route-Parameter, Geräte-APIs) bleibt, auch wenn der Typ sie für unnötig hält; dann wird der Typ korrigiert. Für Listen-Abfragen heißt das `RowsResponse<T>` aus `features/supabase/rows.ts`: postgrest-js liefert ohne Body `data: null` ohne Fehler, die `data ?? []` sind also nicht tot.
3. **Nur die zuletzt fertige Mutation einer Wurzel lädt nach.** `invalidateTasks` und `invalidatePlans` überspringen das Nachladen, solange außer der eigenen noch eine Mutation mit `taskKeys.familyRoot` bzw. `mealKeys.plansRoot` läuft. Die Schwelle ist `isMutating > 1`, weil das `onSettled` der Optionen vor dem Statuswechsel läuft. Das stützt sich auf die `mutationKey`-Regel aus ADR-065 und gilt für Aufgaben und Essen gleich.
4. **Bun löst keine Version auf, die jünger als drei Tage ist.** `bunfig.toml` setzt `install.minimumReleaseAge = 259200` (Sekunden), so lang wie Renovates Vorgabe aus `config:best-practices`. Renovates eigenes `minimumReleaseAge` greift bei der Lockfile-Wartung nicht, und der gehosteten App lassen sich keine Bun-Flags mitgeben; `bunfig.toml` liest Bun bei jedem Install. Gesperrte Versionen in `bun.lock` bleiben unberührt.
5. **Der Expo-Sync läuft auch auf Renovates Lockfile-Wartung** (Sven). Hebt die Wartung `expo` innerhalb seiner Range, kann ein neueres Patch eines exakt gepinnten SDK-Pakets nötig werden, das Renovate unter `in-range-only` nie hebt. Erkannt wird der PR am Label `lockfile-maintenance`, das `.github/renovate.json5` der Wartung gibt; die übrigen Bedingungen (Autor `renovate[bot]`, Branch aus diesem Repo) bleiben. Der Sync pusht nur bei Abweichung.
6. **Die Umgehung des Mindestalters gilt nur beim SDK-Sprung** (Sven). `--minimum-release-age 0` in `expo install --fix` und beim Angleich von `@react-native/jest-preset` greift nur mit dem Label `expo-sdk`, wo Expo die Versionen für das neue SDK vorgibt. Auf der Lockfile-Wartung bleibt die Grenze: Die Umgehung wirkt auch transitiv, und der Job hält `contents: write`. Verworfen: die Umgehung auf beiden PRs, damit liefe wöchentlich ungeprüft junger Paketcode im Job mit Schreib-Token.
7. **Der Maestro-Pin steigt über einen Regex-Manager.** `scripts/startcheck.sh` speichert den ganzen Release-Tag (`maestro_tag="cli-…"`) statt der Version, direkt über der Prüfsumme. Ein `customManagers`-Eintrag mit der Datasource `github-release-attachments` hebt Tag und SHA-256 gemeinsam. Der Tag statt der Version, weil die Datasource die Prüfsumme über den Tag sucht. Verworfen: Maestro über `mise` installieren oder von Hand pflegen; das Skript bleibt, wie ADR-057 es gebaut hat.
8. **Kleines.** Der AssetRegistry-Workaround in `testing/jest.setup.ts` entfällt, jest-expo 58.0.15 enthält den Fix. Die `SelectionPressable`-Regel trifft jetzt `role` wie `accessibilityRole` und die Klammerform. `features/calendar/hooks.ts` lädt unter `bun test`, weil der Preload `nativewind` und `expo-status-bar` stubt und das react-native-Mock `View` kennt; der Produktionscode bleibt dafür unberührt.

### Consequences

- **Ein Sicherheitsupdate wartet bis zu drei Tage.** Renovate legt den PR sofort an, Bun lehnt das Release unter drei Tagen ab; bis dahin scheitert der PR am Lockfile. Dasselbe gilt für ein Einzel-Update, das eine junge transitive Version braucht.
- **Auf der Lockfile-Wartung kann der Sync scheitern.** Empfiehlt Expo ein Patch, das jünger als drei Tage ist, scheitert der Sync-Schritt. Der Check ist nicht required, die nächste Wartung holt es nach.
- **Der Sync-Job führt Paketcode mit Schreib-Token aus.** `bunx expo`, `expo-doctor` und der Pre-commit-Hook laufen im Job mit `contents: write`. Die Trennung in einen Lese- und einen Schreib-Job steht in [TODO.md](./TODO.md).
- **Ein neuer Schreib-Hook auf Essen oder Aufgaben braucht jetzt drei Dinge:** den `mutationKey` der Wurzel, das Nachladen über den Helfer der Wurzel und im `onMutate` das Abbrechen eines laufenden Nachladens der Wurzel. Lädt ein Hook an ihm vorbei nach, zieht er den Stand einer laufenden zweiten Mutation zurück. Bricht er nicht ab, kann ein älteres Nachladen seinen Schreibzugriff überschreiben, während sein eigenes übersprungen wird. Die Patch-Helfer brechen schon über die ganze Wurzel ab, nicht nur über den gepatchten Key; ein Hook ohne Patch (`useCreateTask`) braucht es selbst. Das `isPending` einer Mutation, die nicht die letzte ist, endet ohne Nachladen.
- **Der Regex für Maestro hängt an drei Zeilen untereinander.** Werden sie getrennt oder umgestellt, findet Renovate den Pin still nicht mehr; der Kommentar im Skript sagt das.
- **Ob die Lockfile-Wartung ihr Label trägt, zeigt erst der erste echte Wartungs-PR.** Die Zusammenführung mit `config:best-practices` beruht auf Renovates Doku; ein lokaler Trockenlauf zeigt sie nicht.

## ADR-067 — Geräte-Runde: native Debug-Builds gegen die lokale Supabase, Android-Sheets geparkt, JDK-17-Pin bleibt (2026-12-04)

### Status

Accepted. Schließt Roadmap-Schritt 10 ab. Ergänzt [ADR-044](#adr-044--kalender-schreibvorgänge-als-eine-transaktion-auf-dem-server-apply_event_change-mit-kennung-delete_task-lokale-supabase-als-testumgebung-2026-10-26) (Decision 10): Die lokale Supabase ist jetzt auch für native Debug-Builds die Testumgebung, nicht nur für Tests und den Web-Export. Ergänzt [ADR-050](#adr-050--nebenbefunde-begrüßung-nach-tageszeit-verwerfen-rückfrage-für-formular-sheets-titel-fehlt-erst-nach-eingabe-2026-10-29): Die fehlende Rückfrage beim Wischen auf Android ist am Gerät bestätigt und geparkt. Spec: [2026-12-04-geraete-runde-design.md](./superpowers/specs/2026-12-04-geraete-runde-design.md).

### Context

Sechs Einträge in `docs/TODO.md` waren nur offen, weil sie noch niemand im iOS-Simulator oder Android-Emulator angesehen hatte: der Toast-Schatten, Statusleiste und Ansagen, die Slot-Leiste, der Debug-Screen, die Android-Sheets und der JDK-17-Pin. Mehrere Prüfungen brauchen Schreibvorgänge (Toast nach dem Löschen) oder ein ausgefülltes Formular (Verwerfen-Rückfrage). Ein Debug-Build lädt sein JS aber vom Dev-Server, und dort legt Expo `.env.local` mit den Live-Werten über jede gesetzte Variable. Den bisherigen Weg gegen lokal, einen Produktions-Export, gibt es nur für Web. Anti-Ziel der Runde: Die App spricht unbemerkt mit live.

### Decisions

1. **Native Debug-Builds laden ihr JS von einem zweiten Metro gegen die lokale Supabase.** Er liest URL und Publishable Key aus `supabase status` und startet auf Port 8084 mit `EXPO_NO_DOTENV=1`, beiden `EXPO_PUBLIC_SUPABASE_*` ausdrücklich gesetzt und eigenem Cache. Bevor eine App lädt, werden das iOS- und das Android-Dev-Bundle geholt und geprüft: keine Projekt-URL `<ref>.supabase.co`, die lokale URL vorhanden. Einrichtung in [SETUP §7](../supabase/SETUP.md). Verworfen: ein Debug-Build gegen live, der nur liest, weil Toast und Rückfrage Schreibvorgänge brauchen. Ebenfalls verworfen: ein Release-Build mit fest eingesetzten lokalen Werten. Er ist sicher, aber jede Code-Änderung kostet einen nativen Neubau. Web bleibt beim Produktions-Export.
2. **Mit `EXPO_NO_DOTENV` nimmt `metro.config.js` die `.env*`-Dateien aus dem Datei-Index.** Die Variable allein hält `.env.local` nur aus der Prozessumgebung. Im Dev-Modus zieht `expo/virtual/env` die Dateien per `require.context` ins Bundle und legt sie über `process.env`; die Bundle-Prüfung hat beim ersten Start genau daran abgebrochen. Die Sperre per `resolver.blockList` greift nur bei gesetzter Variable, jeder andere Start bleibt unverändert. Verworfen: `EXPO_OVERRIDE_METRO_CONFIG`, laut Expo intern und instabil, und ein eigener Checkout ohne `.env.local`.
3. **Der Port erreicht die App auf jeder Plattform anders.** iOS: Der vorkompilierte React-Native-Kern fragt fest 8081 an, deshalb zeigt `RCT_jsLocation` auf `127.0.0.1:8084`. Der Wert liegt in den Defaults des Simulators, nicht im App-Container, und wird vor dem ersten Start gesetzt. Android: Der Port wird beim Bau eingesetzt (`-PreactNativeDevServerPort=8084`). Der Grund: `expo run:android` nimmt `--port` und `--no-bundler` nicht zusammen. Der Emulator erreicht Metro über `10.0.2.2`, `adb reverse` braucht es nur für die Supabase auf 54321. So bleibt der normale `Metro` auf 8081 unberührt.
4. **Die Android-Sheets bleiben, wie sie sind, und stehen unter „Geparkt“.** Am Gerät bestätigt (SDK 58, API 36): Wischen und Scrim-Tipp schließen ein geändertes Formular-Sheet ohne Rückfrage, die Zurück-Taste fragt. Auf dem klassischen Stack von react-native-screens ist `preventNativeDismiss` unter Android wirkungslos. Fällig wird der Eintrag, wenn der Stack von expo-router `preventNativeDismiss` unter Android unterstützt. Verworfen: der Umstieg auf den „gamma“-Stack und Vollbild-Formulare auf Android, letzteres wäre eine Designfrage.
5. **Der JDK-17-Pin bleibt.** Mit JDK 27, dem Standard auf dem Rechner, scheitert der Android-Build auch mit dem Gradle 9.4.1 von SDK 58 an `Unsupported class file major version 71`; mit 17 läuft er. 17 ist das Referenz-JDK von React Native, und `native-build.yml` liest denselben Pin aus `mise.toml`.
6. **Was die Runde im Code repariert hat.** Toast: Der Schatten sitzt auf einer äußeren View, das Abschneiden der runden Ecken auf einer inneren; iOS zeichnet an einer View mit `overflow: hidden` keinen Schatten. Statusleiste auf iOS: react-native-screens fragt den obersten Screen nach dem Stil, und `ThemedStatusBar` kommt dort nicht mehr an. Deshalb setzt der Root-Stack `statusBarStyle` nach dem App-Theme, `ThemedStatusBar` wirkt nur bis zum ersten Screen. `DecorativeSwitch`: Android wertet `pointerEvents` nur an Views aus, nicht am nativen Schalter. Ein Tipp direkt auf den Schalter verpuffte deshalb, statt die Zeile auszulösen. Die Sperre sitzt jetzt an einer umgebenden View.

### Consequences

- **Ein Debug-Build ohne die Einrichtung aus SETUP §7 spricht mit live.** Er lädt vom normalen Metro auf 8081, der `.env.local` liest. Die Bundle-Prüfung schützt nur Builds, die auf den Metro auf 8084 zeigen. Dass eine App dort lädt, zeigt eine neue „Bundled“-Zeile in dessen Log nach ihrem Start; die Prüfung erzeugt solche Zeilen selbst. Entscheidend ist die Anmeldung mit `a@test.local`, einem Konto, das es nur lokal gibt.
- **Nach der Runde werden die Apps deinstalliert und `RCT_jsLocation` gelöscht.** Der Wert übersteht die Deinstallation, der Android-Build trägt 8084 fest in sich. Ohne Aufräumen lüde ein späterer Lauf weiter von einem Port, auf dem dann nichts oder etwas anderes läuft.
- **Ein Screen mit eigenem `statusBarStyle` überstimmt das Theme.** Wer einem Screen einen Stil gibt, muss das App-Theme selbst berücksichtigen.
- **Ob das JDK-Ergebnis mit dem nächsten SDK noch gilt, zeigt erst ein lokaler Build.** Der Kommentar in `mise.toml` nennt das geprüfte JDK; Renovate hebt den Pin nicht.
- **Drei neue Befunde stehen in `docs/TODO.md`:** der kaum sichtbare Toast-Schatten im dunklen Design (🎨), die gekürzten Tab-Labels bei großer Systemschrift (🎨) und der abrupt verschwindende Undo-Toast.

## ADR-068 — E2E-Lauf mit Konto: eigener Workflow nach dem Merge, Prüfung im Flow, längeres Undo-Fenster nur im E2E-Build (2026-12-04)

### Status

Accepted. Schließt Roadmap-Schritt 11 ab. Ergänzt [ADR-057](#adr-057--native-build-release-statt-debug-startcheck-bis-zum-login-screen-im-simulator-und-emulator-2026-11-13): Der Startcheck bleibt unverändert, ein zweiter Lauf prüft, was hinter dem Login liegt. Weicht von ADR-057 Decision 3 ab: Hier endet auch ein Ausfall der Prüfumgebung rot. Prüft den Hintergrund-Flush aus [ADR-026](#adr-026--rückgängig-nach-dem-löschen-verzögern-statt-wiederherstellen-2026-08-31). Weicht vom Nicht-Ziel der Spec „Keine Änderung an Undo-Fenster, Toast oder Flush-Logik“ ab (Decision 8). Spec: [2026-12-04-e2e-mit-konto-design.md](./superpowers/specs/2026-12-04-e2e-mit-konto-design.md).

### Context

Der Startcheck endet am Login-Screen; alles dahinter wurde bisher von Hand im Simulator oder Emulator geprüft. Der erste Ablauf, den nur ein E2E-Lauf prüfen kann: Geht die App in den Hintergrund, während ein Undo-Fenster offen ist, muss die Löschung trotzdem beim Server ankommen (`useFlushPendingDeletes`). Der RN-Mock unter `bun test` ruft `AppState`-Listener nie auf, ein Unit-Test prüfte nur den Mock. Auf dem Server sieht ein Löschen durch den Flush genauso aus wie eines durch den Timer nach Ablauf des Fensters. Ein Lauf, der zu langsam war, um beides zu unterscheiden, darf deshalb nicht grün werden. Die macOS-Runner haben kein Docker, dort läuft keine lokale Supabase.

### Decisions

1. **Ein Lauf nach dem Merge, nur Android, kein Pflicht-Check (Svens Entscheidung).** `e2e.yml` läuft bei jedem Push auf `main` außer reinen Markdown-Commits, montags per `schedule` und per `workflow_dispatch`. Ein Fehler zeigt sich erst auf `main`; dafür wartet kein PR auf einen zweiten Android-Build, und ein zufälliges Rot blockiert nichts. iOS fehlt in der CI, weil dort keine lokale Supabase läuft; lokal läuft der Flow auch auf iOS.
2. **Eigener Workflow mit eigenem Release-APK gegen eine frische lokale Supabase.** Der Build-Step setzt die lokale URL und den Key aus `supabase status`. Eine Bundle-Prüfung verlangt die lokale URL und das Undo-Fenster des E2E-Builds (Decision 8) und weist eine Projekt-URL von live ab; der Workflow kennt keine Secrets. `scripts/e2e.sh` ist ein eigenes Skript neben `startcheck.sh`, nutzt aber dessen Maestro-Pin über `install-maestro`. Verworfen: ein Zusatz-Job in `native-build.yml`, der den Startcheck-APK mitnutzt. Der trüge dann lokale URL und HTTP-Erlaubnis und wäre nicht mehr die ausgelieferte Konfiguration, und auf `main` überspringt die Marke den Build oft. Ebenfalls verworfen: ein Debug-Build mit Metro im Job, nach ADR-057 die größte Fehlerquelle, und Maestro Cloud oder EAS, die Konto und Geld brauchen.
3. **Jeder Fehler färbt den Lauf rot, auch einer der Prüfumgebung (Svens Entscheidung).** Nach dem Merge sieht eine Warnung auf einem grünen Lauf niemand, und ein dauerhaft kaputter Aufbau prüfte still nichts mehr. Benachrichtigt wird über die Mail von GitHub, ohne Issue. Damit das Rot den Schuldigen nennt, laufen die Steps mit `continue-on-error`, und `scripts/e2e.sh verdict` schreibt eine Annotation „E2E · Prüfumgebung“ oder „E2E · App“. Enden beide Versuche des Flows mit einer Meldung, die mit `Umgebung:` beginnt, zählt das zur Prüfumgebung. Das weicht von der Spec ab, die ab dem Installieren jeden Fehler der App anlastete: Fehlen Server oder Konto, ist die App nicht schuld.
4. **Unverschlüsseltes HTTP über ein Config-Plugin, nur mit `ELTERNFLOW_E2E=1`.** Android-Release blockiert `http://` ab API 28, die lokale Supabase spricht nur HTTP. `plugins/withE2eCleartext.ts` setzt `usesCleartextTraffic` über die Manifest-API und entfernt es in jedem anderen Prebuild, denn ein Prebuild ohne `--clean` liest das vorhandene Manifest in `android/` und trüge den Klartext eines früheren E2E-Prebuilds sonst in den nächsten Build. Verworfen: `sed` auf das generierte Manifest, das bei geänderter Vorlage still nichts ersetzt. Die Tests laufen in temporären Projektkopien, weil `expo config --type introspect` ein vorhandenes Manifest von der Platte liest: eine Kopie ohne `android/`, damit ein lokaler Prebuild das Urteil nicht färbt, eine mit dem Klartext-Eintrag eines früheren E2E-Prebuilds.
5. **Der Flow prüft das Ergebnis selbst, über die REST-API der lokalen Supabase.** `.maestro/e2e/server.js` meldet sich per `runScript` an und prüft vorab, dass Konto A die Seed-Aufgabe sieht. Nach dem Home-Druck fragt es ab, bis die Zeile weg ist. Grün gibt es nur, wenn diese Antwort vor `t0 + UNDO_WINDOW_MS` eintrifft; `t0` fällt direkt vor dem Bestätigen-Tap. Kommt schon der erste Poll nach der Frist, endet der Lauf mit `Umgebung: zu langsam`, nicht grün. So kommen CI und lokaler Lauf ohne Orchestrierung zum selben Urteil. Verworfen: die App nach dem Home-Druck beenden und dann prüfen, weil das Beenden mit dem Request um die Wette lief.
6. **Ein zweiter Versuch, nach `supabase db reset`.** Der erste Versuch kann die Seed-Aufgabe schon gelöscht haben. Wie im Startcheck bootet der Emulator ein zweites Mal, wenn er nie bis zum Flow kam.
7. **ANR- und Absturzdialoge sind im CI-Emulator abgeschaltet (`hide_error_dialogs`).** Der Pixel Launcher hängt dort oft minutenlang, und sein Dialog kehrt nach „Wait“ binnen Sekunden zurück, auch mitten im Flow. Das ergänzt ADR-057 Decision 6, die nur mit einem Hänger direkt nach dem Boot rechnete. Ein ANR oder Absturz der App bleibt rot, weil der Flow seine Elemente dann nicht findet. Die Einstellung steht im `script` des Workflows, nicht in `e2e.sh`, sonst bliebe sie nach einem lokalen Lauf auf dem Gerät. Verworfen: ein ATD- oder AOSP-Image und das Abschalten des Launchers.
8. **Nur der E2E-Build hat ein Undo-Fenster von 15 s (Svens Entscheidung).** `UNDO_WINDOW_MS` liest `EXPO_PUBLIC_E2E_UNDO_WINDOW_MS`, die im Repo nur der Build-Step von `e2e.yml` setzt, lokale Läufe setzen sie von Hand (Decision 10); ohne Variable bleibt es bei 5 s. Grund: Maestro braucht auf dem CI-Emulator vom Bestätigen bis zum ersten Poll mehrere Sekunden (Zielen, Warten nach dem Tap, Home). Bei 5 s blieb kein Puffer, und Läufe endeten mit `Umgebung: zu langsam`. Die Falle: Ist die Frist des Flows länger als das Fenster der App, geht ein Löschen durch den Timer als Flush durch. Deshalb halten Tests in `scripts/e2e-flow.test.ts` drei Werte gleich: den in `e2e.yml`, die Frist in `flush.yaml` und den, den das echte Modul mit gesetzter Variable annimmt. Dass Metro den Wert ins Bundle einsetzt, ist belegt: Der String steht nur mit gesetzter Variable im Hermes-Bundle. Darauf baut die Bundle-Prüfung des Build-Steps, die den Wert im Bundle verlangt. Eine Gegenprobe mit leerem Flush-Hook endet rot mit `App:`; sie belegt, dass der Flow einen fehlenden Flush erkennt, nicht die Länge des Fensters. Verworfen: die Löschzeit per Trigger in der lokalen Datenbank festhalten, was knapp bliebe. Ebenfalls verworfen: alles so lassen und gelegentliches Rot hinnehmen.
9. **Das E2E-APK wird nur für x86_64 gebaut, und ein grüner Lauf meldet die Flush-Zeit.** Das APK läuft nur im x86_64-Emulator und wird nie ausgeliefert; die übrigen ABIs kosten nur Compile-Zeit. Die Notice „Flush nach … ms“ zeigt den Puffer zum Undo-Fenster auch im grünen Lauf, der kein Artefakt hochlädt.
10. **Lokal läuft Android mit dem E2E-Release-APK, iOS mit dem Debug-Build nach SETUP §7.** Das weicht von der Spec ab, die für beide den Debug-Build vorsah: Im Android-Debug-Build liegt die LogBox über den Knöpfen des Sheets und schluckt den Tap. Auf iOS empfiehlt sich „Bewegung reduzieren“: Sonst wartet der Maestro-Treiber nach dem Bestätigen auf die Countdown-Animation des Toasts, und das kostet Puffer bis zur Frist. Für Android dient `scripts/e2e.sh run <apk>` auch lokal; für iOS gibt es kein Skript. Den Aufruf beschreiben der Kopf von `flush.yaml` und [development.md](./development.md#cicd-github-actions).

### Consequences

- **Ein Fehler hinter dem Login zeigt sich erst auf `main`.** Wie man ein Rot liest, steht in [development.md](./development.md#cicd-github-actions).
- **Ein lokaler Lauf ohne `EXPO_PUBLIC_E2E_UNDO_WINDOW_MS=15000` kann falsch grün sein.** Die App löscht dann nach 5 s, die Frist liegt bei 15 s, und weder der Flow noch ein Test erkennt das. Der Kopf von `flush.yaml` nennt die Variable. In der CI setzt sie der Build-Step und prüft, dass der Wert im Bundle steht; lokal gibt es diese Prüfung nur von Hand, wie development.md sie verlangt.
- **Die `testID`s `login-email`, `login-password`, `login-submit`, `dashboard-screen` und `task-delete` sind Vertrag mit den Flows.** Je ein `*.jest.tsx` sichert sie ab; wer eine umbenennt, ändert die Flows mit.
- **Ein weiterer Ablauf bindet `login.yaml` per `runFlow` ein.** Was er auf dem Server prüft, gehört in ein Skript nach dem Muster von `server.js`, mit den Präfixen `App:` und `Umgebung:`. Verbraucht er Seed-Daten, braucht auch er vor jedem lokalen Lauf `supabase db reset`.
- **Hebt Renovate den Maestro-Pin, gilt er für Startcheck und E2E-Lauf zugleich.** Ob der neue Stand im E2E-Lauf hält, zeigt erst der nächste Lauf auf `main`.

## ADR-069 — Onboarding-Schritt 2 als Bearbeiten-Formular, Gründen und Beitreten liefern die Eltern-Zeile, abgelaufener Einladungslink schaltet auf Gründen um, Ruleset-Bypass bleibt `always` (2026-12-08)

### Status

Accepted. Setzt Nr. 2, 3 und 6 der Entscheidungsrunde um ([Spec](./superpowers/specs/2026-12-08-entscheidungsrunde-design.md)); Decision 4 kam bei der Umsetzung von Nr. 2 dazu. Ergänzt [ADR-016](#adr-016--native-build-gate-auf-jedem-pr-auf-github-runnern-statt-eas-2026-08-14) Decision 1: „blockierend“ gilt für andere Actors, für den Eigentümer des Repos ist das Gate eine Anzeige. Ergänzt [ADR-053](#adr-053--db-aufräumen-pg_cron-für-abgelaufene-einladungen-gezielte-entzüge-der-tabellenrechte-einladungslink-nach-kontostand-2026-11-03): Ein gemerkter Token wird jetzt auch verworfen, wenn der Server ihn ablehnt.

### Context

Wer aus Schritt 3 zurück auf Schritt 2 ging, sah wieder das Gründen-Formular; ein erneutes Absenden scheiterte mit `23505`, und wer sich vertippt hatte, kam nicht mehr an seinen Namen. Ein abgelaufener oder benutzter Einladungslink sperrte Schritt 2 auf den Beitritt, der mit `22023` scheiterte, und kein Weg führte zu „Familie gründen“. Dazu stand ein TODO-Eintrag offen, der das Ruleset `main protection` als Lücke beschrieb.

### Decisions

1. **Schritt 2 ist für ein Elternteil mit Eltern-Zeile ein Bearbeiten-Formular.** Die Eltern-Zeile entscheidet und schlägt einen gemerkten Token: Ein Beitritt scheiterte dann ohnehin mit `23505`. Das Familienfeld sieht nur das einzige Elternteil der Familie; wer per Einladung beigetreten ist, sieht wie beim Beitritt nur Name und Farbe. Der Token taugt dafür nicht, er ist nach dem Beitritt verworfen. Gespeichert wird nur, was vom gespeicherten Stand abweicht, in zwei Schreibvorgängen, Familie zuerst. Jede Tabelle behält so ihre eigene Policy und ihren vorhandenen Schreibweg. Scheitert der zweite Schreibvorgang, ist die Familie schon umbenannt. Das ist harmlos: Der Nutzer sieht die Meldung und bleibt auf Schritt 2, ein zweites „Weiter“ schreibt nur noch, was noch abweicht. Verworfen: ein RPC (eine Transaktion für beide Zeilen). Die Felder halten Entwürfe über den Live-Werten statt eines Lade-Zustands: Familie und Elternliste können nach dem Mount eintreffen, und ein unberührtes Feld zeigt dann einfach den Live-Wert. Verworfen: Schritt 2 beim Zurück überspringen und Zurück sperren; beides verletzt „the user can step back without losing entered data“ aus `patterns/onboarding.md`.
2. **`22023` verwirft den Token und schaltet aufs Gründen um.** Name und Farbe bleiben stehen, die Meldung bleibt bis zum nächsten Versuch. Ein neuer Link schaltet das Formular zurück auf den Beitritt, weil der Token reaktiv aus dem Store kommt. Verworfen: den Ablauf schon beim Merken prüfen. Das wäre eine zweite Stelle neben dem Server, die über Gültigkeit entscheidet, und „benutzt“ ließe sich vorab ohnehin nicht erkennen.
3. **Der Ruleset-Bypass bleibt `always`.** Die sieben Pflicht-Checks sind für den Eigentümer eine Anzeige, keine Schranke; das ist gewollt. Der Bypass ist der Weg, einen CodeRabbit-Befund bewusst stehen zu lassen. Zur Annahme im bisherigen TODO-Eintrag: `bypass_mode: pull_request` sperrte nur direkte Pushes auf `main`. Auf einem PR bliebe „Regeln umgehen“ verfügbar, rote CI also mergebar. Verworfen: das Ruleset teilen, Checks ohne Bypass. Ein hängender Check, etwa der iOS-Runner, blockierte dann jeden Merge bis zum bewussten Abschalten.
4. **Gründen und Beitreten antworten mit der neuen Eltern-Zeile, und die App legt sie ohne Nachladen in den Cache von `useCurrentParent`.** Bisher lieferten `create_family` und `accept_invitation` die Familien-ID, und die App lud die Eltern-Zeile danach. Wer aus Schritt 3 zurückging, bevor das Nachladen fertig war, sah noch das Gründen-Formular, und ein zweites Absenden scheiterte mit `23505`. Jetzt steht die Zeile im Cache, bevor Schritt 3 erscheint. Ein Lesen, das noch läuft, bricht die App vorher ab, sonst schriebe es sein älteres `null` über die Zeile. Verworfen: auf das Nachladen warten. Das wäre eine zweite Abfrage, die scheitern kann, obwohl die Zeile schon angelegt ist.

### Consequences

- **Wer Schritt 2 erweitert, pflegt beide Formen über `Step2Fields`.** Anlegen und Bearbeiten teilen sich die Felder, nicht die Schreibwege.
- **Ein Merge mit roter CI bleibt möglich und ist eine bewusste Handlung.**
- **Für den abgelaufenen Link fehlt ein Hinweis, was zu tun ist.** Er braucht neue Copy und steht als TODO-Eintrag in der Designer-Phase (Roadmap Schritt 14).
- **Der Client setzt die Eltern-Zeile als Antwort voraus.** Wer die Migration zu Decision 4 zurückrollt, bricht Gründen und Beitreten.

## ADR-070 — Kalender: weggefallene Occurrence meldet sich als Toast, „dieser und folgende“ auf einem Override spaltet am nächsten Regel-Termin (2026-12-08)

### Status

Accepted. Erster Branch von Roadmap-Schritt 13. Ergänzt [ADR-038](#adr-038--die-regel-im-konflikt-vergleich-ein-regel-vergleich-in-rulets-zwei-dialogzeilen-aus-vorhandenen-keys-2026-09-18) Decision 7: Für „Nur diesen“ und „dieser und folgende“ ersetzt ein Toast den Dialog ohne Zeilen, der dort als Folge benannt und in TODO.md geführt wurde. Damit gilt ADR-038 Decision 7 („außer am ersten Termin der Serie“) nur noch für „dieser und folgende“ ohne Override: Mit Override schneidet der Zweig aus Decision 2 auch an der ersten Occurrence. Schließt den Satz am Ende von [ADR-058](#adr-058--kalender-stille-fehler-im-schreibpfad-laden-über-events_in_range-regel-occurrence-als-anker-2026-11-24): „Offen bleibt „Diesen und alle folgenden“ von einer verschobenen Occurrence“. Weicht vom Nicht-Ziel der Spec [2026-11-19](./superpowers/specs/2026-11-19-kalender-stille-fehler-design.md) zu genau diesem Weg ab. Spec: [2026-12-08-entscheidungsrunde-design.md](./superpowers/specs/2026-12-08-entscheidungsrunde-design.md), Nr. 1 und Nr. 7.

### Context

Zwei Wege schrieben etwas anderes, als der Nutzer sah. Hat die andere Seite die bearbeitete Occurrence abgesagt, öffnete sich der Konflikt-Dialog ohne Zeilen, und „Deine Fassung speichern“ legte je nach Scope eine verwaiste Exception, zurückkehrende Termine oder eine leere Abspaltung an. Und „dieser und folgende“ auf einer Occurrence mit Override gab `insertSplitEvent` die Formularwerte, die dort den Override zeigen: Datum, Uhrzeit und Texte des Overrides gingen in jeden Folgetermin der neuen Serie.

### Decisions

1. **Fehlt die Occurrence in der fremden Fassung und ergeben sich keine Regel-Zeilen, bricht `showConflict` mit einem Toast ab.** Unter „Nur diesen“ und „dieser und folgende“ erscheint „Der Termin existiert nicht mehr.“ (`cal.error.eventGone`) und nichts wird gespeichert. Der Toast hat kein „Erneut versuchen“, weil ein zweiter Versuch genauso scheitert. Das Formular ist da schon zu ([ADR-027](#adr-027--optimistische-kalender-updates-ein-occurrence-overlay-auf-der-anzeige-keine-cache-patches-2026-08-31)). Unter „Alle“ bleibt es beim Dialog: Dort ist die fehlende Occurrence kein Hindernis, die Änderung gilt für die fremde Serie. Ergeben sich Regel-Zeilen nach ADR-038, erscheint der Dialog wie bisher.
2. **Der Override bleibt in der alten Serie, die neue beginnt am nächsten Regel-Termin.** `applyEditScope` hat dafür einen eigenen Zweig, der nur mit `tailChanges` läuft. Die alte Serie endet am Tag der bearbeiteten Occurrence (`occurrenceKey`), nicht am Vortag; unter einer Anzahl-Regel zählt sie die Occurrence mit. Die neue Serie startet bei `nextOccurrenceAfter` in [rrule.ts](../features/calendar/rrule.ts), das in Wandzeit rechnet ([ADR-033](#adr-033--serien-werten-in-wandzeit-aus-eventstimezone-kein-tzid-2026-09-09)). Gibt es keinen nächsten Termin, entsteht keine neue Serie. Der Zweig gilt für jeden Override, auch für einen reinen Titel-Override, und auch an der ersten Occurrence der Serie. Dort gäbe die Abkürzung `updateMaster` die Formularwerte an die ganze Serie.
3. **`tailChanges` sind die Werte der neuen Serie, der Screen berechnet sie.** `EventEditScreen.onSave` rechnet sie wie die Änderungen unter „Alle“ (`seriesChanges`): Was der Nutzer gegenüber dem geöffneten Stand geändert hat, gilt, alles andere kommt aus der Serie statt aus dem Override. `changes` bleibt die wörtliche Form für die bearbeitete Occurrence. Eine reine Datumsänderung gilt nur für diese Occurrence, wie unter „Alle“. Eine Regeländerung ist ausgeschlossen, sie erzwingt „Alle“ ([ADR-008](#adr-008--kalender-v1-abgeschlossen-reminder-recurrence-editor-multi-day-2026-07-28)).
4. **Vier Schritte, keine Migration.** Neue Serie anlegen, alte Serie enden lassen, Exceptions ab der Occurrence löschen, die Occurrence neu schreiben: so viele Schritte erlaubt `apply_event_change` ([ADR-044](#adr-044--kalender-schreibvorgänge-als-eine-transaktion-auf-dem-server-apply_event_change-mit-kennung-delete_task-lokale-supabase-als-testumgebung-2026-10-26)) schon. Dass die Reihenfolge ohne Änderung am Server hält, belegt ein pgTAP-Fall. Alle Exceptions der alten Serie hinter der Occurrence fallen weg, auch abgesagte und verschobene: Sie hingen an Terminen der alten Serie, die es dort nicht mehr gibt.
5. **Die optimistische Anzeige folgt dem Schreibpfad.** Mit `tailChanges` zeigt das Overlay die bearbeitete Occurrence wörtlich und jede spätere mit den Serienwerten; `canApplyOptimistically` gibt den Fall frei, auch wenn das Override-Datum vom Regel-Tag abweicht. Verglichen wird über `occurrenceKey` ([ADR-034](#adr-034--der-occurrence-schlüssel-occurrencekey-trennt-regel-datum-von-anzeigedatum-2026-09-14)), nicht über das Anzeige-Datum. Retry und „Deine Fassung speichern“ tragen `tailChanges` über `{ ...vars }` weiter.
6. **Der Konfliktabgleich prüft bei `tailChanges` beide Seiten.** Der Override verdeckt eine fremde Änderung am Master; das stille Nachspeichern trüge sonst veraltete `tailChanges` in die neue Serie. Darum vergleicht `showConflict` zusätzlich die fremde Serie gegen `tailChanges`. Weicht sie ab, erscheint der Dialog statt des stillen Nachspeicherns; die Zeilen kommen aus vorhandenen Keys. Lässt sich die Serien-Seite nicht bestimmen, gibt es kein stilles Nachspeichern.

### Consequences

- **Ein Feld, das auf beiden Seiten abweicht, erscheint einmal.** Die Zeile der Occurrence-Seite gewinnt, die der Serien-Seite entfällt. „Deine Fassung speichern“ kann dann einen fremden Serienwert überschreiben, den der Dialog nie zeigte. Das braucht zwei gleichzeitige fremde Änderungen desselben Felds; eine zweite Zeile bräuchte einen neuen Copy-Key. Eintrag in [docs/TODO.md](./TODO.md).
- **Die optimistische Anzeige kennt keine entfallenen Exceptions.** Das Overlay patcht nur Occurrences, die die Expansion liefert. Eine spätere, per „Nur diesen“ abgesagte Occurrence bleibt bis zur Serverprojektion verborgen, eine verschobene am verschobenen Datum, obwohl der Schreibpfad ihre Exception löscht. Das gilt für jede Vorwärts-Bearbeitung und dauert nur bis zur Serverprojektion ([ADR-051](#adr-051--kalender-cache-overlay-einträge-leben-bis-zur-bestätigten-serverprojektion-jeder-ansicht-2026-10-30)). Eintrag in [docs/TODO.md](./TODO.md).
- **Fällt der nächste Regel-Termin auf den Tag der Sommerzeit-Umstellung und liegt seine Uhrzeit in der Lücke, läuft die neue Serie eine Stunde später.** Der Instant hält die Wandzeit 02:30 nicht, aus ihm wird 03:30. Den Schnitt ohne Override trifft das genauso. Eintrag in [docs/TODO.md](./TODO.md).

## ADR-071 — Doppeltippen: synchrone Sperre pro Onboarding-Schritt mit Freigabe bei Rückkehr, eine Sperre für die Einladungs-Aktionen im Familie-Tab (2026-12-09)

### Status

Accepted. Setzt `fix/onboarding-doppeltippen` um, den Fund aus dem Branch zu [ADR-069](#adr-069--onboarding-schritt-2-als-bearbeiten-formular-gründen-und-beitreten-liefern-die-eltern-zeile-abgelaufener-einladungslink-schaltet-auf-gründen-um-ruleset-bypass-bleibt-always-2026-12-08). Spec: [2026-12-09-onboarding-doppeltippen-design.md](./superpowers/specs/2026-12-09-onboarding-doppeltippen-design.md).

### Context

Ein schneller Doppeltipp auf „Weiter“ im Onboarding löste den Schreibvorgang zweimal aus: zwei Familien in Schritt 2, zwei Einladungen in Schritt 3, zwei Kinder in Schritt 4, zwei Navigationen in Schritt 5. `isPending` und `disabled` schlossen das nicht aus. Beide greifen erst mit dem nächsten Render, und der zweite Tap kommt vor ihm. Dazu gab es eine Lücke zwischen dem Ende der Mutation und dem Verlassen des Schritts. Im Familie-Tab, der keinen Schritt verlässt, löste ein Doppeltipp oder eine zweite Einladungs-Aktion, während die erste noch lief, eine Aktion zweimal aus.

### Decisions

1. **Eine synchrone Sperre kommt zu `isPending` dazu, ersetzt es nicht.** `createSubmitLock` setzt den Zustand im selben Tick des ersten Taps. `isPending` bleibt für die Anzeige.
2. **Im Onboarding gibt es eine Sperre pro Schritt (`useStepLock`), sie ist frei bei Bleiben und bei Fokus.** Bleibt der Nutzer im Schritt (Fehler, Validierung), öffnet sie sich sofort. Verlässt er ihn, öffnet sie erst die Rückkehr über `useFocusEffect`. Eine Zeitsperre gibt es nicht: Sie wäre für einen langsamen Schreibvorgang zu kurz und für einen schnellen Wiederholer zu lang. Die Ansätze und ihre Gründe stehen in der Spec.
3. **Die Sperre von Schritt 2 lebt im Elternteil.** Die Formen Gründen, Beitreten und Bearbeiten ([ADR-069](#adr-069--onboarding-schritt-2-als-bearbeiten-formular-gründen-und-beitreten-liefern-die-eltern-zeile-abgelaufener-einladungslink-schaltet-auf-gründen-um-ruleset-bypass-bleibt-always-2026-12-08)) wechseln beim Schreiben, und eine Sperre in der Form ginge mit ihr unter.
4. **Im Familie-Tab sperrt eine einzige Sperre alle Einladungs-Aktionen und öffnet erst mit dem Ende der Aktion.** Wer „Erneut teilen“ tippt, kann nicht gleichzeitig widerrufen. „Widerrufen“ sperrt vor dem Bestätigungsdialog und wartet auf `mutateAsync`, sonst wäre die Sperre mit dem Dialog schon wieder offen. „Abbrechen“ im Dialog öffnet die Sperre wieder.
5. **`createSubmitLock` liegt in `app-sections/shared`.** Es entstand für `EventCreateScreen` und `EventEditScreen` und wird jetzt von Onboarding und Familie-Tab benutzt.

### Consequences

- **Erster Einsatz von `useFocusEffect` in der App.** Jest stellt ihn per Mock nach (`testing/focusEffect.ts`); der echte Fokus ist nur im Sichtlauf prüfbar. Der Sichtlauf auf Web (Produktions-Export gegen die lokale Supabase, echter Expo-Router-Stack) zeigt: Nach „Zurück“ über den Pfeil öffnet sich die Sperre in den Schritten 2, 3 und 4, der Knopf arbeitet wieder, und ein Doppelklick legt genau eine Familie (Schritt 2) und löst genau eine Navigation aus (Schritte 3, 4, 5). Die nativen Zurück-Gesten (iOS-Wischen, Android-Zurücktaste) sind nicht einzeln geprüft; dort ist das Fokus-Ereignis Standardverhalten von React Navigation.
- **Wer einen weiteren Schritt oder Knopf mit Schreibvorgang baut, sperrt ihn über dieselben Bausteine.** Die Regel steht in `CLAUDE.md`.
- **Der Eintrag zu Schritt 4 in [docs/TODO.md](./TODO.md) bleibt offen.** Zurück auf den ausgefüllten Schritt und erneutes „Weiter“ legt weiter ein zweites Kind an; die Sperre fängt nur den Doppeltipp, nicht die bewusste Wiederholung.

## ADR-072 — Verwaiste Familien: Die letzte Eltern-Zeile nimmt die Familie mit, gesperrt erst über die Einladungen, dann über die Familie (2026-12-09)

### Status

Accepted. Setzt `feat/verwaiste-familien` aus Roadmap-Schritt 13 um. Spec: [2026-12-08-entscheidungsrunde-design.md](./superpowers/specs/2026-12-08-entscheidungsrunde-design.md), Nr. 4.

### Context

Ging das letzte Mitglied einer Familie, blieb die Familie ohne Besitzer stehen, mit ihren Kindern, Terminen, Aufgaben und Einladungen. Das geschah, sobald die letzte Eltern-Zeile ging: per API über die Policy `parents: delete self` oder beim Löschen des Kontos in `auth.users`, das die Eltern-Zeile per Kaskade mitnimmt. Einen Bildschirm für Austritt oder „Konto löschen“ hat die App noch nicht. Niemand konnte die Familie danach noch erreichen, nur eine offene Einladung führte weiter in sie hinein. `docs/TODO.md` führte das als offene Lücke, die Entscheidungsrunde hat sie entschieden.

### Decisions

1. **Ein Trigger `after delete` auf `parents` löscht die Familie, sobald ihre letzte Eltern-Zeile geht, auf jedem Weg.** Ein Delete per API, das Löschen des Kontos und ein Delete von Hand laufen alle über ihn. Alles, was an der Familie hängt, geht über `on delete cascade` mit. Die Funktion läuft als `security definer`, weil `families` keine Delete-Policy hat: Ein Mitglied darf seine Familie nicht selbst löschen.
2. **Sofort, ohne Aufbewahrungsfrist und ohne Aufräumen von Altfällen.** Eine Frist über pg_cron hielte Kinderdaten, die niemand mehr abholen kann. Nie zu löschen scheidet aus Datenschutzgründen aus. Altfälle gibt es nicht: Die App ist nicht veröffentlicht, und auf live steht keine verwaiste Familie (Stand 2026-12-08).
3. **Der Trigger sperrt erst die Einladungen der Familie, dann die Familie selbst mit `for update`, und prüft danach in einer eigenen Anweisung.**
   - Die Sperre auf der Familie lässt von zwei gleichzeitig gehenden letzten Mitgliedern das zweite warten. Ohne sie sähe jedes noch die Zeile des anderen, deren Löschen nicht committet ist, und die Familie bliebe stehen.
   - `for update` statt `for no key update`, weil ein gleichzeitiger Beitritt über den Fremdschlüssel `for key share` auf der Familie hält und nur `for update` darauf wartet.
   - Die Einladungen zuerst, weil `accept_invitation` und `regenerate_invitation` erst die Einladung sperren und danach mit Fremdschlüssel auf die Familie schreiben. In umgekehrter Reihenfolge verklemmten sich Gehen und Beitreten, und eine Seite scheiterte mit 40P01.
   - Die Prüfung als eigene Anweisung bekommt unter READ COMMITTED einen frischen Snapshot und sieht nach dem Warten, was die andere Sitzung committet hat. Unter REPEATABLE READ sähe sie den Stand vom Beginn der Transaktion, und zwei gleichzeitig Gehende ließen die Familie stehen. Kein Weg der App setzt eine andere Stufe als den Standard READ COMMITTED.
4. **Keine Lösch-Reihenfolge.** Verweise ohne cascade zwischen mitgelöschten Zeilen, etwa ein eingeplantes eigenes Rezept oder ein Termin mit eigenem Typ, prüft Postgres erst nach der ganzen Kaskade. Dann sind beide Seiten weg.
5. **Nur Delete, kein Update.** Die Update-Policy auf `parents` hält `family_id` fest, eine Zeile verlässt ihre Familie also nur per Delete.

### Consequences

- **Gehen und Beitreten gleichzeitig: Wer die Einladung zuerst sperrt, gewinnt.** Sperrt der Beitritt zuerst, wartet der Trigger, sieht danach die neue Eltern-Zeile, und die Familie bleibt mit dem Beigetretenen stehen. Sperrt der Trigger zuerst, ist die Einladung mit der Familie weg. `accept_invitation` antwortet dann mit 22023, und die App zeigt wie bei einem abgelaufenen Link den Weg zum Gründen ([ADR-069](#adr-069--onboarding-schritt-2-als-bearbeiten-formular-gründen-und-beitreten-liefern-die-eltern-zeile-abgelaufener-einladungslink-schaltet-auf-gründen-um-ruleset-bypass-bleibt-always-2026-12-08)). Eine Eltern-Zeile ohne Einladung, etwa von Hand eingefügt, scheitert an der gelöschten Familie mit 23503.
- **Jedes Gehen sperrt die Familie, nicht nur das des letzten Mitglieds, und kann sich mit einem gleichzeitigen Schreiben in derselben Familie verklemmen.** Schreibt währenddessen ein anderes Mitglied oder ein zweites Gerät, kann Postgres eine der beiden Seiten mit 40P01 abbrechen. Einen halben Zustand gibt es dabei nicht, und ein zweiter Versuch ist der Ausweg. Ist die Familie bis dahin weg, endet ein wiederholter Beitritt wie oben mit 22023. Eine Reihenfolge, die jede Verklemmung ausschließt, gibt es nicht: Jede verklemmt sich mit einer Transaktion, die in der umgekehrten sperrt. Abgestimmt ist sie deshalb nur auf den einen festen Weg, auf dem ein Nicht-Mitglied in die Familie schreibt, die Einladungen.
- **Jede neue Tabelle mit Verweis auf `families` braucht `on delete cascade`.** Ein Inventar-Test in `orphaned_families.test.sql` lässt nur `parents.family_id` ohne cascade zu. Eine neue Tabelle ohne cascade macht ihn rot, statt später das Löschen der Familie zu blockieren.
- **„Konto löschen“ warnt das letzte Mitglied noch nicht, dass die Familie mit allem mitgeht.** Der Text fehlt im Design und steht als 🎨-Eintrag in [docs/TODO.md](./TODO.md).

## ADR-073 — Design und Sprache pro Gerät gemerkt, der Kaltstart wartet hinter dem nativen Splash und im Gate darauf (2026-12-15)

### Status

Accepted. Setzt `feat/einstellungen-merken` aus Roadmap-Schritt 13 um. Spec: [2026-12-08-entscheidungsrunde-design.md](./superpowers/specs/2026-12-08-entscheidungsrunde-design.md), Nr. 8.

### Context

Design- und Sprachwahl aus den Einstellungen galten nur bis zum nächsten Neustart: `themeStore` hielt das Design im Speicher, i18next startete immer mit der Sprache des Geräts. `docs/TODO.md` führte das als offene Lücke. Die Entscheidungsrunde hat sie entschieden: pro Gerät, gültig schon auf der Login-Maske, über ein Abmelden hinweg, und beim Kaltstart ohne Aufblitzen ab dem ersten Bild, das die App selbst zeichnet.

### Decisions

1. **Pro Gerät in AsyncStorage, nicht pro Konto.** Zwei Schlüssel, `settings.theme` (`light` | `dark`) und `settings.language` (`de` | `en`), in `features/settings/devicePreferences.ts` nach dem Muster von `pendingInvite.ts`: ein Store mit `hydrated`. Pro Konto (eine Spalte an `parents`) bräuchte Migration und Schreibweg, die Login-Maske kennte die Wahl nicht, nach dem Login spränge die Anzeige sichtbar um, und ein geteiltes Tablet wechselte mit jedem Login. Ein späterer Konto-Abgleich kann auf die Geräte-Speicherung aufsetzen. Das Abmelden entfernt nur die Sitzung, die Wahl bleibt.
2. **Gelesene Werte werden geprüft, bevor sie greifen.** Ein unbekannter Wert (ältere Version, Handarbeit im Web-Speicher) oder ein Fehler beim Lesen lässt das Verhalten ohne gespeicherte Wahl stehen: helles Design, Sprache des Geräts. `hydrated` steht danach in jedem Fall, auch wenn der Sprachwechsel scheitert; sonst bliebe der Start auf dem Splash stehen. Ein zweiter Aufruf, etwa im StrictMode oder nach Fast Refresh, prüft erst nach dem Lesen und überschreibt keine Wahl, die in der laufenden App schon getroffen wurde.
3. **Geändert wird nur über `chooseTheme` und `chooseLanguage`.** Beide schalten sofort um und speichern danach. Scheitert das Speichern, gilt die Wahl bis zum nächsten Neustart, mit einer Warnung im Log. `setTheme` und `toggle` aus `useTheme()` und `themeStore` bleiben, schreiben aber nicht in den Gerätespeicher; nach diesem Branch ruft sie niemand mehr auf.
4. **Gewartet wird an zwei Stellen: hinter dem nativen Splash und im `gateLayout`, nicht in einem Ladezustand des `ThemeProvider`.**
   - Nativ hält `SplashScreen.preventAutoHideAsync()` auf Modul-Ebene von `app/_layout.tsx` den Splash. Erst `useHydrateDevicePreferences` gibt ihn frei, einen Frame nach `hydrated`, wie expo-routers eigenes Verstecken. Das erste Bild unter dem Splash steht schon im gespeicherten Design und in der gespeicherten Sprache.
   - Auf jeder Plattform rendert `gateLayout` den Splash statt der Kinder, solange `hydrated` fehlt und der Navigator noch nie gemountet war. Nativ liegt er unter dem nativen Splash; auf Web, wo der native Splash nichts tut, ist er die einzige Deckfläche. Die zweite Bedingung hält [ADR-040](#adr-040--web-eigenheiten-authgate-behält-den-root-navigator-mit-sitzung-das-web-datumsfeld-hält-den-zwischenstand-2026-10-01) für jede Eingabe; in der App greift sie nicht, weil `hydrated` nie zurückfällt. Auch der Redirect ohne Sitzung auf `/login` wartet so auf die Wahl.
   - Ein Ladezustand im `ThemeProvider` hätte den ganzen Baum samt Root-Navigator ersetzt, also das, was ADR-040 nach dem ersten Mount verbietet. Nativ hätte er außerdem ein selbst gezeichnetes Wartebild zwischen Splash und App gesetzt.
5. **Kein Timeout.** Die Supabase-Sitzung liegt im selben AsyncStorage. Hängt das Lesen, käme die App ohnehin nicht über den Splash hinaus; ein Timeout zeigte dann nur ein helles Bild ohne Sitzung.
6. **Auf Web zeigt das vorgerenderte HTML bis zum Laden des Skripts kurz den hellen Splash.** Das ist hingenommen, ein Inline-Skript vor dem ersten Bild gibt es nicht (Spec).
7. **`devicePreferences` importiert aus `@/features/i18n` nur den Typ und wechselt die Sprache über das i18next-Singleton.** Ein Wert-Import initialisierte i18next beim Laden des Moduls, auch unter `bun test`, und bräche dort [ADR-020](#adr-020--sample-daten-lesen-ihre-copy-aus-sample-und-bekommen-translate-injiziert-statt-das-globale-t-zu-greifen-2026-08-25).
8. **Die Auth-Screens stehen auf dem Hintergrund des Designs.** Das `(auth)`-Layout setzt `contentStyle` auf `theme.bg` statt `transparent`, weil die Screens keinen eigenen Hintergrund zeichnen. Vorher schien das helle Grau des Navigators durch. Seit die Wahl vor dem Login gilt, stand die Login-Maske beim Kaltstart im dunklen Design mit heller Schrift darauf.

### Consequences

- **Jeder neue Ort, der Design oder Sprache ändert, geht über `chooseTheme` oder `chooseLanguage`.** Wer `themeStore` oder `i18n.changeLanguage` direkt setzt, ändert nur die laufende Sitzung. Die Regel steht in `CLAUDE.md`.
- **Jeder Kaltstart liest vor dem ersten Bild zwei Schlüssel aus AsyncStorage.** Beide parallel, neben dem Lesen der Sitzung.
- **Hängt AsyncStorage, bleibt der Splash stehen.** Bewusst, siehe Entscheidung 5.
- **Zwei Geräte desselben Elternteils können verschiedene Designs und Sprachen zeigen.** Das ist die Entscheidung, kein Fehler.

## ADR-074 — Alle Schreib-Knöpfe sperren synchron pro Screen über `useScreenLock`, Schritt 4 des Onboardings bearbeitet sein Kind (2026-12-15)

### Status

Accepted. Setzt `fix/schreib-knoepfe-sperren` aus Roadmap-Schritt 13 um. Spec: [2026-12-15-schreib-knoepfe-sperren-design.md](./superpowers/specs/2026-12-15-schreib-knoepfe-sperren-design.md). Löst in [ADR-071](#adr-071--doppeltippen-synchrone-sperre-pro-onboarding-schritt-mit-freigabe-bei-rückkehr-eine-sperre-für-die-einladungs-aktionen-im-familie-tab-2026-12-09) den Namen `useStepLock` (Entscheidung 2) und die Folge zu Schritt 4 (Folge 3, der offene TODO-Eintrag) ab. Alles Übrige aus ADR-071 gilt weiter, auch `createSubmitLock` für die Termin-Formulare und den Familie-Tab.

### Context

ADR-071 hat das Doppeltippen nur im Onboarding, im Familie-Tab und in den Termin-Formularen abgefangen. Alle anderen Schreib-Knöpfe sperrten sich weiter über `isPending`/`disabled`, das erst mit dem nächsten Render greift: Zwei Taps davor legten ein Kind oder eine Aufgabe doppelt an, planten zwei Löschungen ein oder sprangen mit zwei `router.back()` einen Screen zu weit zurück. Dazu kam Schritt 4: Zurück auf den ausgefüllten Schritt und erneut „Weiter“ legte ein zweites Kind an.

### Decisions

1. **Jeder Knopf, der schreibt, sperrt synchron über `useScreenLock` aus `app-sections/shared`.** Das ist der frühere `useStepLock`, aus `onboarding/` verschoben und umbenannt. Eine Sperre pro Screen: Alle Schreib-Knöpfe eines Screens teilen sie und schließen einander aus. Die Termin-Formulare und der Familie-Tab behalten `createSubmitLock` (ADR-071). Die Ansätze (Sperre pro Knopf, Sperre im `Button`) und ihre Gründe stehen in der Spec.
2. **Vier Freigaberegeln.** (1) Erfolg und der Screen wird verlassen (`back`, `replace`, `push`, `AuthGate` schaltet um): Die Sperre bleibt zu bis zum nächsten Fokus. (2) Fehler und der Screen bleibt: `unlock()`. (3) Bestätigungsdialog: Die Sperre schließt vor dem Dialog, Abbrechen gibt sie frei. (4) Erfolg und der Screen bleibt: Freigabe, sobald die Aktion fertig ist.
3. **`WeekPlanGrid` gibt beim Öffnen eines Zeilenmenüs frei, das ist die Ausnahme zu Regel 4.** „Ändern“ und „Entfernen“ schließen das Menü selbst, der Tab bleibt stehen, und die geplante Löschung läuft erst nach dem Rückgängig-Fenster. Es gibt also kein Ende, auf das man warten könnte, und die nächste Aktion beginnt immer damit, ein Menü zu öffnen.
4. **`TaskEditScreen` schließt die Sperre in `onSave`, nicht in `submit`.** `submit` ist auch der Weg des Wiederholungsversuchs aus dem Konflikt-Dialog, der nach dem Verlassen läuft und trotzdem schreiben muss. Scheitert das Zeigen des Konflikt-Dialogs, bleibt der Screen stehen und die Sperre öffnet sich (Regel 2).
5. **`NewPasswordScreen` weicht von der Spec ab.** Scheitert das Abmelden nach dem geänderten Passwort, verlässt der Screen sich trotzdem per `replace` zum Login. Damit gilt Regel 1, die Sperre bleibt zu; die Spec sah dafür eine Freigabe vor.
6. **Der Tausch der Alternative im Dashboard bekommt keinen `useScreenLock`.** `swapMeal` hat schon eine synchrone Sperre je Eintrag, das modulweite Set `swapsInFlight`, das vor dem ersten `await` gesetzt wird.
7. **Schalter sperren nicht; Navigation sperrt nur, wenn sie einen Ablauf weiterführt oder den Eintrag öffnet, den ein Schreib-Knopf desselben Screens gerade ändert.** Häkchen an Aufgaben, Erinnerung an/aus, Design und Sprache sollen bei zwei Tipps zweimal umschalten. Navigation im Onboarding (Weiter, Überspringen, Zum Dashboard) sperrt, sonst läuft ein doppelter Push in Schritt 5 ([ADR-071](#adr-071--doppeltippen-synchrone-sperre-pro-onboarding-schritt-mit-freigabe-bei-rückkehr-eine-sperre-für-die-einladungs-aktionen-im-familie-tab-2026-12-09)). „Bearbeiten“ im Termin-Detail und „Ändern“ im Wochenplan teilen die Sperre ihres Screens, weil sie den Eintrag öffnen, den dessen Schreib-Knöpfe gerade ändern. Andere Navigation sperrt nicht, auch neben Schreib-Knöpfen (Login, Registrierung, CheckEmail, Einstellungen): Ein doppelt geöffneter Screen schreibt nichts, er steht als Lücke in [docs/TODO.md](./TODO.md).
8. **Schritt 4 merkt sich das Kind, das er angelegt hat, in seinem Instanz-Zustand.** „Weiter“ schreibt beim zweiten Mal nur dann ein Update, wenn eines der fünf angezeigten Felder abweicht (`childFieldsChanged`); sonst geht es nur weiter. `grade`, `likes` und `dislikes` zeigt Schritt 4 nicht und schickt sie beim Update nicht mit, die gespeicherten Werte bleiben unberührt. Eine frische Instanz („Weiteres Kind anlegen“) legt ein neues Kind an. Einen Rückfall aufs Anlegen, wenn das Kind anderswo gelöscht wurde, gibt es nicht: Das Update scheitert, die Meldung erscheint.

### Consequences

- **Wer einen Knopf mit Schreibvorgang baut, nimmt `useScreenLock`.** Die Regel steht in `CLAUDE.md`.
- **Die Freigabe bei Fokus ist für Formular-Sheets (`EventDetailScreen`) nur im Sichtlauf prüfbar**, wie in ADR-071; Jest stellt `useFocusEffect` per Mock nach.
- **Doppelt geöffnete Screens durch Navigation, die nicht sperrt, bleiben möglich.** Sie schreiben nichts.

## ADR-075 — Rezepte sind für Clients nur noch lesbar (2026-12-23)

### Status

Accepted. Löst in [ADR-061](#adr-061--allergen-urteil-selbstbezeichnungen-und-teilstücke-allergens_classified_at-statt-none-2026-11-26) die Consequence „Clients können den Stempel schreiben“ ab: Der Entzug wartet nicht mehr auf die Edge Function. Alles Übrige aus ADR-061 gilt weiter.

### Context

Jedes angemeldete Konto konnte über die API ein globales Rezept anlegen und dabei `allergens_classified_at` und `created_at` frei setzen. Ein solches Rezept ohne deklarierte Allergene, dessen Zutaten keinen Treffer ergeben, zeigt die App allen Familien als `safe`, und weil der Pool für die Allergie-Alternative nach `created_at` sortiert, lässt es sich dort nach vorn schieben. ADR-061 hatte das als „keine Regression“ hingenommen. Für ein Urteil, auf das sich Eltern allergischer Kinder verlassen, ist das zu wenig, und die App schreibt gar keine Rezepte.

### Decisions

1. **`authenticated` verliert `insert`, `update` und `delete` auf `recipes`.** Schreiben können `service_role` (die spätere Edge Function) und Migrationen.
2. **Die ganze Tabelle, nicht nur die Spalte `allergens_classified_at`.** Auch ohne Stempel stünde ein untergeschobenes globales Rezept im Pool aller Familien.
3. **Die drei Schreib-Policies fallen mit weg.** Der Entzug allein genügt, aber ein späteres `grant` machte die alte Insert-Policy samt globalen Rezepten still wieder wirksam.

### Consequences

- **Eigene Rezepte einer Familie brauchen einen neuen Schreibweg.** Er darf weder `created_by_family_id is null` noch einen mitgeschickten Stempel zulassen, also Spaltenrechte oder eine RPC, dazu eigene Policies.
- **Kein App-Update nötig.** Kein Stand der App schreibt in `recipes`.

## ADR-076 — Auth-Mails: Reset per Code zum Eintippen, Bestätigung per PKCE-Link (2026-12-23)

### Status

Accepted. Ergänzt [ADR-005](#adr-005--supabase-auth--onboarding-approach-c-2026-06-01) und [ADR-053](#adr-053--db-aufräumen-pg_cron-für-abgelaufene-einladungen-gezielte-entzüge-der-tabellenrechte-einladungslink-nach-kontostand-2026-11-03): Den Reset-Link löst ein Code ab, den Einmal-Token im Bestätigungs-Link ein PKCE-Code.

### Context

Die App verstand nur Links der Form `elternflow://auth/…?token_hash=…`. Ein solcher Link meldet jedes Gerät an: Wer einem Elternteil einen Link für ein eigenes Konto schickte, tauschte dessen Sitzung ohne Rückfrage aus und konnte mitlesen, was die Familie danach eintrug.

Zurücksetzen ließ sich das Passwort trotzdem nicht. Die Vorlage der Reset-Mail trug nach unserer eigenen Anleitung den festen Link `elternflow://auth/recovery`, also gar keinen Token. Der Standard-Link von Supabase liefert `#access_token=…`, was die App nicht las. Und `AuthGate` schickte eine Reset-Sitzung mit Familie sofort aufs Dashboard, „Neues Passwort“ war nicht erreichbar.

### Decisions

1. **Der Reset läuft über einen Code, den man in „Passwort zurücksetzen“ eintippt.** Er gilt so lange wie die Mail, auch auf einem anderen Gerät. Ein PKCE-Link, unser erster Versuch, gilt nur fünf Minuten ab der Anforderung, und die Frist ist in den Projekt-Einstellungen nicht zu ändern. Außerdem löscht `auth-js` den Schlüssel des ersten Links, wenn eine zweite Anforderung an der Sendesperre scheitert.
2. **Der Bestätigungs-Link bleibt, mit PKCE (`flowType: "pkce"`).** Die App nimmt nur noch `?code=…` an, und den Schlüssel dazu hat nur das Gerät, das sich registriert hat. Fremde Links melden damit niemanden mehr an, auch nicht ohne Sitzung; eine Rückfrage vor dem Kontowechsel hätte nur den Fall mit Sitzung gedeckt. Die Fünf-Minuten-Frist ist hier verschmerzbar: Die Adresse ist dann trotzdem bestätigt, und die App führt zum Login.
3. **Der PKCE-Schlüssel kommt aus `expo-crypto`.** Hermes hat kein WebCrypto; `auth-js` wiche auf `Math.random` und das Verfahren `plain` aus.
4. **`AuthGate` führt zu „Neues Passwort“, nicht der Screen.** `PASSWORD_RECOVERY` setzt `recovery` im selben Schritt wie die Sitzung, und `decideRoute` lässt eine solche Sitzung nur dorthin. Ein eigenes Navigieren im Screen liefe gegen den Redirect.
5. **Ein Bestätigungs-Link bei bestehender Sitzung bewirkt nichts.** Bestätigt ist die Adresse schon im Browser; den Code einzulösen tauschte nur das Konto aus.
6. **Nach dem Passwortwechsel meldet die App nur lokal ab.** Die anderen Sitzungen beendet Supabase beim Wechsel selbst, und das lokale Abmelden gelingt auch ohne Netz.

### Consequences

- **Die Vorlage der Reset-Mail muss `{{ .Token }}` enthalten.** Ihr Text liegt in `supabase/templates/recovery.html`; live wird er im Dashboard von Hand eingetragen.
- **Wer den Reset abbricht und die App neu startet, ist angemeldet.** `recovery` liegt nur im Speicher. Das ist hinnehmbar, weil der Code ohnehin den Zugriff auf das Postfach belegt.
- **Die Deck-Einträge in `docs/COPY.md` stehen auf ausdrücklicher Freigabe.** Sven hat sie am 2026-12-23 für die Texte des Reset-Codes erteilt: `auth.reset.sub`, `submit`, `success`, `codeField` und `auth.error.codeInvalid`. Alles andere darin bleibt gesperrt.
- **`patterns/reset-password.md` beschreibt noch den Link.** Das Nachziehen liegt beim Designer (TODO).

## ADR-077 — Laktose-Hinweis: eigenes Urteil neben der Allergie, abgeleitet aus der Milch-Liste (2026-12-23)

### Status

Accepted. Setzt `feat/laktose-hinweis` um, den letzten Branch von Roadmap-Schritt 13. Spec: [2026-12-08-entscheidungsrunde-design.md](./superpowers/specs/2026-12-08-entscheidungsrunde-design.md), Nr. 5. Ergänzt [ADR-014](#adr-014--allergen-filter-eu-14-vokabular-vierwertiges-urteil-regelwerk-als-geteiltes-ts-modul-2026-08-14) und löst dort die Consequence „`intolerances` bleibt ungelesen“ für Laktose ab.

### Context

`children.intolerances` und `parents.intolerances` gab es von Anfang an, gelesen hat sie nichts. Als Allergie ließ sich Laktose nicht führen: „laktosefreie Milch“ ist für ein milchallergisches Kind gefährlich und für ein laktoseintolerantes in Ordnung.

### Decisions

1. **Ein Hinweis neben dem Urteil, keine fünfte Stufe darin.** `lactoseHint` in [lactose.ts](../features/meals/allergens/lactose.ts) nennt die auslösende Zutat. `judgeRecipe` bleibt unverändert, denn ein Hinweis darf eine Allergie-Warnung weder verdrängen noch abschwächen.
2. **Die Begriffe kommen aus der Milch-Liste, nicht aus einer zweiten.** `FOLDED_LACTOSE_SPEC` in [terms.ts](../features/meals/allergens/terms.ts) übernimmt sie und markiert nur `laktose` und `lactose` als Selbstbezeichnung. `scanLactose` verlangt in einem Teilstück einen Treffer beider Listen: Die erste kennt „laktosefrei“ nicht, die zweite ließe „milchfreier Käse“ stehen. Ein neues Milchprodukt erreicht so beide Regeln.
3. **`null` ist keine Entwarnung.** Die Funktion gibt die Zutat oder `null` zurück, und `null` heißt nur „kein Hinweis“. Einen Zustand „laktosefrei“ gibt es bewusst nicht, weil die Begriffsliste Abwesenheit nicht belegen kann.
4. **Nur die Zutaten zählen, nicht `contains_allergens`.** Der Code `milk` meint dort das Eiweiß und steht auch an einem Rezept mit laktosefreier Milch.
5. **„kein…“ sperrt das Abräumen wie „nicht“ und „not“.** Das erweitert Decision 3 von [ADR-061](#adr-061--allergen-urteil-selbstbezeichnungen-und-teilstücke-allergens_classified_at-statt-none-2026-11-26) und gilt für beide Regeln: „Milch (keine laktosefreie)“ behält den Hinweis, „keine glutenfreien Nudeln“ behält `gluten`. Es kommen nur Treffer dazu.

### Consequences

- **Bis zum Design-Durchgang hat die Regel keinen Aufrufer.** Nichts schreibt `intolerances`, und keine Oberfläche zeigt den Hinweis; offen in [TODO.md](./TODO.md).
- **Auch laktosearme Milchprodukte lösen den Hinweis aus**, etwa Parmesan, Pecorino und Ghee. Sven hat das am 2026-12-23 so gewählt; eine Ausnahme wäre ein Ausschluss in der abgeleiteten Liste.
- **Die Grenzen der Teilstück-Regel aus [ADR-061](#adr-061--allergen-urteil-selbstbezeichnungen-und-teilstücke-allergens_classified_at-statt-none-2026-11-26) gelten auch hier.** Das Komma trennt nicht: „laktosefreie Sahne, Butter“ in einer Zutat verliert den Hinweis.
- **Ein Rezept, dessen Zutaten kein Milchprodukt nennen oder nur eines, das die Liste nicht kennt, bleibt ohne Hinweis**, auch wenn `contains_allergens` `milk` führt („Pesto“). Die Liste bleibt ein lebender Korpus (ADR-014).

## ADR-078 — Allergen-Wortlisten aus Wikidata, „frei von …“ verneint nach vorn (2026-12-23)

### Status

Accepted. Setzt `fix/allergen-wortlisten` um. Erweitert [ADR-061](#adr-061--allergen-urteil-selbstbezeichnungen-und-teilstücke-allergens_classified_at-statt-none-2026-11-26) und [ADR-077](#adr-077--laktose-hinweis-eigenes-urteil-neben-der-allergie-abgeleitet-aus-der-milch-liste-2026-12-23), ohne deren Entscheidungen zu ändern.

### Context

Die Prüfung übersah Alltägliches: „Brötchen“, „Mehl“, „Walnüsse“ und „Forelle“ meldeten nichts. Dazu las sie „frei“ immer als Verneinung des Worts davor, „Milch, frei von Zusätzen“ verlor so die Milch. Beides ist die gefährliche Richtung.

### Decisions

1. **Die Wörter kommen aus Wikidata (CC0) und einer eigenen Regelsammlung, von Hand ausgewählt.** Die Sammlung hat Sven beigesteuert; sie ist redaktionell zusammengestellt und fachlich nicht geprüft. Übernommen ist, was das Allergen benennt oder nach üblicher Rezeptur enthält, etwa Zaziki, Panko und Hoisin-Sauce, und auf Svens Wunsch auch, was es nur oft enthält, etwa „Gemüsebrühe“ für Sellerie, „Schokolade“ für Milch und „Currypulver“ für Senf. Fertige Gerichte wie Pizza oder Paella stehen selten in einer Zutatenliste und bleiben in der Regel draußen.
2. **Die Wortlisten bringen nur zusätzliche Treffer.** Kein bestehender Begriff und kein Ausschluss fällt weg, die neuen Ausschlüsse fangen nur Fehlalarme der neuen Begriffe ab. Darum ist „Nüsse“ keine Selbstbezeichnung (ADR-061): Sonst verlöre „Mandeln, ohne Nüsse“ den Treffer. Die Ausnahmen aus Anhang II der VO (EU) 1169/2011, etwa Glukosesirup aus Weizen, sind nicht abgebildet, denn sie nähmen Warnungen weg.
3. **`mehl` und `malz` gelten nur als ganzes Wort**, dazu einzelne Zusammensetzungen. Als Wortteil träfen sie „mehligkochend“, „Kartoffelmehl“ und „Butterschmalz“.
4. **Sojasauce meldet auch Gluten**, ebenso „Soja-Sauce“ und „soy sauce“, weil sie üblicherweise mit Weizen gebraut wird. „Glutenfreie Sojasauce“ räumt das ab.
5. **„frei von X“ verneint X, nicht das Wort davor.** Es gilt nur, wenn X das Teilstück beendet, sonst räumte „Käse, frei von Milchzucker“ die Milch ab, obwohl das Eiweiß bleibt. Erkannt wird die Wendung am Rohtext, weil `fold()` Komma und Bindestrich entfernt: „GMO-free, from soy“, „frei von Milch- und Fruchtzucker“ und „frei von Milch/Fruchtzucker“ sind keine Entwarnung. Ein getrenntes „frei“ vor „von“, „Haltung“, „laufend“ oder „range“ verneint das Wort davor nicht („eggs, free-range“).
6. **„nicht“, „not“ und „kein…“ heben jede Verneinung durch „-frei“, „-los“, „-ersatz“, „-alternative“ und „frei von“ im ganzen Text auf.** „Schokolade, nicht milchfrei“ meldet Milch. Dasselbe gilt neu für „nie“, „kaum“, „fast“, „weitgehend“, „never“ und ähnliche Wörter. „ohne“ und „vegan“ wirken weiter.
7. **„vegan“ und „pflanzlich“ verneinen nur tierische Allergene** (Milch, Ei, Fisch, Krebs- und Weichtiere). Vorher meldeten „vegane Nudeln“ kein Gluten und „vegane Mandelcreme“ keine Nüsse.
8. **Falsche Milch-Treffer wie „Kakaobutter“ und „Hafersahne“ bleiben.** Die App blendet ein Gericht nicht aus, sie warnt, und die Eltern entscheiden. Ein Ausschluss nähme dagegen auch echte Warnungen weg.

### Verworfen

- **Die API von Open Food Facts:** liefert zu einer Zutat keine Allergene und bräuchte Netz.
- **Eine Kopie ihrer Taxonomie:** Die Lizenz der Dateien ist ungeklärt. Sie diente nur zum Gegenprüfen.
- **Die Regelsammlung als JSON-Datei samt eigenem Matcher:** Das wäre ein zweites Vokabular neben [terms.ts](../features/meals/allergens/terms.ts) (ADR-014, Decision 2).

### Consequences

- **Mehr Rezepte zeigen „Enthält möglicherweise …“**, auch solche, die ohne den neuen Treffer als „nicht geprüft“ oder „sicher“ galten. Ein vager Zusammenhang („Currypulver“ und Senf) sieht dabei aus wie ein klarer Fund („Tahini“ und Sesam); eigene Stufen dafür sind ein eigener Schritt ([Roadmap](./roadmap.md)). Kein Treffer bleibt keine Entwarnung.
- **Neue Milch-Begriffe erreichen auch den Laktose-Hinweis**, Kasein eingeschlossen, obwohl es kaum Laktose enthält.
- **Fehlalarme in der sicheren Richtung bleiben:** „milchfreie Schokolade, nicht gesüßt“ meldet Milch, „Nudeln, frei von Gluten, Bio“ und „weitgehend glutenfreie Nudeln“ melden Gluten, „Kekse, frei von Nüssen“ meldet Nüsse.
- **Eine Lücke in der gefährlichen Richtung bleibt**, offen in [TODO.md](./TODO.md): „Käse ohne Milchzucker“ meldet weiterhin keine Milch, weil „ohne“ das Wortende nicht prüft.
- **„sugar free from milk“ erkennt nur eine feste Wortliste** vor „free“ (`FREE_CLAIM_RE` in [classify.ts](../features/meals/allergens/classify.ts)), denn „pasta free from gluten“ sieht genauso aus und ist eine Entwarnung. Ein Wort, das dort fehlt, räumt das Allergen ab.

## ADR-079 — Allergen-Warnstufen: ein Fund pro Allergen (2026-12-24)

### Status

Accepted. Setzt `feat/allergen-warnstufen` um. Spec: [2026-12-23-allergen-warnstufen-design.md](./superpowers/specs/2026-12-23-allergen-warnstufen-design.md). Ersetzt Decision 3 von [ADR-014](#adr-014--allergen-filter-eu-14-vokabular-vierwertiges-urteil-regelwerk-als-geteiltes-ts-modul-2026-08-14) (vier Zustände pro Rezept). Damit gilt auch die Auslösung in [ADR-018](#adr-018--der-meal-hero-zeigt-den-wochenplan-nicht-einen-ki-vorschlag-warnen-statt-verstecken-alternative-deterministisch-2026-08-25), Decision 4 (Tausch), und [ADR-043](#adr-043--essen-einplanen-schutz-über-die-gesehene-recipe_id-cache-patch-statt-overlay-ein-gemeinsamer-einplan-ablauf-2026-10-21), Decision 4 (Nachfrage), nicht mehr: Statt `unsafe`/`caution` zählt dort ein Fund ab „Spuren möglich“. Erweitert die Begriffslisten aus [ADR-078](#adr-078--allergen-wortlisten-aus-wikidata-frei-von--verneint-nach-vorn-2026-12-23).

### Context

Das Urteil galt einmal pro Rezept. Ein deklariertes Allergen verdeckte dadurch alle anderen: Bei deklarierter Milch und Tahini in den Zutaten sah eine Familie mit Milch- und Sesamallergie nur die Milch. Ein vager Zusammenhang („Currypulver“ und Senf) sah aus wie ein klarer Fund („Tahini“ und Sesam), und der Name des Gerichts zählte nicht.

### Decisions

1. **Jedes Allergen der Familie trägt am Rezept genau einen Fund** aus Key, Stufe und Beleg. `judgeRecipe` in [judge.ts](../features/meals/allergens/judge.ts) sammelt ihn aus Deklaration, Zutaten und Gerichtsname; die höchste Stufe gewinnt, bei Gleichstand die zuerst genannte Quelle.
2. **Vier Stufen in dieser Rangfolge: enthalten, möglicherweise enthalten, Spuren möglich, Rezeptur prüfen.** Spuren stehen vor „Rezeptur prüfen“, weil ein Spurenhinweis eine Angabe ist und ein schwacher Begriff eine Vermutung. „Allergene unbekannt“ erscheint an ungeprüften Rezepten ohne Fund, nach den Regeln aus [ADR-061](#adr-061--allergen-urteil-selbstbezeichnungen-und-teilstücke-allergens_classified_at-statt-none-2026-11-26). Es steht auch neben „Rezeptur prüfen“, wenn das der einzige Hinweis ist: Sonst läse sich „Rezeptur prüfen: Ei“ so, als wären die übrigen Allergien der Familie geklärt. Das weicht vom Entwurf ab, Sven hat es am 2026-12-24 so entschieden. Ein geprüftes Rezept ohne Fund bleibt ohne Zeichen, die App schreibt nie „sicher“.
3. **Ausgrauen, Nachfrage und Tausch hängen an einer Frage: Gibt es einen Fund ab „Spuren möglich“?** `needsWarning` beantwortet sie, kein Screen zählt Stufen selbst auf. „Rezeptur prüfen“ allein löst nichts davon aus, ein solches Rezept wird aber auch nicht als Tausch vorgeschlagen.
4. **Begriffe können schwach sein** (`Term.weak` in [terms.ts](../features/meals/allergens/terms.ts)). Trifft daneben ein starker Begriff desselben Allergens, ist der Fund stark. Kein Begriff, den es schon vor ADR-078 gab, ist schwach geworden.
5. **Gerichtsnamen haben eine eigene Liste** (`AllergenSpec.dish`), die nur für den Titel gilt. „Putenschnitzel“ ist als Zutat rohes Fleisch, als Gericht meist paniert.
6. **Führt das Rezept Zutaten, ergibt der Name allein höchstens „Rezeptur prüfen“.** Sonst warnte „Spaghetti Bolognese“ mit glutenfreien Spaghetti gerade bei den Rezepten, die für ein Kind mit Zöliakie gemacht sind. Ohne lesbare Zutaten ist der Name die einzige Angabe und zählt voll.
7. **Ein Spurenhinweis wird am Rohtext erkannt und durch ein Merkwort ersetzt.** Nach der Zerlegung an „und“ verlöre „Spuren von Nüssen und Soja“ das Soja. Ein Leerzeichen statt des Merkworts rückte „Butter (kann Spuren von Nüssen enthalten), Alternative: Öl“ zu „Butter Alternative“ zusammen, und das gälte als verneinte Butter. Meldet nur der unzerschnittene Text ein Allergen, bleibt es ein Fund. Der Hinweis endet an der Klammer, am Satzende und vor einer neuen Angabe („Zutaten“, „enthält“, „contains“): „may contain nuts, contains egg“ meldet Ei als möglicherweise enthalten, nicht als Spur.
8. **Orange ist hier Warnfarbe.** Sonst gehört es KI und Sprache. Sven hat die acht Töne je Theme in `design-system/` freigegeben; bestehende Werte sind unverändert. Die dunklen Flächen sind deckend, weil die Pille im Dashboard auf einem hellen Verlauf liegt. Jede Stufe steht auch als Wort da.
9. **Ein Ausschluss aus mehreren Wörtern gilt nicht über ein Trennzeichen hinweg.** Komma, Klammer und Zeilenumbruch gehen bei der Normalisierung verloren, darum galt „Reis, Mehl“ als Reismehl und meldete kein Gluten, „rice, milk“ keine Milch. Das war schon vor diesem Schritt so. Jetzt zählt der Rohtext; dadurch kommen nur Treffer dazu.

Begriffe und Einstufung stammen aus der Regelsammlung (Version 0.2.0), die schon ADR-078 nennt. Sie liegt nicht im Repo und ist fachlich nicht geprüft.

### Verworfen

- **Weiter eine Stufe pro Rezept, um zwei ergänzt:** Ein deklariertes Allergen verdeckte weiter die übrigen.
- **Die Regelsammlung samt Matcher einbauen:** Zusammengesetzte und englische Zutaten außerhalb der Datei fielen durch, und die Regeln für „frei von“ und „nicht“ müssten neu entstehen.

### Consequences

- **Ein Rezept nur mit „Rezeptur prüfen“ wird ohne Nachfrage eingeplant.** „Currypulver“ warnte vorher wie ein klarer Fund und ist jetzt nur noch ein Hinweis.
- **Ein Gerichtsname aus der Liste löst einen Hinweis aus, auch wenn die Zutaten unauffällig sind.** Ein solches Rezept fällt damit auch als Tausch im Dashboard weg.
- **Text nach einem Spurenhinweis zählt mit, solange der Hinweis nicht endet:** „Spuren von Senf, Butter“ meldet Milch als Spur, „Spuren von Senf enthalten, Butter“ ebenso, denn an „enthalten“ endet nur ein Hinweis, der mit „kann“ beginnt. Bei starken Begriffen ändert das nur die Beschriftung; ein schwacher warnt dadurch, wo er sonst nur „Rezeptur prüfen“ ergäbe.
- **Ab „Spuren möglich“ fehlt der Zusatz „Allergene unbekannt“.** Ein ungeprüftes Rezept mit „möglicherweise Milch“ sagt nicht, dass die übrigen Allergien der Familie ungeprüft sind. Es warnt aber schon selbst.
- **Neue Milch-Begriffe wie Laktalbumin erreichen auch den Laktose-Hinweis** ([ADR-077](#adr-077--laktose-hinweis-eigenes-urteil-neben-der-allergie-abgeleitet-aus-der-milch-liste-2026-12-23)).
- **Eine zweite Quelle mit eigener Legende, etwa ein Kita-Speiseplan, kann dieselben Stufen vergeben**, ohne dass Anzeige und Reaktionen sich ändern.

## ADR-080 — „ohne“ verneint nur, was es nennt (2026-12-25)

### Status

Accepted. Setzt `fix/allergen-ohne-wortteile` um. Spec: [2026-12-25-allergen-ohne-wortteile-design.md](./superpowers/specs/2026-12-25-allergen-ohne-wortteile-design.md). Schränkt für „ohne“ und „without“ Decision 1 von [ADR-061](#adr-061--allergen-urteil-selbstbezeichnungen-und-teilstücke-allergens_classified_at-statt-none-2026-11-26) ein und schließt die Lücke „Käse ohne Milchzucker“ aus den Consequences von [ADR-078](#adr-078--allergen-wortlisten-aus-wikidata-frei-von--verneint-nach-vorn-2026-12-23).

### Context

Ein verneinter Selbstbegriff räumt sein Allergen im ganzen Teilstück ab. Nach „ohne“ galt das auch, wenn er nur der Anfang eines längeren Worts war: „Käse ohne Milchzucker“ meldete keine Milch, „Lachs ohne Fischgräten“ keinen Fisch, „Tofu ohne Sojasauce“ kein Soja.

### Decisions

1. **„ohne X“ räumt nur ab, wenn X das ganze Allergen meint.** Das Genannte selbst bleibt verneint, auch wenn ein zweiter Begriff darin steckt („Reis ohne Milchschokolade“), andere Funde daneben zählen weiter. Das Ganze meint X als eigenes Wort, gebeugt oder mit einer Endung aus einer kurzen Liste wie „-produkte“ oder „-bestandteile“. Bei „-haltig“ entscheidet das Wort danach: „glutenhaltige Zutaten“ ja, „glutenhaltige Soße“ nein (`meansWhole` in [classify.ts](../features/meals/allergens/classify.ts)).
2. **Aufgezählt ist, was das Ganze meint, nicht, was nur ein Teil ist.** Fehlt ein Wort in der Liste, warnt die App einmal zu viel; andersherum übersähe sie ein Allergen.
3. **Der Bindestrich wird am Rohtext erkannt**, weil `fold()` ihn entfernt. „ohne Milch- und Fruchtzucker“ meint den Zucker, „ohne Milch- und Eiprodukte“ die ganze Milch: Es entscheidet das Wort, das den Strich ergänzt.
4. **Im Englischen zählen die folgenden Wörter mit**, weil es Zusammensetzungen getrennt schreibt („without milk sugar“). Ein Trennzeichen beendet die Angabe, auch ein Gedankenstrich mit Leerzeichen. Der trennt damit auch bei den Ausschlüssen aus [ADR-079](#adr-079--allergen-warnstufen-ein-fund-pro-allergen-2026-12-24), Decision 9: „Reis - Mehl“ ist kein Reismehl.
5. **Für den Laktose-Hinweis ist Milchzucker eine Selbstbezeichnung**, nur in der abgeleiteten Liste (`FOLDED_LACTOSE_SPEC`). „Käse ohne Milchzucker“ meldet Milch, aber keinen Laktose-Hinweis; dasselbe gilt für „frei von Milchzucker“.

### Verworfen

- **Eine Ausnahme nur für „Milchzucker“:** ließe Fisch, Soja, Nüsse und die übrigen Allergene offen.
- **„ohne“ wie „frei von“ behandeln:** „Nudeln ohne Gluten, Bio“ und „Käse ohne Milchprodukte“ würden wieder warnen.

### Consequences

- **Es kommen nur Warnungen dazu, keine fällt weg.** Einzige Verschiebung: Steht „ohne“ mitten in einem Spurenhinweis, kann aus „möglicherweise“ ein „Spuren möglich“ werden, das ebenso warnt. „Brot ohne Glutenzusatz“ meldet Gluten, denn kein Zusatz heißt nicht, dass nichts enthalten ist.
- **Fehlalarme in der sicheren Richtung:** „noodles without gluten 500 g“ meldet Gluten, weil ein weiteres Wort folgt.
- **Der Schrägstrich bleibt eine Lücke:** „Käse ohne Milch/Fruchtzucker“ räumt die Milch ab, weil „ohne Milch/Ei“ genauso aussieht und dort beides fehlt. Ebenso „Tofu ohne Soja Sauce“ mit Leerzeichen: Im Deutschen beendet es das Wort.

## ADR-081 — Copy-Deck dauerhaft offen, ein Test hält es mit den Katalogen gleich (2026-12-25)

### Status

Accepted. Setzt `feat/copy-deck` um. Spec: [2026-12-25-copy-deck-design.md](./superpowers/specs/2026-12-25-copy-deck-design.md). Hebt die Sperre von `docs/COPY.md` auf, die [ADR-076](#adr-076--auth-mails-reset-per-code-zum-eintippen-bestätigung-per-pkce-link-2026-12-23) zuletzt bestätigt hat, und löst Decision 8 von [ADR-065](#adr-065--live-sync-für-essensplan-und-aufgaben-eigene-mutationen-halten-das-nachladen-zurück-2026-12-01) ab.

### Context

`docs/COPY.md` sollte die Quelle aller Texte sein, war aber gesperrt. Die meisten Features schrieben ihre Texte deshalb nur in die Kataloge und vermerkten die Lücke in `docs/TODO.md`; am Ende fehlte mehr als die Hälfte. Seit dem 2026-12-23 machen Sven und Claude das Design zusammen, die Sperre schützte also niemandes Arbeit mehr.

### Decisions

1. **`docs/COPY.md` ist dauerhaft frei, Deck und Kataloge ändern sich im selben Commit.** Sven hat das am 2026-12-25 entschieden. Tokens, `patterns/*.md` und die übrigen Handoff-Dateien bleiben gesperrt.
2. **Der Abgleich ist ein Test, keine Erzeugung.** [catalogs.test.ts](../features/i18n/catalogs.test.ts) liest die Tabellen des Decks und meldet fehlende, unbekannte und abweichende Einträge sowie Tabellenzeilen, die er nicht lesen kann. `sample.*` bleibt nach [ADR-020](#adr-020--sample-daten-lesen-ihre-copy-aus-sample-und-bekommen-translate-injiziert-statt-das-globale-t-zu-greifen-2026-08-25) draußen.
3. **Der Hinweis nach einem abgelaufenen Einladungslink rät vom Gründen ab, wenn es schon eine Familie gibt.** Schritt 2 schaltet dann auf „Familie gründen“ um, und ein Konto gehört zu genau einer Familie: Wer dort aus Versehen gründet, kann mit diesem Konto nicht mehr beitreten.
4. **„E-Mail bestätigt“ hängt an einem Merker im Session-Store (`emailConfirmed`), nicht an einem Route-Parameter.** Beim Kaltstart leitet auch `AuthGate` auf den Login um; käme es nach dem Link-Handler, ginge ein Parameter verloren. Trägt ein Link von Supabase einen Code, ist die Adresse bestätigt, auch wenn das Gerät ihn nicht einlösen kann. Ist die Mail selbst abgelaufen, kommt kein Code, und der Hinweis erscheint nicht.
5. **Essen und Aufgaben zeigen `<SyncNotice />` wie Kalender und Dashboard.** Beide laden live nach, also können beide veralten.

### Verworfen

- **Einmalig nachtragen und wieder sperren:** Die Lücke wüchse mit dem nächsten Feature neu.
- **Das Deck aus den Katalogen erzeugen:** Damit wäre der Katalog die Quelle und das Deck nur eine Kopie.

### Consequences

- **Jede Textänderung braucht drei Dateien.** Der Test meldet jeden Unterschied zwischen Deck und Katalogen, aber keine vergessene Übersetzung: Wer nur den deutschen Text in Deck und `de.json` ändert, lässt den englischen an beiden Stellen gleich veraltet.
- **Das Deck enthält auch Texte ohne Aufrufer**, etwa für den Sprachassistenten. Sie beschreiben geplante Screens; der Test verlangt sie dann ebenso in den Katalogen.
- **Der Bestätigungs-Hinweis überlebt keinen Neustart.** Er liegt nur im Speicher, und ein gescheiterter Anmeldeversuch löscht ihn.

## ADR-082 — Pattern-Docs beschreiben die App, Geplantes ist markiert (2026-12-26)

### Status

Accepted. Setzt `docs/pattern-docs` um. Spec: [2026-12-25-pattern-docs-design.md](./superpowers/specs/2026-12-25-pattern-docs-design.md). Löst ab: Decision 8 von [ADR-023](#adr-023--onboarding-resume-ist-eine-karte-auf-dem-dashboard-kein-redirect-2026-08-28), aus [ADR-011](#adr-011--aufgaben-filter-client-seitig-überfällig-als-eigene-sektion-2026-08-12) die Beschriftung der Kachel in Decision 3 und die Consequence zu `useTasksByChild`, und Decision 2 von [ADR-017](#adr-017--vierter-slot-tab-im-essen-tab-bewusste-abweichung-von-patternsmealsmd-v1-2026-08-25).

### Context

Screens entstehen aus `patterns/<screen>.md`. Die Docs waren gesperrt, während die App weiterging: Freigegebene Abweichungen standen nur in `docs/TODO.md`, und Geplantes las sich wie Gebautes.

### Decisions

1. **Die Docs beschreiben den gebauten Stand, Geplantes trägt „Not built yet“.** Wo eine Entscheidung etwas Geplantes ersetzt hat, steht nur noch die Entscheidung.
2. **Sven hat `patterns/*.md` für diesen einen Durchgang freigegeben.** Danach gilt die Sperre wieder; jeder weitere Schritt braucht eine eigene Freigabe.
3. **Der Willkommens-Screen ist gelöscht.** Die Karte zum Fertigeinrichten deckt den Fall ab, `dashboard-empty.md` beschreibt jetzt sie. Der Dateiname bleibt, weil `docs/HANDOFF.md` ihn nennt.
4. **Aufgaben gibt es nur nach Fälligkeit.** Der Kind-Filter ersetzt die Ansicht pro Kind; die ungenutzte Gruppierung ist gelöscht. `docs/HANDOFF.md` nennt die Ansicht noch; es gilt dieser ADR.
5. **Die erste Stat-Kachel heißt „Fällig“ (EN „Due“).** Sie zählt Überfälliges mit, die Liste darunter trennt beides.
6. **Die Kalender-Legende führt kein „HA“.** Aufgaben erscheinen nicht im Kalender.
7. **Essen-Tab, Rezept und die 14 Allergie-Chips bleiben wie gebaut:** vier Tabs, Zeilen-Menü, Wochen-Pfeile, eine ungruppierte Chip-Reihe.
8. **Laktose steht in allen Docs als Unverträglichkeit**, nach [ADR-014](#adr-014--allergen-filter-eu-14-vokabular-vierwertiges-urteil-regelwerk-als-geteiltes-ts-modul-2026-08-14) Decision 5.

### Verworfen

- **Nur die gemeldeten Stellen berichtigen:** Der Rest der Docs wäre ungeprüft geblieben, und niemand hätte ihm angesehen, was stimmt.
- **Geplantes aus den Docs streichen:** Damit ginge das Design für Sprachassistent und KI-Planung verloren.

### Consequences

- **Wer einen Screen ändert, ändert sein Pattern-Doc nicht automatisch mit.** Solange die Sperre gilt, gehört die Abweichung nach `docs/TODO.md`, und die Docs laufen wieder auseinander.
- **Kein Test hält Docs und App gleich**, anders als beim Copy-Deck.

## ADR-083 — Die Fehleranzeige gehört dem ersten Laden (2026-12-26)

### Status

Accepted. Setzt `fix/fehleranzeigen` um, ohne Spec. Löst Decision 7 von [ADR-018](#adr-018--der-meal-hero-zeigt-den-wochenplan-nicht-einen-ki-vorschlag-warnen-statt-verstecken-alternative-deterministisch-2026-08-25) für den Fall ab, dass der Wochenplan schon geladen war.

### Context

React Query behält die Daten, wenn ein Neuladen scheitert, und setzt trotzdem `error`. Neun Screens prüften `error` zuerst: Ein kurzer Aussetzer ersetzte die Aufgabenliste, den Wochenplan oder ein offenes Formular durch eine Fehlerkarte. „Heute“, „Morgen vorbereiten“ und der Kalender behielten den Stand schon.

### Decisions

1. **Eine Fehleranzeige ersetzt nur einen Screen, der noch nie Daten hatte.** Direkte Abfragen prüfen dafür `isLoadingError`, die Hooks über Listen melden `hasData`.
2. **Die Hooks geben `error` weiter unverändert heraus.** „Aufgabe bearbeiten“ braucht ihn: Fehlt die Aufgabe in einer Liste, deren Neuladen scheiterte, ist sie nicht sicher gelöscht.
3. **Der Login nennt nur bei falschen Zugangsdaten eine Überschrift**, mit `auth.error.help` darunter. Jede andere Ursache steht allein da.

### Consequences

- **Ein gescheitertes Neuladen meldet sich nicht**, auch nicht nach dem Ziehen zum Aktualisieren. Dass Daten veraltet sein können, sagt nur `<SyncNotice />` in Dashboard, Kalender, Essen und Aufgaben.

## ADR-084 — Kalender-Monatsansicht: eigener Monatskopf, keine Sprachkarte, Typfarben je Design (2026-12-27)

### Status

Accepted. Erster von drei ADRs zu Roadmap-Schritt 16, ohne Spec, mit Sven am Simulator entschieden. Sven hat dafür die gesperrten Dateien `colors.ts`, `themes.ts` und [patterns/calendar.md](../patterns/calendar.md) freigegeben, das Pattern-Doc beschreibt den neuen Stand.

### Context

Monat und Jahr standen zweimal untereinander, die Punkte am heutigen Tag waren weiß auf weiß, und Schule, Familie und Essen sahen als kleine Punkte fast gleich aus. Die Karte „Termin per Sprache“ tat nichts und lag halb unter dem Mikrofon-Knopf. Die Monatspfeile hatten für Screenreader weder Rolle noch Namen.

### Decisions

1. **Der Tab heißt „Familien-Kalender“, ohne Untertitel.** Monat und Jahr stehen nur im Raster.
2. **Der Monatskopf ist eine eigene Komponente über dem `Calendar`** ([MonthHeader.tsx](<../app-sections/(tabs)/kalender/MonthHeader.tsx>)), nicht dessen `customHeader`: Das Wischen zwischen den Monaten läuft über den Originalkopf und fiele damit still aus.
3. **Die Karte „Termin per Sprache“ entfällt.** Der Weg zur Sprache ist der Mikrofon-Knopf.
4. **Jeder Termintyp hat einen Ton für hell und einen für dunkel**, Essen ist jetzt violett. Punkt, Balken und Symbol erreichen 3:1 auf der Karte (WCAG 1.4.11), und je zwei Typen bleiben auch bei Rot-Grün-Schwäche unterscheidbar. Für den Abstand zweier Farben kennt WCAG keine Schwelle, die Werte in [eventTones.test.ts](../design-system/eventTones.test.ts) sind unsere.
5. **Typfarben sind nie Textfarbe.** Text auf getönten Pillen steht in `ink`.

### Verworfen

- **Schule blau, Familie violett, Essen grün:** Blau hieß bisher Familie, der Wechsel hätte Gelerntes umgedreht.

### Consequences

- **Eine neue Typfarbe muss durch den Farbtest**, für beide Designs und gegen alle anderen Typen.
- **Tageszellen sind bei 320 pt weiter schmaler als 44.** Eintrag in [docs/TODO.md](./TODO.md).

## ADR-085 — Termin bearbeiten: Ganztägig umschalten, der Tag wandert in die Folgetermine, Kollisionen der ganzen Serie (2026-12-27)

### Status

Accepted. Spec: [2026-12-26-termin-formular-design.md](./superpowers/specs/2026-12-26-termin-formular-design.md). Löst ab: aus [ADR-070](#adr-070--kalender-weggefallene-occurrence-meldet-sich-als-toast-dieser-und-folgende-auf-einem-override-spaltet-am-nächsten-regel-termin-2026-12-08) in Decision 3 den Satz, eine reine Datumsänderung gelte nur für diese Occurrence, und in Decision 5 die sofortige Anzeige für genau diesen Fall; aus [ADR-035](#adr-035--der-override-vertrag-kandidaten-aus-event_exceptions-description-im-vertrag-2026-09-15) in Decision 4, dass `all_day` nicht im Override-Vertrag steht.

### Context

„Ganztägig“ ließ sich nur beim Anlegen wählen. Ein neues Datum verfiel unter „Alle Termine“ ohne Hinweis. Unter „Diesen und alle folgenden“ verschwand der auf einen anderen Wochentag gezogene Termin sogar, und die Serie blieb, wo sie war. Kollisionen prüfte das Formular nur für einen Termin der Serie.

### Decisions

1. **`all_day` ist das sechste Feld in `EventChanges` und im Override**, in jedem Umfang. Es bildet mit den Zeiten eine Einheit: Wer die Zeiten von einer Seite nimmt, nimmt auch `all_day` von dort, und im Konfliktvergleich zählt eine Abweichung als Abweichung von „Von“ und „Bis“. Es aus 00:00–23:59 abzuleiten hätte echte Termine mit diesen Zeiten verschluckt.
2. **Für den Server bleibt `all_day` optional.** Fehlt es bei einem Override mit eigenen Zeiten, ergänzt `apply_event_change` den bisherigen Wert, sonst erbte der Termin eine spätere Umstellung der Serie. Bestehende Overrides mit eigener Zeit bekommen den Wert in der Migration.
3. **Beim ersten Ausschalten eines ganztägigen Termins gilt 09:00–10:00**, danach kommen beim Hin- und Herschalten die vorigen Uhrzeiten zurück.
4. **Ein Banner sagt vor dem Speichern, dass unter „Alle Termine“ nur die Uhrzeit gilt**, sobald der Starttag einer Serie geändert ist, auch bei gleichem Wochentag. [ADR-032](#adr-032--alle-termine-verankert-die-serie-nicht-neu-2026-09-09) bleibt: „Alle“ verschiebt kein Datum.
5. **Unter „Diesen und alle folgenden“ wandert der Tag in die Folgetermine mit**, mit Override genauso wie ohne. Hat die Regel genau einen Wochentag, wandert der auch. Bei mehreren (Mo–Fr) rückt nur der bearbeitete Termin, denn er sagt nichts über die anderen Tage; die Serie läuft ab dem nächsten Regel-Tag weiter.
6. **Hat die Serie ein Enddatum und ist der neue Tag keiner ihrer Tage, wird aus dem Datum die Anzahl der Termine, die ab hier noch übrig waren.** Das Datum passt nur zu den alten Tagen und ließe hinten einen Termin wegfallen oder dazukommen. Liegt der neue Tag schon in der Serie, bleibt das Datum, sonst liefe sie über ihr Ende hinaus und brächte gelöschte Termine zurück.
7. **Verschiebt der erste Termin die ganze Serie, bleiben ihre Einzeländerungen nur, wenn die verschobene Serie jeden späteren Tag noch erzeugt** und keine auf dem neuen Tag liegt. Sonst fallen alle: Eine einzelne kann `apply_event_change` nicht löschen.
8. **Die Kollisionsprüfung sieht drei Monate der Serie**, gerechnet wie „Alle Termine“, weil der Umfang erst nach „Speichern“ feststeht. Sie beginnt am Regel-Tag des bearbeiteten Termins. Abgesagte Termine und Termine derselben Serie zählen nicht. Trifft es nur den Termin im Formular, bleibt der Text mit Titel und Uhrzeit.
9. **Die iOS-Datumsauswahl folgt Sprache und Design der App.** Englisch heißt dort britisch, weil die App in beiden Sprachen 24 Stunden zeigt. Datumsfelder zeigen den Wochentag nur im laufenden Jahr, sonst stattdessen die Jahreszahl; beides zusammen passt nicht ins Feld.

### Consequences

- **Wandert der Tag mit, zeigt der Kalender die Folgetermine erst nach der Antwort des Servers**, wie bei jedem verschobenen Schnitt ohne Override.
- **Eine um ganze Wochen nach hinten gezogene Serie mit Enddatum hat danach weniger Termine**, weil das Enddatum bleibt.
- **Ändert eine alte App-Version die Uhrzeit eines einzeln auf ganztägig gestellten Termins, bleibt er „Ganztägig“.** Das nächste Speichern mit der neuen App zieht es glatt.
- **Kollisionen nach drei Monaten meldet niemand**, und mit neuem Datum unter „Diesen und alle folgenden“ prüft die Vorschau noch die alten Tage. Eintrag in [docs/TODO.md](./TODO.md).
- **Auf Android folgt die Datumsauswahl weiter dem Gerät.** Eintrag in [docs/TODO.md](./TODO.md).

## ADR-086 — Der Konflikt-Dialog nennt, was „Deine Fassung speichern“ kostet (2026-12-27)

### Status

Accepted. Spec: [2026-12-27-konflikt-dialog-design.md](./superpowers/specs/2026-12-27-konflikt-dialog-design.md). Löst ab: aus [ADR-038](#adr-038--die-regel-im-konflikt-vergleich-ein-regel-vergleich-in-rulets-zwei-dialogzeilen-aus-vorhandenen-keys-2026-09-18) das „—“ als Serienende sowie die Consequences, dass der Dialog die Folgen nicht benennt und bei einer fremden Absage ohne Zeilen erscheint; aus [ADR-070](#adr-070--kalender-weggefallene-occurrence-meldet-sich-als-toast-dieser-und-folgende-auf-einem-override-spaltet-am-nächsten-regel-termin-2026-12-08) in Decision 1 den Dialog ohne Zeilen unter „Alle“ und die Consequence, dass ein auf beiden Seiten abweichendes Feld nur einmal erscheint.

### Context

Der Dialog fragte, welche Fassung gilt, sagte aber nicht, was die eigene kostet. Einzeln geänderte und abgesagte Termine fielen wortlos weg, ein fremdes Serienende stand als „—“ da, und bei einer fremden Absage blieb er unter „Alle Termine“ leer.

### Decisions

1. **Ein Warnsatz nennt die Zahl der Termine, die verloren gehen**, im Dialog und beim Regelwechsel auch im Formular. Gezählt wird, was `applyEditScope` gegen aufzeichnende Schritte wirklich löscht ([lostExceptions.ts](../features/calendar/lostExceptions.ts)), keine zweite Regel daneben. Unter „Diesen und alle folgenden“ zählt der bearbeitete Termin nicht mit, seinen Stand zeigen die Zeilen.
2. **Eine Zeile „Dieser Termin“ sagt, was mit ihm geschehen ist:** „Abgesagt“, „Nicht mehr in der Serie“ oder „Einzeln geändert“. Das letzte erscheint, wenn ein Regelwechsel eine neue fremde Einzeländerung löschte.
3. **Zeilen, die nur die Serie betreffen, heißen „…, folgende Termine“.** Weichen Termin und Serie im selben Feld ab, erscheinen beide Zeilen, bei gleichen Werten nur die erste. „Von“ und „Bis“ zeigen dort nur die Uhrzeit, solange beide Seiten am selben Tag liegen, weil das Datum nicht das der Folgetermine ist.
4. **Unter „Diesen und alle folgenden“ wird die Serien-Seite immer mitverglichen**, nicht nur bei einem Override. Ein eben fremd angelegter Override verdeckte sonst eine fremde Änderung an der Serie, und das stille Nachspeichern überschriebe sie.
5. **Still nachgespeichert wird nicht mehr, wenn dabei eine neue fremde Einzeländerung des bearbeiteten Termins verloren ginge.** Dann fragt der Dialog.
6. **Die eigene Fassung gilt auch am ersten Termin.** Trägt er eine fremde Einzeländerung, schreibt „Diesen und alle folgenden“ ihn zusätzlich einzeln. Andere Einzeländerungen der Serie bleiben.
7. **Ein offenes Formular bleibt bei fremder Absage oder Löschung stehen**, sonst wären die Eingaben weg. Was fehlt, meldet das Speichern; Schließen fragt „Änderungen verwerfen?“.
8. **Der abgedunkelte Hintergrund liegt im Dialog neben der Karte, nicht um sie herum.** Ein `Pressable` um eine `ScrollView` sperrt auf iOS deren Scrollen, die unteren Zeilen waren nicht erreichbar.
9. **Überschrift und Text scrollen mit den Zeilen, Warnsatz und Knöpfe bleiben stehen.** Die Karte wird nie höher als der Bildschirm. Bei großer Systemschrift läge der zweite Knopf sonst unter dem Rand.

### Verworfen

- **Beide Fassungen zusammenführen:** Es entstünde eine Serie, die niemand so eingegeben hat.

### Consequences

- **Die Zahl kann um eins zu hoch sein**, wenn die Regel den Tag einer alten Einzeländerung nicht mehr erzeugt oder deren Werte denen der Serie gleichen.
- **Selten erscheint der Dialog nur mit Warnsatz, ohne Vergleichszeilen:** Unter „Diesen und alle folgenden“ haben beide dasselbe geändert, und spätere Einzeländerungen fielen weg.
- **Offen bleiben** eine neue fremde Einzeländerung an einem anderen Tag, doppelte Termine nach einer fremden Teilung der Serie, fremde Feldänderungen an einem Termin, der aus der Serie fällt, und Einzeländerungen vor einem nach hinten verschobenen Serienstart. Einträge in [docs/TODO.md](./TODO.md).

## ADR-087 — Türkis und Orange als Textfarbe: Stufe 800, Türkis dafür nachgedunkelt (2026-12-27)

### Status

Accepted. Sven hat beide Eingriffe in die gesperrten Token-Dateien freigegeben. Ohne Spec.

### Context

`primaryStrong` und `accentStrong` färben Links, den aktiven Tab, Pillen, gewählte Filter und Warnhinweise. Im hellen Design standen beide auf Stufe 700 und verfehlten die 4,5:1 der WCAG deutlich. Stufe 800 genügt bei Orange, bei Türkis nur auf weißen Karten, nicht auf dem App-Hintergrund und der hellen Türkis-Fläche.

### Decisions

1. **Beide Rollen stehen im hellen Design auf Stufe 800.** Das dunkle Design bleibt.
2. **Türkis 800 selbst ist etwas dunkler geworden (`#1D7A73`)**, im gleichen Farbton. Die Stufe benutzte vorher niemand. Ein eigener Wert in `themes.ts` neben der Palette hätte dasselbe geleistet, aber eine Stufe hinterlassen, die als Textfarbe nicht taugt.
3. **Ein Test hält 4,5:1 auf jeder Fläche, auf der die Töne als Text stehen**, und die Gleichheit mit `global.css` ([textTones.test.ts](../design-system/textTones.test.ts)).

### Consequences

- **Auf `bgRaised` tragen beide Töne keinen Text**, dort lägen sie unter 4,5:1. Wer das ändert, nimmt die Fläche in den Test auf und braucht einen dunkleren Ton.
- **Nebentext, Platzhalter und Statusfarben verfehlen die Schwelle weiter.** Eintrag in [docs/TODO.md](./TODO.md).

## ADR-088 — Nebentext, Platzhalter und Statusfarben im hellen Design dunkler (2026-12-27)

### Status

Accepted. Sven hat die Töne an Vorher-Nachher-Bildern gewählt und `themes.ts` und `colors.ts` dafür freigegeben. Ohne Spec. Löst den offenen Punkt aus [ADR-087](#adr-087--türkis-und-orange-als-textfarbe-stufe-800-türkis-dafür-nachgedunkelt-2026-12-27) ein.

### Context

Im hellen Design verfehlten auch Nebentext, Platzhalter, nicht gewählte Tabs, Fehlertexte und die Zahlen der Aufgaben-Kacheln die 4,5:1 der WCAG.

### Decisions

1. **Nebentext und Platzhalter rücken je eine Grau-Stufe dunkler**, `inkSecondary` auf 500, `inkTertiary` auf 400. Stufe 400 ist dafür auf `#616875` nachgedunkelt, damit sie auch auf `bgRaised` genügt.
2. **`success`, `warning` und `danger` stehen im hellen Design auf Stufe 700**, Grün 700 ist dafür auf `#047857` nachgedunkelt. Eigene Texttöne braucht es nicht: Die hellen Flächen haben eigene `…Soft`-Töne, und wo eine Statusfarbe selbst Fläche ist (Häkchen, gefüllter Knopf), steht Weiß darauf und gewinnt ebenfalls.
3. **Das Fach an einer Aufgabe steht in der Textfarbe**, die Typfarbe tönt nur die Fläche, wie bei den Terminpillen.

### Verworfen

- **Sanfter: Nebentext auf 400, Platzhalter auf dem alten Nebentext.** Beide wären kaum zu unterscheiden, und kleine Texte direkt auf dem App-Hintergrund blieben zu schwach.

### Consequences

- **Platzhalter heben sich weniger von echten Eingaben ab** als vorher.
- **Weiße Schrift auf Türkis, Orange und in Avataren sowie zwei Töne im dunklen Design bleiben zu schwach.** Einträge in [docs/TODO.md](./TODO.md).

## ADR-089 — Aufgeräumt wird beim Wechsel des Kontos, nicht am Knopf „Abmelden“ (2026-12-27)

### Status

Accepted. Spec: [2026-12-27-kalender-reste-design.md](./superpowers/specs/2026-12-27-kalender-reste-design.md).

### Context

Query-Cache und noch nicht bestätigte Terminänderungen leerte nur `useSignOut`. Eine Sitzung endet aber auch von selbst, etwa nach dem Abmelden auf einem anderen Gerät. Dann blieb alles stehen: ein offener Konflikt-Dialog über dem Login und die geladenen Daten im Speicher. Weil die Keys von Terminen, Aufgaben und Essensplänen weder Konto noch Familie tragen, sah ein Konto aus einer anderen Familie danach deren Aufgaben, und solange sie als frisch galten, lud die App nicht einmal neu.

### Decisions

1. **[useClearOnAccountChange](../app-sections/auth/useClearOnAccountChange.ts) leert, sobald die Konto-Id der Sitzung wechselt:** Konflikte, Toasts, Query-Cache, optimistische Termine und den Aufgabenfilter. `useSignOut` räumt nicht mehr selbst auf.
2. **Als Abo auf den `useSessionStore`, nicht als Effekt.** So ist geräumt, bevor `signOut` auflöst, und der Toast „Passwort gespeichert“ direkt danach bleibt stehen.
3. **Auch beim Anmelden.** Was ohne Sitzung noch eintrifft, erreicht das nächste Konto nicht. Bis dahin zeichnet `ConflictDialogHost` nichts.
4. **Geräumt wird, wenn die Sitzung weg ist, nicht wenn `signOut` gelingt.** Scheitert das Abmelden auf allen Geräten am Netz, behält auth-js die Sitzung, und die Daten bleiben. Beim Abmelden nur auf diesem Gerät (`local`) oder mit einem ungültigen Refresh-Token ist die Sitzung trotz Fehler weg, und es wird geräumt.

### Verworfen

- **Nur den Konflikt-Dialog leeren:** Die geladenen Daten der vorigen Familie blieben im Speicher.

### Consequences

- **Ein neuer Store mit Familiendaten auf Modulebene gehört in diesen Hook**, sonst überlebt sein Inhalt das Konto.
- **Läuft die Sitzung ab, während „Rückgängig“ noch offen ist, wird nicht gelöscht.** Der Eintrag ist nach dem nächsten Login wieder da.
- **Eine Antwort nach dem Ende der Sitzung kann weiter einen Fehler-Toast über den Login stellen.** Kommt sie erst nach der nächsten Anmeldung, erscheint auch ihr Konflikt-Dialog dort, und eine gescheiterte Änderung an Aufgaben oder Essensplan schreibt beim Zurückrollen die alte Liste in den Cache des neuen Kontos, bis das Nachladen danach sie ersetzt. Dafür müsste eine Anfrage über einen ganzen Login hinweg hängen. Eintrag in [docs/TODO.md](./TODO.md).

## ADR-090 — Termin aus dem Urlaub: „Hier“ oder „Zuhause“, Zuhause ist Berlin (2026-12-28)

### Status

Accepted. Ergänzt [ADR-033](#adr-033--serien-werten-in-wandzeit-aus-eventstimezone-kein-tzid-2026-09-09) und löst dort Punkt 6 ab, nach dem die Zone im Formular unsichtbar ist, samt der Folge „Ein Zonen-Picker fehlt weiterhin“. Ergänzt [ADR-049](#adr-049--stille-fehler-kein-rückfall-in-useevent-ganztägig-in-der-terminzone-allergien-unbekannt-statt-keine-2026-10-28), Punkt 2: Anlegen übergibt `deviceTimeZone()` oder `HOME_TIME_ZONE`. Spec: [2026-12-28-termin-zeitzone-design.md](./superpowers/specs/2026-12-28-termin-zeitzone-design.md).

### Context

Ein neuer Termin bekam immer die Zone des Handys, ohne dass die App es sagte. Wer von den Kanaren aus „15:00“ für den Zahnarzt zu Hause eintrug, hatte ihn dort um 16:00 im Kalender.

### Decisions

1. **Beim Anlegen steht unter den Uhrzeiten die Wahl „Hier / Zuhause“, wenn das Handy nicht in deutscher Zeit läuft.** Sie bestimmt Zone, ganze Tage, Wiederholung und Kollision des neuen Termins. Ein Satz darunter nennt die Uhrzeit in der jeweils anderen Zeit; Bearbeiten und Termin-Detail nennen unterwegs die deutsche. Satz und Zeile stehen nur da, wenn die Uhrzeit bei diesem Termin abweicht, und nie bei „Ganztägig“.
2. **„Zuhause“ ist fest `Europe/Berlin`**, an einer Stelle: [homeTimeZone.ts](../features/calendar/homeTimeZone.ts).
3. **Umgerechnet wird der ausgewertete Bereich, nicht die Eingabe.** Das Formular hält die eingetippte Uhrzeit wie bisher als Zeit des Geräts; `toHomeTime` in [homeTime.ts](../features/calendar/homeTime.ts) liest dieselbe Wanduhrzeit als deutsche. Die Uhrzeit-Auswahl bleibt auf allen Plattformen unberührt.
4. **„Hier“ ist vorausgewählt.** Ohne Zutun bleibt es beim bisherigen Verhalten, und der Kalender zeigt danach die Uhrzeit, die im Formular stand.
5. **Verglichen wird der Abstand, nicht der Name der Zone:** für die Wahl im Januar und im Juli, für Satz und Zeile am Termin selbst. Wien und Madrid gelten als zu Hause. Tunis weicht nur im Sommer ab und zeigt die Wahl trotzdem das ganze Jahr, weil eine im Winter angelegte Serie in den Sommer läuft.

### Verworfen

- **Freie Zonenwahl mit Suchliste:** ein Feld mehr für jeden Termin, das fast nie jemand braucht. Gebraucht wurde nur der Urlaubsfall.
- **Ein Zuhause pro Familie:** stimmt auch im Ausland, braucht aber eine Einstellung und eine Antwort für „noch nicht geladen“, „offline“ und „umgezogen“. Bleibt der Ausbauweg, `families.settings` ist dafür frei.
- **Ein Zuhause pro Handy:** falsch, wenn jemand die App im Urlaub einrichtet, und zwei Handys können sich widersprechen.
- **Die Auswahl selbst in deutscher Zeit zeigen** (`timeZoneName`): können iOS und Android, die Web-Fassung und jede Anzeige im Formular müssten eigens umgebaut werden.

### Consequences

- **Kalender, Dashboard und Kollisionshinweis zeigen weiter die Zeit am Ort des Handys.** Ein unter „Zuhause“ für 15:00 angelegter Termin steht auf den Kanaren um 14:00.
- **Die Zone eines bestehenden Termins bleibt, wie sie ist.** Ändern lässt sich nur die Uhrzeit. Eintrag in [docs/TODO.md](./TODO.md).
- **Familien außerhalb der deutschen Zeit sehen die Wahl immer**, mit einem für sie falschen Zuhause. Eintrag in [docs/TODO.md](./TODO.md).
- **Eine Uhrzeit, die es am Ort des Handys nicht gibt, lässt sich auch unter „Zuhause“ nicht eingeben**, siehe Punkt 3. Eintrag in [docs/TODO.md](./TODO.md).

## ADR-091 — Das Monatsraster nutzt die ganze Kartenbreite, 44 pro Tag ab 360 pt (2026-12-28)

### Status

Accepted. Ohne Spec, mit Sven an zwei Entwürfen entschieden. Löst aus [ADR-084](#adr-084--kalender-monatsansicht-eigener-monatskopf-keine-sprachkarte-typfarben-je-design-2026-12-27) die Folge ab, dass Tageszellen bei 320 pt als offener Punkt in der TODO-Liste stehen.

### Context

Ein Tag im Monatsraster war auf vielen Handys schmaler als die 44, die für Tippflächen gelten, bei 360 pt gut 39. Die Kalenderkarte sollte 8 Innenrand haben, bekam aber die 16 aus `Card`: Bei zwei `p-*`-Klassen gewinnt die spätere im erzeugten Stylesheet, nicht die spätere im `className`.

### Decisions

1. **Die Kalenderkarte hat seitlich keinen Innenrand.** Lage, Ecken und Rahmen bleiben wie bei jeder anderen Karte. Die Legende bringt ihren Rand selbst mit.
2. **Der Rand steht als Zahl im `style`, nicht als Klasse.** Er schlägt `p-4` ohne Wissen über die Reihenfolge im Stylesheet, und der Test rechnet damit die Spaltenbreite nach.
3. **Unter 360 pt darf ein Tag schmaler als 44 sein**, bei 320 pt sind es gut 38. Diese Breite kommt praktisch nur bei vergrößerter Anzeige vor, dort ist auch das Feld auf dem Glas entsprechend größer.

### Verworfen

- **Raster von Kante zu Kante:** erreicht 44 überall, sieht aber anders aus als die übrigen Karten, und auf Android beginnt am Bildschirmrand die Zurück-Geste.
- **Den Seitenrand der ganzen App verkleinern:** träfe jeden Screen für ein Problem im Kalender.
- **Tippflächen breiter als die Spalte:** Sie überlappten sich, ein Tipp träfe den Nachbartag.

### Consequences

- **Bei 360 pt bleibt kein Spielraum.** Mehr Rand am Screen, an der Karte oder im Raster bringt die Tage dort wieder unter 44; der Test in [KalenderScreen.jest.tsx](<../app-sections/(tabs)/kalender/KalenderScreen.jest.tsx>) fängt nur die Karte ab, die übrigen Ränder stehen darin als feste Zahlen.
- **Andere Karten mit `p-0` haben denselben wirkungslosen Innenabstand.** Eintrag in [docs/TODO.md](./TODO.md).

## ADR-092 — Systemdialoge folgen Design und Sprache der App (2026-12-28)

### Status

Accepted. Ohne Spec, mit Sven an einem Vergleich zweier Wege entschieden.

### Context

Datumsauswahl und Rückfragen (`Alert`) sind Dialoge des Systems und nahmen Design und Sprache vom Gerät. Auf einem dunkel gestellten Handy lag ein dunkler Dialog über der hellen App. Auf Android kamen dazu Monat und Wochentage in der Sprache des Geräts, die Woche ab Sonntag und eine AM/PM-Uhr neben „09:00“ im Formular. Auf iOS setzt `DateTimePickerSheet` Sprache und Design der Auswahl selbst, die Rückfragen folgten auch dort dem Gerät.

### Decisions

1. **Die App meldet ihr Design dem System** über `Appearance.setColorScheme`, auf iOS und Android. Das trifft alle Systemdialoge auf einmal, nicht nur die Datumsauswahl.
2. **Die Sprache meldet sie auf Android über ein eigenes Modul**, [modules/app-locale](../modules/app-locale), das `AppCompatDelegate.setApplicationLocales` aufruft. Die Datumsauswahl kennt auf Android keine Angabe für die Sprache, und keines der vorhandenen Pakete setzt sie.
3. **Gemeldet wird in `devicePreferences.ts`**, beim Hydrieren und in `chooseTheme`/`chooseLanguage`. Das sind die einzigen Stellen, an denen sich die Wahl ändert ([ADR-073](#adr-073--design-und-sprache-pro-gerät-gemerkt-der-kaltstart-wartet-hinter-dem-nativen-splash-und-im-gate-darauf-2026-12-15)); ein Effekt im `ThemeProvider` liefe zusätzlich vor dem Hydrieren mit dem falschen Wert.
4. **Das Modul setzt die Sprache nur, wenn sie von der geltenden abweicht.** Ab Android 13 merkt sich das System die Einstellung, und `getLocales()` liefert danach die App-Sprache statt der des Geräts. Immer zu setzen hieße, dass die App einem Wechsel der Gerätesprache nie mehr folgt.
5. **Uhr, Wochenbeginn und Knöpfe stehen als Props an der Auswahl:** immer 24 Stunden, immer Montag, „Abbrechen“ und „Fertig“ aus dem Copy-Deck.

### Verworfen

- **Nur Design und Props, ohne Modul:** kommt ohne eigenen nativen Code aus, mischt aber zwei Sprachen in einem Dialog, sobald App und Gerät auseinanderliegen.
- **Eine eigene Datumsauswahl in JavaScript:** folgte der App von selbst, müsste aber Bedienung, Screenreader und große Schrift nachbauen, die der Systemdialog mitbringt.
- **Die Bibliothek patchen:** träfe nur die Datumsauswahl und müsste mit jedem Update neu angesetzt werden.

### Consequences

- **Das Repo enthält zum ersten Mal eigenen nativen Code.** Nach dem Holen dieses Stands braucht Android einen neuen Debug-Build. Ein alter Build startet weiter, warnt im Log und zeigt den Dialog in der Sprache des Geräts.
- **Den Kotlin-Teil deckt kein Test ab.** Die CI kompiliert ihn und startet die App; ob die Sprache ankommt, zeigt nur ein Blick auf den Dialog, auch auf einem Gerät vor Android 13, wo AppCompat einen anderen Weg geht.
- **Steht das Gerät weder auf Deutsch noch auf Englisch, bleibt die App ab Android 13 bei Deutsch**, auch wenn das Gerät später auf Englisch wechselt, bis jemand die Sprache in der App wählt.

## ADR-093 — Dashboard und Kalender melden, wenn das erste Laden scheitert (2026-12-28)

### Status

Accepted. Setzt Teil 1 von Roadmap-Schritt 17 um, Spec [2026-12-28-dashboard-ehrlich-design.md](superpowers/specs/2026-12-28-dashboard-ehrlich-design.md). Löst für den Fehlerfall Decision 7 von [ADR-018](#adr-018--der-meal-hero-zeigt-den-wochenplan-nicht-einen-ki-vorschlag-warnen-statt-verstecken-alternative-deterministisch-2026-08-25) ab, ebenso das Schweigen der Prep-Karte aus ADR-019. Beim ersten Laden bleibt ein Abschnitt weiter leer.

### Context

Scheiterte das erste Laden, blieben „Heute“, „Was essen wir heute?“ und „Morgen vorbereiten“ leer, und der Kalender behauptete „Keine Termine an diesem Tag“. Beides verschwieg den Fehler, und einen Knopf für einen neuen Versuch gab es nicht.

### Decisions

1. **Jeder betroffene Abschnitt zeigt seine eigene Fehlerkarte** (`LoadErrorCard`), im Aussehen der Karten in Aufgaben und Essen.
2. **Jeder Knopf auf dem Dashboard lädt alle gescheiterten Abfragen neu**, auch die der Familie, die keine eigene Karte haben. Ohne Netz stehen drei Karten untereinander, ein Tipp reicht trotzdem.
3. **Die Karte hängt an `loadFailed`, nicht an `error`.** React Query setzt `error` zurück, sobald eine Abfrage ohne Daten neu startet; die Karte verschwände bei jedem Versuch und käme danach wieder. `errorUpdateCount` bleibt stehen. `loadFailed` wird beim Zeichnen gelesen, nie erst im Klick: React Query zeichnet nur bei gelesenen Feldern neu, der Zähler wäre dort veraltet.
4. **Aufgaben und Wochenplan schalten die Wiederholung von postgrest-js ab** (`.retry(false)`). Der Client wiederholt GET-Anfragen selbst mit wachsender Pause, und React Query verdoppelt das: Die Karte kam erst nach rund 15 Sekunden. Die Termine laufen über eine RPC und waren nie betroffen.
5. **Im Kalender steht die Karte über den Einträgen**, damit ein gerade angelegter Termin sichtbar bleibt. „Keine Termine an diesem Tag“ erscheint erst, wenn Daten da waren.

### Verworfen

- **Eine Sammelkarte oben:** ruhiger bei einem Totalausfall. Scheitert nur eine Abfrage, steht der Hinweis aber weit weg vom leeren Abschnitt, und die App bekäme ein zweites Fehlermuster.
- **Die Wiederholung global am Client abschalten:** träfe auch die `parents`-Abfrage, an der `AuthGate` entscheidet, ob jemand ins Onboarding muss.

### Consequences

- **Aufgaben- und Essen-Tab zeigen ihre Fehlerkarte ebenfalls früher**, denn sie nutzen dieselben Abfragen. Ein Aussetzer von wenigen Sekunden, den der Client bisher still überbrückte, ist dafür jetzt zu sehen.
- **Eine neue Listen-Abfrage mit Fehlerkarte braucht `.retry(false)`**, sonst wartet ihre Karte wieder rund 15 Sekunden.
