import { screen } from "@testing-library/react-native";

import { setCalendarLocale } from "@/features/calendar";
import { renderScreen } from "@/testing/renderScreen";

import { KalenderScreen } from "./KalenderScreen";

jest.mock("@/features/calendar", () => ({
  ...jest.requireActual<typeof import("@/features/calendar")>("@/features/calendar"),
  useFamilyEvents: () => ({ segments: [] }),
}));

jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useCurrentParent: () => ({ data: undefined }),
  useFamilyChildren: () => ({ data: [] }),
  useFamilyParents: () => ({ data: [] }),
}));

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn() }),
  router: { push: jest.fn() },
}));

describe("KalenderScreen Sprache", () => {
  beforeEach(() => {
    // Fr 30.10.2026 mittags: der Screen startet mit `new Date()`.
    jest.useFakeTimers({ now: new Date(2026, 9, 30, 12), advanceTimers: true });
    // Die Locale-Konfiguration ist global; jeder Test beginnt mit der Standardsprache.
    setCalendarLocale("de");
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("öffnet auf Englisch mit englischen Wochentagen", async () => {
    await renderScreen(<KalenderScreen />, { language: "en" });
    expect(screen.getAllByText("Mon", { includeHiddenElements: true }).length).toBeGreaterThan(0);
    expect(screen.queryAllByText("Mo", { includeHiddenElements: true })).toHaveLength(0);
  });

  it("Tagesüberschrift auf Englisch", async () => {
    await renderScreen(<KalenderScreen />, { language: "en" });
    expect(screen.getByText("Friday, October 30")).toBeTruthy();
  });

  it("Tagesüberschrift auf Deutsch", async () => {
    await renderScreen(<KalenderScreen />, { language: "de" });
    expect(screen.getByText("Freitag, 30. Oktober")).toBeTruthy();
  });
});

describe("KalenderScreen Legende", () => {
  it("zeigt Arzt, Schule, Sport, Familie und Essen, aber keine Aufgaben", async () => {
    await renderScreen(<KalenderScreen />);
    for (const label of ["Arzt", "Schule", "Sport", "Familie", "Essen"]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.queryByText("HA")).toBeNull();
  });
});
