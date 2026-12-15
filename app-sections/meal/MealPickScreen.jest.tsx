import { act, fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import type { RecipeRow } from "@/features/meals";

import { mealKeys, normalizeRecipeFilter } from "@/features/meals";
import { refocus } from "@/testing/focusEffect";
import { createTestQueryClient, renderScreen } from "@/testing/renderScreen";
import { tapTwice } from "@/testing/tapTwice";

import { MealPickScreen } from "./MealPickScreen";

jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useCurrentParent: () => ({ data: { id: "p1", family_id: null } }),
}));

const mockPlanRecipe = jest.fn();
const mockPlanning = {
  allergiesLoading: false,
  busy: false,
  error: null as string | null,
};
let mockParams: Record<string, string> = {};

jest.mock("@/app-sections/meal/useMealPlanning", () => ({
  useMealPlanning: () => ({ planRecipe: mockPlanRecipe, ...mockPlanning }),
}));

jest.mock("expo-router", () => ({
  useFocusEffect:
    jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
      .useFocusEffectMock,
  useLocalSearchParams: () => mockParams,
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  Stack: { Screen: () => null },
}));

const nudeln: RecipeRow = {
  id: "r1",
  title: { de: "Nudeln mit Tomatensoße", en: "Pasta" },
  description: null,
  ingredients: [],
  instructions: [],
  contains_allergens: [],
  allergens_classified_at: null,
  created_at: "2026-09-01T00:00:00.000Z",
  created_by_family_id: null,
  diet_tags: [],
  difficulty: null,
  duration_min: 20,
  fetched_at: "2026-09-01T00:00:00.000Z",
  image_url: null,
  keywords: [],
  recipe_dedup_hash: "h1",
  servings: 4,
  source: "user_custom",
  source_external_id: null,
  source_url: null,
};

const suppe: RecipeRow = {
  ...nudeln,
  id: "r2",
  title: { de: "Linsensuppe", en: "Lentil soup" },
  recipe_dedup_hash: "h2",
};

function seededClient() {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(mealKeys.recipes(normalizeRecipeFilter({ search: "" })), [
    nudeln,
    suppe,
  ]);
  return queryClient;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { date: "2026-10-28", slot: "dinner" };
  mockPlanning.allergiesLoading = false;
  mockPlanning.busy = false;
  mockPlanning.error = null;
  mockPlanRecipe.mockResolvedValue("planned");
});

