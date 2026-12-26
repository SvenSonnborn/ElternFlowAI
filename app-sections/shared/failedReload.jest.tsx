/**
 * Scheitert nur das Nachladen, bleibt der letzte Stand stehen; die Fehleranzeige
 * gehört dem ersten Laden. Ein Test für alle Screens, weil jeder die Regel selbst
 * umsetzt. Ohne Mocks der Abfragen: Unter jest wirft jeder Supabase-Zugriff
 * (Proxy in `testing/jest.setup.ts`), `refetchQueries` scheitert also wirklich.
 */
import type { ReactElement } from "react";

import { QueryClient } from "@tanstack/react-query";
import { act, screen } from "@testing-library/react-native";
import { subDays } from "date-fns";

import { AufgabenScreen } from "@/app-sections/(tabs)/aufgaben/AufgabenScreen";
import { DashboardScreen } from "@/app-sections/(tabs)/dashboard/DashboardScreen";
import { EssenScreen } from "@/app-sections/(tabs)/essen/EssenScreen";
import { FamilieScreen } from "@/app-sections/(tabs)/familie/FamilieScreen";
import { ChildProfileScreen } from "@/app-sections/child-profile/ChildProfileScreen";
import { EventDetailScreen } from "@/app-sections/event/EventDetailScreen";
import { ParentProfileScreen } from "@/app-sections/parent-profile/ParentProfileScreen";
import { RecipeScreen } from "@/app-sections/recipe/RecipeScreen";
import { TaskCreateScreen } from "@/app-sections/task/TaskCreateScreen";
import { calendarKeys } from "@/features/calendar/queries";
import i18n from "@/features/i18n";
import { mealKeys } from "@/features/meals";
import { taskKeys } from "@/features/tasks";
import { renderScreen } from "@/testing/renderScreen";

let mockParams: { id?: string } = {};

jest.mock("expo-router", () => ({
  router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn(), push: jest.fn() },
  Stack: { Screen: () => null },
  useFocusEffect:
    jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
      .useFocusEffectMock,
  useLocalSearchParams: () => mockParams,
  useNavigation: () => ({
    addListener: () => () => undefined,
    getState: () => ({ index: 0, routes: [{ key: "own-key" }] }),
  }),
  useRoute: () => ({ key: "own-key" }),
  usePreventRemove: () => undefined,
}));

jest.mock("@/app-sections/shared", () => ({
  ...jest.requireActual<typeof import("@/app-sections/shared")>("@/app-sections/shared"),
  useToast: () => ({ show: jest.fn(), dismiss: jest.fn() }),
}));

const TODAY = new Date(2026, 9, 30); // Freitag; die Woche beginnt am 26.10.
const STAMP = "2026-10-01T08:00:00.000Z";

const person = { color: "#14B8A6", allergies: [], intolerances: [], likes: [], dislikes: [] };
const parent = { ...person, id: "p1", family_id: "f1", name: "Anna", short: "A", locale: "de" };
const child = {
  ...person,
  id: "c1",
  family_id: "f1",
  name: "Mia",
  birthday: "2018-03-01",
  school: null,
  grade: null,
};
const recipe = {
  id: "r1",
  title: { de: "Linsensuppe", en: "Lentil soup" },
  description: null,
  ingredients: [],
  instructions: [],
  contains_allergens: [],
  allergens_classified_at: null,
  diet_tags: [],
  keywords: [],
  difficulty: null,
  duration_min: null,
  servings: null,
  image_url: null,
};
const mealEntry = { id: "m1", date: "2026-10-30", meal_slot: "lunch", recipe_id: "r1", recipe };
const task = {
  id: "t1",
  family_id: "f1",
  type_id: "type-1",
  child_id: null,
  title: "Mathe Seite 12",
  description: null,
  subject: null,
  due_date: "2026-10-30",
  due_time: null,
  is_done: false,
  completed_at: null,
  created_at: STAMP,
  updated_at: STAMP,
  task_types: null,
};
const taskType = {
  id: "type-1",
  family_id: null,
  slug: "hausaufgaben",
  label: { de: "Hausaufgabe", en: "Homework" },
  icon: "book",
  color: "mint",
  created_at: STAMP,
};
const event = {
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
  created_at: STAMP,
  updated_at: STAMP,
  event_types: null,
  event_exceptions: [],
};

