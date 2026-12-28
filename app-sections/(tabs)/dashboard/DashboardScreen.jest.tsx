import { act, fireEvent, screen } from "@testing-library/react-native";
import { addDays, format } from "date-fns";
import { router } from "expo-router";
import { AccessibilityInfo } from "react-native";

import type { DaySegment } from "@/features/calendar";
import type { EventWithRelations } from "@/features/calendar/expand";
import type { TaskWithType } from "@/features/tasks/types";

import { themes } from "@/design-system";
import { useCurrentParent, useFamily } from "@/features/auth";
import { toDaySegments, useFamilyEvents } from "@/features/calendar";
import { expandEvents } from "@/features/calendar/expand";
import i18n from "@/features/i18n";
import { useTodaysMeal } from "@/features/meals";
import { useFamilyTasks } from "@/features/tasks";
import { renderScreen } from "@/testing/renderScreen";

import { DashboardScreen } from "./DashboardScreen";

jest.mock("@/features/calendar", () => ({
  ...jest.requireActual<typeof import("@/features/calendar")>("@/features/calendar"),
  useFamilyEvents: jest.fn(),
}));

jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useCurrentParent: jest.fn(),
  useFamily: jest.fn(),
  useFamilyChildren: () => ({ data: [] }),
  useFamilyParents: () => ({ data: [] }),
  useFamilyPendingInvitations: () => ({ data: [] }),
}));

jest.mock("@/features/meals", () => ({
  ...jest.requireActual<typeof import("@/features/meals")>("@/features/meals"),
  useTodaysMeal: jest.fn(),
  useRecipeJudge: () => () => null,
  useReplaceMeal: () => ({ mutate: jest.fn(), isPending: false }),
  useMealAlternative: () => ({ data: null }),
}));

jest.mock("@/features/tasks", () => ({
  ...jest.requireActual<typeof import("@/features/tasks")>("@/features/tasks"),
  useFamilyTasks: jest.fn(() => ({
    data: [],
    hasData: true,
    isLoading: false,
    isRefetching: false,
    error: null,
    refetch: jest.fn(),
  })),
}));

// Aus dem Instant des Fixtures `event` abgeleitet, damit "heute" in jeder Zone
// auf dessen lokalem Tag liegt. Auch die Fixtures für "morgen" rechnen davon.
const mockToday = () => {
  const d = new Date("2026-10-30T18:00:00.000Z");
  d.setHours(9, 0, 0, 0);
  return d;
};
jest.mock("@/features/shared", () => ({
  ...jest.requireActual<typeof import("@/features/shared")>("@/features/shared"),
  useToday: () => mockToday(),
}));

// Der Screen hört auf `blur` seiner Navigation und liest den Tab-Zustand. Der Mock
// hält die Listener und den Zustand, damit ein Test beides vorgeben kann:
// `mockTabState.active` ist die Route, die im Tab-Navigator gerade aktiv ist.
const mockBlurListeners: (() => void)[] = [];
const mockTabState = { active: "dashboard-route" };
const mockNavigation = {
  addListener: (_event: "blur", cb: () => void) => {
    mockBlurListeners.push(cb);
    return () => {
      mockBlurListeners.splice(mockBlurListeners.indexOf(cb), 1);
    };
  },
  getState: () => ({ index: 0, routes: [{ key: mockTabState.active }] }),
};
jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useNavigation: () => mockNavigation,
  useRoute: () => ({ key: "dashboard-route" }),
}));

jest.mock("@/app-sections/shared", () => ({
  ...jest.requireActual<typeof import("@/app-sections/shared")>("@/app-sections/shared"),
  useToast: () => ({ show: jest.fn(), dismiss: jest.fn() }),
}));

// Vorgaben der überschreibbaren Mocks: kein Elternteil, keine Familie, kein Essensplan.
beforeEach(() => {
  jest.mocked(useCurrentParent).mockReturnValue({ data: undefined } as never);
  jest.mocked(useFamily).mockReturnValue({ data: undefined } as never);
  jest
    .mocked(useTodaysMeal)
    .mockReturnValue({ entry: null, slot: "dinner", hasData: false } as never);
});

