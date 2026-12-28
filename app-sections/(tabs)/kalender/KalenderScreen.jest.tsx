import { fireEvent, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { touchTarget } from "@/design-system";
import {
  setCalendarLocale,
  toDaySegments,
  type CalendarOccurrence,
  type DaySegment,
} from "@/features/calendar";
import { renderScreen } from "@/testing/renderScreen";

import { KalenderScreen } from "./KalenderScreen";

let mockSegments: DaySegment[] = [];
let mockLoadFailed = false;
let mockHasData = true;
let mockIsLoading = false;
const mockRefetch = jest.fn();

jest.mock("@/features/calendar", () => ({
  ...jest.requireActual<typeof import("@/features/calendar")>("@/features/calendar"),
  useFamilyEvents: () => ({
    segments: mockSegments,
    hasData: mockHasData,
    loadFailed: mockLoadFailed,
    isLoading: mockIsLoading,
    refetch: mockRefetch,
  }),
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

function occurrence(minutes: number): CalendarOccurrence {
  const startAt = new Date(2026, 9, 30, 18);
  return {
    eventId: "evt-1",
    occurrenceKey: "2026-10-30",
    occurrenceDate: "2026-10-30",
    timezone: "Europe/Berlin",
    startAt,
    endAt: new Date(startAt.getTime() + minutes * 60_000),
    title: "Raclette-Abend",
    description: null,
    location: null,
    allDay: false,
    childId: null,
    parentId: null,
    isException: false,
    isRecurring: false,
    version: "v1",
    rrule: { freq: null, interval: 1, byweekday: null, count: null, until: null },
    type: {
      slug: "meal",
      color: "#34D399",
      iconName: "utensils",
      labelDe: "Essen",
      labelEn: "Meal",
    },
  };
}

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

describe("KalenderScreen Kopf", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 9, 30, 12), advanceTimers: true });
    setCalendarLocale("de");
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("heißt „Familien-Kalender“ und nennt den Monat nur im Kalender", async () => {
    await renderScreen(<KalenderScreen />, { language: "de" });
    expect(screen.getByText("Familien-Kalender")).toBeTruthy();
    expect(screen.getAllByText("Oktober 2026")).toHaveLength(1);
  });

  it.each([
    ["Nächster Monat", "November 2026", "Sonntag, 15. November"],
    ["Vorheriger Monat", "September 2026", "Dienstag, 15. September"],
  ])("„%s“ blättert Titel und Raster", async (button, title, day) => {
    await renderScreen(<KalenderScreen />, { language: "de" });
    expect(screen.queryByRole("button", { name: day })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: button }));
    expect(screen.getByText(title)).toBeTruthy();
    expect(screen.getByRole("button", { name: day })).toBeTruthy();
  });
});

describe("KalenderScreen Raster", () => {
  // jest legt kein Layout an, deshalb rechnet der Test die Spalte aus den Rändern
  // nach. Die Karte zählt mit den 16 aus `Card`, solange kein Style sie überschreibt:
  // Ein kleineres `p-*` kommt gegen dessen `p-4` nicht an.
  it("lässt jedem Tag bei 360 Bildschirmbreite mindestens 44", async () => {
    await renderScreen(<KalenderScreen />);
    let card = screen.getByRole("button", { name: "Nächster Monat" });
    while (!String(card.props.className).includes("bg-card")) card = card.parent!;
    const { paddingHorizontal = 16 } = StyleSheet.flatten(card.props.style) ?? {};
    const edge = { screen: 20, border: 1, card: Number(paddingHorizontal), library: 5 };
    const column = (360 - 2 * (edge.screen + edge.border + edge.card + edge.library)) / 7;
    expect(column).toBeGreaterThanOrEqual(touchTarget.min);
  });
});

describe("KalenderScreen Dauer", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 9, 30, 12), advanceTimers: true });
    setCalendarLocale("de");
  });
  afterEach(() => {
    mockSegments = [];
    jest.useRealTimers();
  });

  it.each([
    [45, "45 Min."],
    [60, "1 Std."],
    [90, "1 Std. 30 Min."],
    [150, "2 Std. 30 Min."],
  ])("%i Minuten heißen „%s“", async (minutes, label) => {
    mockSegments = toDaySegments(
      [occurrence(minutes)],
      new Date(2026, 9, 1),
      new Date(2026, 9, 31, 23, 59),
    );
    await renderScreen(<KalenderScreen />, { language: "de" });
    expect(screen.getByText(label)).toBeTruthy();
  });
});

describe("KalenderScreen Spracheinstieg", () => {
  it("überlässt die Sprache dem Mikrofon-Knopf, ohne eigene Karte", async () => {
    await renderScreen(<KalenderScreen />);
    expect(screen.queryByText("Termin per Sprache")).toBeNull();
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

describe("KalenderScreen gescheitertes Laden", () => {
  const MESSAGE = "Termine konnten nicht geladen werden.";

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 9, 30, 12), advanceTimers: true });
    setCalendarLocale("de");
    mockLoadFailed = true;
    mockHasData = false;
    mockRefetch.mockClear();
  });
  afterEach(() => {
    mockLoadFailed = false;
    mockHasData = true;
    mockIsLoading = false;
    mockSegments = [];
    jest.useRealTimers();
  });

  it("zeigt die Karte statt „Keine Termine“, der Knopf lädt neu", async () => {
    await renderScreen(<KalenderScreen />);

    expect(screen.getByText(MESSAGE)).toBeTruthy();
    expect(screen.queryByText("Keine Termine an diesem Tag")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Erneut versuchen" }));
    expect(mockRefetch).toHaveBeenCalledTimes(1);
  });

  it("sperrt den Knopf während des erneuten Versuchs", async () => {
    mockIsLoading = true;
    await renderScreen(<KalenderScreen />);

    await fireEvent.press(screen.getByRole("button", { name: "Erneut versuchen" }));
    expect(mockRefetch).not.toHaveBeenCalled();
  });

  it("lässt einen schon vorhandenen Eintrag darunter stehen", async () => {
    mockSegments = toDaySegments(
      [occurrence(60)],
      new Date(2026, 9, 1),
      new Date(2026, 9, 31, 23, 59),
    );
    await renderScreen(<KalenderScreen />);

    expect(screen.getByText(MESSAGE)).toBeTruthy();
    expect(screen.getByText("Raclette-Abend")).toBeTruthy();
  });
});

describe("KalenderScreen ohne geladene Daten", () => {
  afterEach(() => {
    mockHasData = true;
  });

  // Erstes Laden, und im Browser offline: React Query pausiert, nichts scheitert.
  it("behauptet keinen freien Tag und zeigt keine Fehlerkarte", async () => {
    mockHasData = false;
    await renderScreen(<KalenderScreen />);

    expect(screen.queryByText("Keine Termine an diesem Tag")).toBeNull();
    expect(screen.queryByText("Termine konnten nicht geladen werden.")).toBeNull();
  });
});
