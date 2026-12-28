import { QueryClient, useQuery } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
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
  useFamilyTasks: jest.fn(),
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

/** Was die drei Daten-Hooks im Normalfall melden; Tests überschreiben Einzelnes. */
function eventsResult(overrides: Partial<ReturnType<typeof useFamilyEvents>> = {}) {
  return {
    data: [],
    segments: [],
    hasData: true,
    loadFailed: false,
    isLoading: false,
    refetch: jest.fn(),
    ...overrides,
  };
}

function tasksResult(overrides: Partial<ReturnType<typeof useFamilyTasks>> = {}) {
  return {
    data: [],
    hasData: true,
    loadFailed: false,
    isLoading: false,
    isRefetching: false,
    error: null,
    refetch: jest.fn(),
    ...overrides,
  };
}

function mealResult(overrides: Partial<ReturnType<typeof useTodaysMeal>> = {}) {
  return {
    entry: null,
    slot: "dinner" as const,
    hasData: false,
    loadFailed: false,
    isLoading: false,
    refetch: jest.fn(),
    ...overrides,
  };
}

// Vorgaben der überschreibbaren Mocks: kein Elternteil, keine Familie, kein Essensplan.
beforeEach(() => {
  jest.mocked(useFamilyTasks).mockReturnValue(tasksResult());
  jest.mocked(useCurrentParent).mockReturnValue({ data: undefined } as never);
  jest.mocked(useFamily).mockReturnValue({ data: undefined } as never);
  jest.mocked(useTodaysMeal).mockReturnValue(mealResult());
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
    jest.mocked(useFamilyEvents).mockReturnValue(eventsResult({ segments }));
    await renderScreen(<DashboardScreen />);

    expect(screen.getByTestId("dashboard-screen")).toBeTruthy();
  });

  it("Noch nie Daten: keine Liste, kein „alles ruhig“", async () => {
    jest.mocked(useFamilyEvents).mockReturnValue(eventsResult({ segments, hasData: false }));
    await renderScreen(<DashboardScreen />);

    expect(screen.queryByText("Elternabend")).toBeNull();
    expect(screen.queryByText(i18n.t("dash.today.empty"))).toBeNull();
  });

  it("Daten da, Tag leer: „alles ruhig“", async () => {
    jest.mocked(useFamilyEvents).mockReturnValue(eventsResult());
    await renderScreen(<DashboardScreen />);

    expect(screen.getByText(i18n.t("dash.today.empty"))).toBeTruthy();
  });
});

describe("DashboardScreen: Prep-Karte", () => {
  it("Neuladen der Aufgaben scheitert mit altem Stand → Karte bleibt", async () => {
    jest.mocked(useFamilyEvents).mockReturnValue(eventsResult());
    jest.mocked(useFamilyTasks).mockReturnValue(tasksResult({ error: new Error("offline") }));
    await renderScreen(<DashboardScreen />);

    expect(screen.getByText(i18n.t("dash.tomorrow.empty"))).toBeTruthy();
  });

  it("Aufgaben ohne Daten → keine Karte", async () => {
    jest.mocked(useFamilyEvents).mockReturnValue(eventsResult());
    jest.mocked(useFamilyTasks).mockReturnValue(tasksResult({ hasData: false }));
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
      jest.mocked(useFamilyEvents).mockReturnValue(eventsResult());
      jest.mocked(useFamilyTasks).mockReturnValue(tasksResult({ data: five }));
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
    jest.mocked(useFamilyEvents).mockReturnValue(eventsResult());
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
    const entry = { id: "m1", recipe_id: "r9", recipe: null } as never;
    jest.mocked(useTodaysMeal).mockReturnValue(mealResult({ entry, hasData: true }));
    await renderScreen(<DashboardScreen />);

    await fireEvent.press(screen.getByRole("button", { name: "Anderes Rezept wählen" }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/meal/pick",
      params: { date: "2026-10-30", slot: "dinner", entryId: "m1", seenRecipeId: "r9" },
    });
  });

  it("öffnet ohne Eintrag die Auswahl nur mit Tag und Mahlzeit", async () => {
    jest.mocked(useTodaysMeal).mockReturnValue(mealResult({ hasData: true }));
    await renderScreen(<DashboardScreen />);

    await fireEvent.press(screen.getByRole("button", { name: "Essen planen" }));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/meal/pick",
      params: { date: "2026-10-30", slot: "dinner" },
    });
  });
});

