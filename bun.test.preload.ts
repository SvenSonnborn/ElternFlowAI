// Test-only preload for `bun test`. Mocks the `react-native` core module so
// modules that transitively import it (e.g. the Supabase client via
// AsyncStorage + `Platform`) can be loaded under Bun without choking on
// React Native's Flow-typed entry file.
//
// Production runs (Metro/Expo) never touch this preload.

import { mock } from "bun:test";

// Feste Zone für die ganze Suite, damit ein Lauf nicht von der Shell abhängt:
// Bun läuft ohne `TZ` in UTC, übernimmt ein im Prozess gesetztes `TZ` aber
// sofort für `Date` und `Intl`. Berlin statt UTC, weil Sommerzeit und Versatz
// die Verwechslung von lokaler und UTC-Zeit sichtbar machen, die UTC verdeckte.
// Wächter: `testing/timeZone.test.ts`.
process.env.TZ = "Europe/Berlin";

// Unconditional, never `??=`: mise loads `.env.local` into every activated
// shell, and that file points at the LIVE project. With `??=` the real URL won,
// and any test that reached the module client (`@/features/supabase`) sent its
// requests to live — it happened once, with anonymous INSERTs that only failed
// on invalid fixture UUIDs. Tests must never reach a real backend. A test that
// needs one (the integration tests against the local stack) builds its own
// client with explicit local values instead of reading this env. The values
// still satisfy the client's boot guard, which throws when either is missing;
// `.invalid` is a reserved TLD and never resolves.
process.env.EXPO_PUBLIC_SUPABASE_URL = "https://test.supabase.invalid";
process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";

void mock.module("react-native", () => ({
  Platform: { OS: "web", select: <T>(o: { web?: T; default?: T }) => o.web ?? o.default },
  // Needed as a named export even by modules that never call it: importing a
  // name the mocked module doesn't define is a load-time error under Bun, so
  // `features/shared/useToday.ts` cannot be imported without this. Stubbing it
  // here keeps the real hook loadable in every suite; the alternative — each
  // suite mocking `@/features/shared` — patches a project module to work
  // around a gap in this third-party one.
  AppState: {
    currentState: "active",
    addEventListener: () => ({ remove() {} }),
  },
  // Same reason as `AppState`: `confirmDialog.ts` and `scopeDialog.ts` import
  // these names, and a named export missing from the mock is a load-time error,
  // so neither module could be imported in any suite without the stubs. Tests
  // that care about a call spy on it (`spyOn(Alert, "alert")`).
  Alert: { alert() {} },
  // Für `features/settings/devicePreferences.ts`, aus demselben Grund.
  Appearance: { setColorScheme() {} },
  ActionSheetIOS: { showActionSheetWithOptions() {} },
  // `design-system/ThemeProvider` importiert `View` als benannten Export; fehlt
  // er im Mock, scheitert das Laden. Ein Stub-Wert genügt, gerendert wird nie.
  View: "View",
  NativeModules: {},
  TurboModuleRegistry: { get: () => null, getEnforcing: () => ({}) },
  NativeEventEmitter: class {
    addListener() {
      return { remove() {} };
    }
    removeAllListeners() {}
  },
}));

void mock.module("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: () => Promise.resolve(null),
    setItem: () => Promise.resolve(),
    removeItem: () => Promise.resolve(),
  },
}));

// `expo-router` and `expo-linking` reach into native bridges at import time;
// stub them so modules that only need router.replace / Linking.addEventListener
// can be loaded under `bun test` without crashing.
void mock.module("expo-router", () => ({
  router: {
    replace: () => {},
    push: () => {},
    back: () => {},
  },
}));

void mock.module("expo-linking", () => ({
  getInitialURL: () => Promise.resolve(null),
  addEventListener: () => ({ remove() {} }),
}));

// `design-system/ThemeProvider` (über `useTheme` aus `features/calendar/hooks.ts`)
// importiert `vars` aus `nativewind`. Dessen Runtime liest beim Laden
// `Appearance.getColorScheme()` aus react-native, das der Mock oben nicht
// kennt, und bricht ab. Der Stub reicht, weil ein Test den Provider nie
// rendert: `vars` wird nur dort aufgerufen.
void mock.module("nativewind", () => ({
  vars: (v: Record<string, string>) => v,
}));

// Zweiter Import von `design-system/ThemeProvider`: `expo-status-bar` zieht
// `expo` herein, dessen Setup beim Laden `__DEV__` voraussetzt (Metro setzt es,
// Bun nicht). `StatusBar` rendert nur im Provider, den kein Test mountet.
void mock.module("expo-status-bar", () => ({
  StatusBar: () => null,
}));