const ME: Seed = [["currentParent", "test-user-id"], parent];
const WEEK: Seed = [mealKeys.plan("2026-10-26"), [mealEntry]];

type Seed = [key: readonly unknown[], data: unknown];
interface Case {
  name: string;
  ui: ReactElement;
  id?: string;
  seed: Seed[];
  /** Steht nur da, wenn der Screen die geladenen Daten zeigt. */
  shown: () => boolean;
  /** Text der Fehleranzeige; der Meal-Hero im Dashboard hat keine. */
  errorText?: string;
}

const hasText = (text: string) => screen.queryAllByText(text).length > 0;

const CASES: Case[] = [
  {
    name: "Aufgaben",
    ui: <AufgabenScreen />,
    seed: [[taskKeys.family(subDays(TODAY, 7).toISOString()), [task]]],
    shown: () => hasText("Mathe Seite 12"),
    errorText: "hw.loadError",
  },
  {
    name: "Essen",
    ui: <EssenScreen />,
    seed: [WEEK],
    shown: () => hasText("Linsensuppe"),
    errorText: "meals.plan.loadError",
  },
  {
    name: "Dashboard: Meal-Hero",
    ui: <DashboardScreen />,
    seed: [WEEK],
    shown: () => hasText("Linsensuppe"),
  },
  {
    name: "Rezept",
    ui: <RecipeScreen />,
    id: "r1",
    seed: [[mealKeys.recipe("r1"), recipe]],
    shown: () => hasText("Linsensuppe"),
    errorText: "recipe.loadError",
  },
  {
    name: "Familie",
    ui: <FamilieScreen />,
    seed: [
      ME,
      [["family", "f1", "children"], [child]],
      [["family", "f1", "parents"], [parent]],
      [["family", "f1", "invitations"], []],
    ],
    shown: () => hasText("Mia"),
    errorText: "familie.loadError",
  },
  {
    name: "Kinderprofil",
    ui: <ChildProfileScreen />,
    id: "c1",
    seed: [ME, [["child", "c1"], child]],
    shown: () => screen.queryByDisplayValue("Mia") !== null,
    errorText: "familie.loadError",
  },
  {
    name: "Elternprofil",
    ui: <ParentProfileScreen />,
    id: "p1",
    seed: [ME, [["parent", "p1"], parent]],
    shown: () => screen.queryByDisplayValue("Anna") !== null,
    errorText: "familie.loadError",
  },
  {
    name: "Termin-Detail",
    ui: <EventDetailScreen />,
    id: "e1",
    seed: [[calendarKeys.one("e1"), event]],
    shown: () => hasText("Elternabend"),
    errorText: "cal.error.generic",
  },
  {
    name: "Aufgabe hinzufügen",
    ui: <TaskCreateScreen />,
    seed: [[taskKeys.types, [taskType]]],
    shown: () => screen.queryByRole("radio", { name: "Hausaufgaben" }) !== null,
    errorText: "hw.loadError",
  },
];

/** Eigener Client ohne `onError`-Konsolenmeldung: Der Fehler ist hier der Prüfgegenstand. */
function silentClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
}

const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(0)));

describe("Fehleranzeige beim Laden", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 9, 30, 12), advanceTimers: true });
    // Die Fehler-Mapper melden den unbekannten Stub-Fehler, das ist hier erwartet.
    jest.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it.each(CASES)(
    "$name: Nachladen scheitert, der letzte Stand bleibt",
    async ({ ui, id, seed, shown, errorText }) => {
      mockParams = { id };
      const queryClient = silentClient();
      for (const [key, data] of seed) queryClient.setQueryData(key, data);
      await renderScreen(ui, { queryClient });
      expect(shown()).toBe(true);

      await act(() => queryClient.refetchQueries());

      for (const [key] of seed) expect(queryClient.getQueryState(key)?.status).toBe("error");
      expect(shown()).toBe(true);
      if (errorText) expect(hasText(i18n.t(errorText))).toBe(false);
    },
  );

  it.each(CASES)(
    "$name: erstes Laden scheitert, keine Daten behauptet",
    async ({ ui, id, shown, errorText }) => {
      mockParams = { id };
      await renderScreen(ui, { queryClient: silentClient() });
      await settle();

      expect(shown()).toBe(false);
      if (errorText) expect(hasText(i18n.t(errorText))).toBe(true);
      else expect(hasText(i18n.t("dash.meal.empty.title"))).toBe(false);
    },
  );
});
