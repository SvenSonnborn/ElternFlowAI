import { act, fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo } from "react-native";

import type { DaySegment } from "@/features/calendar";
import type { EventWithRelations } from "@/features/calendar/expand";
import type { TaskWithType } from "@/features/tasks/types";

import { themes } from "@/design-system";
import { toDaySegments, useFamilyEvents } from "@/features/calendar";
import { expandEvents } from "@/features/calendar/expand";
import i18n from "@/features/i18n";
import { useFamilyTasks } from "@/features/tasks";
import { renderScreen } from "@/testing/renderScreen";

import { DashboardScreen } from "./DashboardScreen";

jest.mock("@/features/calendar", () => ({
  ...jest.requireActual<typeof import("@/features/calendar")>("@/features/calendar"),
  useFamilyEvents: jest.fn(),
}));

jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useCurrentParent: () => ({ data: undefined }),
  useFamilyChildren: () => ({ data: [] }),
  useFamilyParents: () => ({ data: [] }),
  useFamilyPendingInvitations: () => ({ data: [] }),
}));

jest.mock("@/features/meals", () => ({
  ...jest.requireActual<typeof import("@/features/meals")>("@/features/meals"),
  useTodaysMeal: () => ({ entry: null, slot: "dinner", isLoading: true, error: null }),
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

jest.mock("@/features/shared", () => ({
  ...jest.requireActual<typeof import("@/features/shared")>("@/features/shared"),
  // Aus dem Instant des Fixtures `event` abgeleitet, damit "heute" in jeder Zone
  // auf dessen lokalem Tag liegt.
  useToday: () => {
    const d = new Date("2026-10-30T18:00:00.000Z");
    d.setHours(9, 0, 0, 0);
    return d;
  },
}));

// `useFocusEffect` läuft hier einmal nach dem Mount; den Cleanup — „Tab verlassen“ —
// hält der Mock, damit ein Test ihn auslösen kann.
const mockFocusCleanups: (() => void)[] = [];
jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useFocusEffect: (cb: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual<typeof import("react")>("react");

    useEffect(() => {
      const cleanup = cb();
      if (cleanup) mockFocusCleanups.push(cleanup);
    }, [cb]);
  },
}));

jest.mock("@/app-sections/shared", () => ({
  ...jest.requireActual<typeof import("@/app-sections/shared")>("@/app-sections/shared"),
  useToast: () => ({ show: jest.fn(), dismiss: jest.fn() }),
}));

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
      due_date: "2026-10-31",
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
      mockFocusCleanups.length = 0;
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

      expect(spy).toHaveBeenCalledWith(expect.anything(), "focus");
      spy.mockRestore();
    });

    it("Verlassen des Tabs klappt wieder zu", async () => {
      await renderScreen(<DashboardScreen />);
      await fireEvent.press(screen.getByRole("button", { name: moreName() }));
      expect(screen.getByText("Aufgabe 5")).toBeTruthy();

      await act(() => mockFocusCleanups.forEach((cleanup) => cleanup()));

      expect(screen.queryByText("Aufgabe 4")).toBeNull();
      expect(screen.getByRole("button", { name: moreName() })).toBeTruthy();
    });
  });
});