/** Einzeltermin "Elternabend" heute (Fr 30.10.2026, 19:00 Berlin) als Tagessegment. */
const event: EventWithRelations = {
  id: "e1",
  family_id: "f1",
  type_id: "t1",
  child_id: null,
  parent_id: null,
  title: "Elternabend",
  description: null,
  location: null,
  start_at: "2026-10-30T18:00:00.000Z",
  end_at: "2026-10-30T19:30:00.000Z",
  all_day: false,
  timezone: "Europe/Berlin",
  rrule_freq: null,
  rrule_interval: 1,
  rrule_byweekday: null,
  rrule_count: null,
  rrule_until: null,
  created_by: null,
  created_at: "2026-09-01T00:00:00.000Z",
  updated_at: "2026-10-01T08:00:00.000Z",
  event_types: null,
  event_exceptions: [],
};
const windowStart = new Date(2026, 9, 1);
const windowEnd = new Date(2026, 10, 7);
const segments: DaySegment[] = toDaySegments(
  expandEvents([event], windowStart, windowEnd, themes.light),
  windowStart,
  windowEnd,
);

describe("DashboardScreen: Heute-Liste", () => {
  it("trägt die testID, auf die der E2E-Lauf nach dem Login wartet", async () => {
    const result = { data: [], segments, hasData: true, isLoading: false, error: null };
    jest.mocked(useFamilyEvents).mockReturnValue(result);
    await renderScreen(<DashboardScreen />);

    expect(screen.getByTestId("dashboard-screen")).toBeTruthy();
  });

  it("Neuladen gescheitert, alte Daten da: Heute zeigt den Termin", async () => {
    const result = {
      data: [],
      segments,
      hasData: true,
      isLoading: false,
      error: new Error("offline"),
    };
    jest.mocked(useFamilyEvents).mockReturnValue(result);
    await renderScreen(<DashboardScreen />);

    expect(screen.getByText("Elternabend")).toBeTruthy();
  });

  it("Noch nie Daten: keine Liste, kein „alles ruhig“", async () => {
    const result = {
      data: [],
      segments,
      hasData: false,
      isLoading: false,
      error: null,
    };
    jest.mocked(useFamilyEvents).mockReturnValue(result);
    await renderScreen(<DashboardScreen />);

    expect(screen.queryByText("Elternabend")).toBeNull();
    expect(screen.queryByText(i18n.t("dash.today.empty"))).toBeNull();
  });

  it("Daten da, Tag leer: „alles ruhig“", async () => {
    const result = {
      data: [],
      segments: [],
      hasData: true,
      isLoading: false,
      error: null,
    };
    jest.mocked(useFamilyEvents).mockReturnValue(result);
    await renderScreen(<DashboardScreen />);

    expect(screen.getByText(i18n.t("dash.today.empty"))).toBeTruthy();
  });
});