describe("DashboardScreen: gescheitertes Laden", () => {
  const EVENTS = "Termine konnten nicht geladen werden.";
  const TOMORROW = "Der Überblick für morgen konnte nicht geladen werden.";
  const MEAL = "Der Wochenplan konnte nicht geladen werden.";
  const failed = { hasData: false, loadFailed: true };
  const retries = () => screen.getAllByRole("button", { name: "Erneut versuchen" });

  beforeEach(() => {
    jest.mocked(useFamilyEvents).mockReturnValue(eventsResult());
  });

  it("Termine: Karte bei Heute und Morgen, kein „alles ruhig“", async () => {
    jest.mocked(useFamilyEvents).mockReturnValue(eventsResult(failed));
    await renderScreen(<DashboardScreen />);

    expect(screen.getByText(EVENTS)).toBeTruthy();
    expect(screen.getByText(TOMORROW)).toBeTruthy();
    expect(screen.queryByText(i18n.t("dash.today.empty"))).toBeNull();
  });

  it("nur Aufgaben: nur die Morgen-Karte, Heute zeigt Termine", async () => {
    jest.mocked(useFamilyEvents).mockReturnValue(eventsResult({ segments }));
    jest.mocked(useFamilyTasks).mockReturnValue(tasksResult(failed));
    await renderScreen(<DashboardScreen />);

    expect(screen.getByText(TOMORROW)).toBeTruthy();
    expect(screen.queryByText(EVENTS)).toBeNull();
    expect(screen.getByText("Elternabend")).toBeTruthy();
  });

  it("Essen: Karte mit dem Text des Wochenplans", async () => {
    jest.mocked(useTodaysMeal).mockReturnValue(mealResult(failed));
    await renderScreen(<DashboardScreen />);

    expect(screen.getByText(MEAL)).toBeTruthy();
  });

  it("ein Druck lädt alles Gescheiterte je einmal", async () => {
    const events = eventsResult(failed);
    const tasks = tasksResult(failed);
    const meal = mealResult(failed);
    jest.mocked(useFamilyEvents).mockReturnValue(events);
    jest.mocked(useFamilyTasks).mockReturnValue(tasks);
    jest.mocked(useTodaysMeal).mockReturnValue(meal);
    await renderScreen(<DashboardScreen />);

    await fireEvent.press(retries()[0]!);

    expect(events.refetch).toHaveBeenCalledTimes(1);
    expect(tasks.refetch).toHaveBeenCalledTimes(1);
    expect(meal.refetch).toHaveBeenCalledTimes(1);
  });

  it("ein Druck lädt auch eine gescheiterte Familien-Abfrage", async () => {
    const events = eventsResult(failed);
    const family = { data: undefined, errorUpdateCount: 1, refetch: jest.fn() };
    jest.mocked(useFamilyEvents).mockReturnValue(events);
    jest.mocked(useFamily).mockReturnValue(family as never);
    await renderScreen(<DashboardScreen />);

    await fireEvent.press(retries()[0]!);

    expect(events.refetch).toHaveBeenCalledTimes(1);
    expect(family.refetch).toHaveBeenCalledTimes(1);
  });

  // Mit echtem `useQuery`: React Query zeichnet nur neu, wenn sich ein beim Zeichnen
  // gelesenes Feld ändert. Ein festes Mock-Ergebnis zeigt das nicht.
  it("erreicht eine Familien-Abfrage, deren Scheitern nichts neu gezeichnet hat", async () => {
    const queryFn = jest
      .fn<Promise<{ name: string }>, []>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue({ name: "Familie Muster" });
    jest
      .mocked(useFamily)
      .mockImplementation(
        () => useQuery({ queryKey: ["family-test"], queryFn, retry: false }) as never,
      );
    jest.mocked(useFamilyEvents).mockReturnValue(eventsResult(failed));
    // Ohne die Konsolenmeldung von `createTestQueryClient`: Hier scheitert es mit Absicht.
    const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    await renderScreen(<DashboardScreen />, { queryClient });
    await waitFor(() => expect(queryClient.getQueryState(["family-test"])?.status).toBe("error"));

    await fireEvent.press(retries()[0]!);

    expect(queryFn).toHaveBeenCalledTimes(2);
    expect(await screen.findByText("Familie Muster · Freitag, 30. Oktober")).toBeTruthy();
  });

  it("eine geladene Familien-Abfrage lädt der Knopf nicht neu", async () => {
    const family = { data: { name: "Familie Muster" }, errorUpdateCount: 1, refetch: jest.fn() };
    jest.mocked(useFamilyEvents).mockReturnValue(eventsResult(failed));
    jest.mocked(useFamily).mockReturnValue(family as never);
    await renderScreen(<DashboardScreen />);

    await fireEvent.press(retries()[0]!);

    expect(family.refetch).not.toHaveBeenCalled();
  });

  it("was geladen ist, lädt der Knopf nicht neu", async () => {
    const events = eventsResult(failed);
    const meal = mealResult({ hasData: true });
    jest.mocked(useFamilyEvents).mockReturnValue(events);
    jest.mocked(useTodaysMeal).mockReturnValue(meal);
    await renderScreen(<DashboardScreen />);

    await fireEvent.press(retries()[0]!);

    expect(events.refetch).toHaveBeenCalledTimes(1);
    expect(meal.refetch).not.toHaveBeenCalled();
  });

  it("während des Versuchs bleiben die Karten, die Knöpfe sind gesperrt", async () => {
    const events = eventsResult({ ...failed, isLoading: true });
    const meal = mealResult({ ...failed, isLoading: true });
    jest.mocked(useFamilyEvents).mockReturnValue(events);
    jest.mocked(useTodaysMeal).mockReturnValue(meal);
    await renderScreen(<DashboardScreen />);

    expect(screen.getByText(EVENTS)).toBeTruthy();
    expect(screen.getByText(MEAL)).toBeTruthy();
    expect(screen.getByText(TOMORROW)).toBeTruthy();
    expect(retries()).toHaveLength(3);
    for (const button of retries()) await fireEvent.press(button);
    expect(events.refetch).not.toHaveBeenCalled();
    expect(meal.refetch).not.toHaveBeenCalled();
  });

  it("nur die Aufgaben laden erneut: die Morgen-Karte bleibt, ihr Knopf ist gesperrt", async () => {
    const tasks = tasksResult({ ...failed, isLoading: true });
    jest.mocked(useFamilyTasks).mockReturnValue(tasks);
    await renderScreen(<DashboardScreen />);

    expect(screen.getByText(TOMORROW)).toBeTruthy();
    await fireEvent.press(retries()[0]!);
    expect(tasks.refetch).not.toHaveBeenCalled();
  });

  it("beim ersten Laden steht keine Karte", async () => {
    const loading = { hasData: false, isLoading: true };
    jest.mocked(useFamilyEvents).mockReturnValue(eventsResult(loading));
    jest.mocked(useFamilyTasks).mockReturnValue(tasksResult(loading));
    jest.mocked(useTodaysMeal).mockReturnValue(mealResult(loading));
    await renderScreen(<DashboardScreen />);

    expect(screen.queryByRole("button", { name: "Erneut versuchen" })).toBeNull();
  });
});