describe("MealPickScreen", () => {
  it("plant das getippte Rezept für Tag und Slot und schließt", async () => {
    await renderScreen(<MealPickScreen />, { queryClient: seededClient() });
    expect(screen.getByText("Abendessen · Mi, 28.10.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Nudeln mit Tomatensoße"));
    expect(mockPlanRecipe).toHaveBeenCalledWith({
      recipe: nudeln,
      date: "2026-10-28",
      slot: "dinner",
    });
    expect(router.back).toHaveBeenCalled();
  });

  it("bleibt offen, wenn nicht eingeplant wurde", async () => {
    mockPlanRecipe.mockResolvedValue("cancelled");
    await renderScreen(<MealPickScreen />, { queryClient: seededClient() });
    await fireEvent.press(screen.getByText("Nudeln mit Tomatensoße"));
    expect(router.back).not.toHaveBeenCalled();
  });

  it("ignoriert Tipps, solange die Allergien laden", async () => {
    mockPlanning.allergiesLoading = true;
    await renderScreen(<MealPickScreen />, { queryClient: seededClient() });
    await fireEvent.press(screen.getByText("Nudeln mit Tomatensoße"));
    expect(mockPlanRecipe).not.toHaveBeenCalled();
  });

  it("Während ein Pick läuft, sind die Rezeptzeilen deaktiviert", async () => {
    mockPlanning.busy = true;
    await renderScreen(<MealPickScreen />, { queryClient: seededClient() });
    const row = screen.getByRole("button", { name: /Nudeln mit Tomatensoße/ });
    expect(row).toBeDisabled();
    await fireEvent.press(row);
    expect(mockPlanRecipe).not.toHaveBeenCalled();
  });

  it("gibt das Ersetzen-Ziel mit, wenn die Route es trägt", async () => {
    mockParams = { date: "2026-10-28", slot: "dinner", entryId: "e1", seenRecipeId: "r0" };
    await renderScreen(<MealPickScreen />, { queryClient: seededClient() });
    await fireEvent.press(screen.getByText("Nudeln mit Tomatensoße"));
    expect(mockPlanRecipe).toHaveBeenCalledWith({
      recipe: nudeln,
      date: "2026-10-28",
      slot: "dinner",
      replaceTarget: { entryId: "e1", seenRecipeId: "r0" },
    });
  });

  it("zeigt einen Fehler des Einplanens als Zeile im Sheet", async () => {
    mockPlanning.error = "meals.error.generic";
    await renderScreen(<MealPickScreen />, { queryClient: seededClient() });
    expect(
      screen.getByText("Das hat leider nicht geklappt. Versuch es bitte noch einmal."),
    ).toBeTruthy();
  });

  it("schließt sofort bei ungültigem Datum", async () => {
    mockParams = { date: "kaputt", slot: "dinner" };
    await renderScreen(<MealPickScreen />, { queryClient: seededClient() });
    expect(router.back).toHaveBeenCalled();
  });

  describe("Sperre", () => {
    const nudelnRow = () => screen.getByRole("button", { name: /Nudeln mit Tomatensoße/ });

    it("Doppeltipp auf eine Zeile: eine Planung, ein Schließen", async () => {
      await renderScreen(<MealPickScreen />, { queryClient: seededClient() });
      await tapTwice(nudelnRow());
      expect(mockPlanRecipe).toHaveBeenCalledTimes(1);
      expect(router.back).toHaveBeenCalledTimes(1);
    });

    it("zwei Zeilen vor dem Render: nur die erste wird geplant", async () => {
      await renderScreen(<MealPickScreen />, { queryClient: seededClient() });
      const first = nudelnRow().props.onClick as (e: { nativeEvent: object }) => void;
      const second = screen.getByRole("button", { name: /Linsensuppe/ }).props.onClick as (e: {
        nativeEvent: object;
      }) => void;
      await act(() => {
        first({ nativeEvent: {} });
        second({ nativeEvent: {} });
      });
      expect(mockPlanRecipe).toHaveBeenCalledTimes(1);
      expect(mockPlanRecipe).toHaveBeenCalledWith(expect.objectContaining({ recipe: nudeln }));
    });

    it("Planung scheitert: erneuter Tipp plant", async () => {
      mockPlanRecipe.mockResolvedValue("failed");
      await renderScreen(<MealPickScreen />, { queryClient: seededClient() });
      await fireEvent.press(nudelnRow());
      await fireEvent.press(nudelnRow());
      expect(mockPlanRecipe).toHaveBeenCalledTimes(2);
    });

    it("Planung abgebrochen: erneuter Tipp plant", async () => {
      mockPlanRecipe.mockResolvedValue("cancelled");
      await renderScreen(<MealPickScreen />, { queryClient: seededClient() });
      await fireEvent.press(nudelnRow());
      await fireEvent.press(nudelnRow());
      expect(mockPlanRecipe).toHaveBeenCalledTimes(2);
    });

    it("nach planned wirkt eine Zeile erst nach refocus", async () => {
      await renderScreen(<MealPickScreen />, { queryClient: seededClient() });
      await fireEvent.press(nudelnRow());
      await fireEvent.press(nudelnRow());
      expect(mockPlanRecipe).toHaveBeenCalledTimes(1);
      await refocus();
      await fireEvent.press(nudelnRow());
      expect(mockPlanRecipe).toHaveBeenCalledTimes(2);
    });
  });
});