describe("DashboardScreen: Prep-Karte", () => {
  const tasksResult = {
    data: [],
    hasData: true,
    isLoading: false,
    isRefetching: false,
    error: null,
    refetch: jest.fn(),
  };

  it("Neuladen der Aufgaben scheitert mit altem Stand → Karte bleibt", async () => {
    jest.mocked(useFamilyEvents).mockReturnValue({ data: [], segments: [], hasData: true });
    jest.mocked(useFamilyTasks).mockReturnValue({ ...tasksResult, error: new Error("offline") });
    await renderScreen(<DashboardScreen />);

    expect(screen.getByText(i18n.t("dash.tomorrow.empty"))).toBeTruthy();
  });

  it("Aufgaben ohne Daten → keine Karte", async () => {
    jest.mocked(useFamilyEvents).mockReturnValue({ data: [], segments: [], hasData: true });
    jest.mocked(useFamilyTasks).mockReturnValue({ ...tasksResult, hasData: false });
    await renderScreen(<DashboardScreen />);

    expect(screen.queryByText(i18n.t("dash.tomorrow.empty"))).toBeNull();
  });

  describe("fünf Aufgaben für morgen", () => {
    const five: TaskWithType[] = [1, 2, 3, 4, 5].map((n) => ({
      id: `t${n}`,
      title: `Aufgabe ${n}`,
      due_date: format(addDays(mockToday(), 1), "yyyy-MM-dd"),
      due_time: `0${n}:00:00`,
      is_done: false,
      child_id: null,
      completed_at: null,
      completed_by: null,
      created_at: "2026-10-01T08:00:00Z",
      created_by: null,
      description: null,
      family_id: "f1",
      subject: null,
      type_id: "ty1",
      updated_at: "2026-10-01T08:00:00Z",
      task_types: null,
    }));
    const moreName = () => i18n.t("dash.a11y.prepMore", { count: 2 });

    beforeEach(() => {
      mockBlurListeners.length = 0;
      mockTabState.active = "dashboard-route";
      jest.mocked(router.push).mockClear();
      jest.mocked(useFamilyEvents).mockReturnValue({ data: [], segments: [], hasData: true });
      jest.mocked(useFamilyTasks).mockReturnValue({ ...tasksResult, data: five });
    });

    it("+2 weitere zeigt alle fünf und navigiert nicht", async () => {
      await renderScreen(<DashboardScreen />);

      expect(screen.getByText("Aufgabe 3")).toBeTruthy();
      expect(screen.queryByText("Aufgabe 4")).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: moreName() }));

      for (const n of [1, 2, 3, 4, 5]) expect(screen.getByText(`Aufgabe ${n}`)).toBeTruthy();
      expect(screen.queryByRole("button", { name: moreName() })).toBeNull();
      expect(router.push).not.toHaveBeenCalled();
    });

    it("Fokus springt auf den ersten neu sichtbaren Eintrag", async () => {
      const spy = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
      await renderScreen(<DashboardScreen />);

      await fireEvent.press(screen.getByRole("button", { name: moreName() }));

      // Der Knoten ist unter Jest die Instanz des View-Mocks (kein Host-Element);
      // er trägt das Label der Zeile in den Props. Kein `toHaveBeenCalledWith` auf
      // ihm: bei einem Fehlschlag baut Jest daraus ein zyklisches Diff.
      const [node, event] = spy.mock.calls.at(-1) ?? [];
      expect(
        (node as unknown as { props: { accessibilityLabel?: string } }).props.accessibilityLabel,
      ).toBe(i18n.t("dash.a11y.prepTask", { title: "Aufgabe 4" }));
      expect(event).toBe("focus");
      spy.mockRestore();
    });

    it("Wechsel auf einen anderen Tab klappt wieder zu", async () => {
      await renderScreen(<DashboardScreen />);
      await fireEvent.press(screen.getByRole("button", { name: moreName() }));
      expect(screen.getByText("Aufgabe 5")).toBeTruthy();

      mockTabState.active = "kalender-route";
      await act(() => [...mockBlurListeners].forEach((cb) => cb()));

      expect(screen.queryByText("Aufgabe 4")).toBeNull();
      expect(screen.getByRole("button", { name: moreName() })).toBeTruthy();
    });

    it("Ein Detail über den Tabs lässt die Karte offen", async () => {
      await renderScreen(<DashboardScreen />);
      await fireEvent.press(screen.getByRole("button", { name: moreName() }));

      // `blur` feuert, der Tab-Zustand zeigt aber weiter das Dashboard.
      await act(() => [...mockBlurListeners].forEach((cb) => cb()));

      expect(screen.getByText("Aufgabe 5")).toBeTruthy();
      expect(screen.queryByRole("button", { name: moreName() })).toBeNull();
    });
  });
});

describe("DashboardScreen: Namen und Mahlzeit", () => {
  beforeEach(() => {
    jest.mocked(router.push).mockClear();
    jest.mocked(useFamilyEvents).mockReturnValue({ data: [], segments: [], hasData: true });
  });

  it("grüßt mit dem Namen, nicht mit dem Avatar-Kürzel", async () => {
    const parent = { data: { id: "p1", name: "Anna", short: "AN", family_id: "f1" } };
    jest.mocked(useCurrentParent).mockReturnValue(parent as never);
    await renderScreen(<DashboardScreen />);

    expect(screen.getByText(/, Anna$/)).toBeTruthy();
    expect(screen.queryByText(/, AN$/)).toBeNull();
  });

  it("nennt im Untertitel die echte Familie", async () => {
    jest.mocked(useFamily).mockReturnValue({ data: { name: "Familie Muster" } } as never);
    await renderScreen(<DashboardScreen />);

    expect(screen.getByText("Familie Muster · Freitag, 30. Oktober")).toBeTruthy();
  });

  it("zeigt ohne Familiennamen nur das Datum", async () => {
    await renderScreen(<DashboardScreen />);

    expect(screen.getByText("Freitag, 30. Oktober")).toBeTruthy();
  });

  it("ersetzt einen Eintrag ohne sichtbares Rezept", async () => {
    jest.mocked(useTodaysMeal).mockReturnValue({
      entry: { id: "m1", recipe_id: "r9", recipe: null },
      slot: "dinner",
      hasData: true,
    } as never);
    await renderScreen(<DashboardScreen />);

    await fireEvent.press(screen.getByRole("button", { name: "Anderes Rezept wählen" }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/meal/pick",
      params: { date: "2026-10-30", slot: "dinner", entryId: "m1", seenRecipeId: "r9" },
    });
  });
});
