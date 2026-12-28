import { keepPreviousData, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { addDays } from "date-fns";
import { useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";

import type { Tables } from "@/features/supabase/database.types";
import type { RowsResponse } from "@/features/supabase/rows";

import { useIsSignedIn } from "@/features/auth/session";
import { loadFailed, useToday } from "@/features/shared";
import { supabase } from "@/features/supabase";

import type {
  MealPlanDay,
  MealPlanEntryRow,
  MealPlanEntryWithRecipe,
  MealSlot,
  NormalizedRecipeFilter,
  RecipeFilter,
  RecipeRow,
} from "./types";

import { escapeLike, normalizeRecipe } from "./normalize";
import { usePendingMealIds, withoutPendingMealDeletes } from "./pendingDeletes";
import { groupByDay, nextSlotBoundary, slotForTime, toDateKey, weekStartFor } from "./week";

const ENTRY_SELECT = "*, recipes(*)";

/**
 * Eine Zeile aus `ENTRY_SELECT`. Der generierte Typ hält das Embed für
 * nicht-null, weil `recipe_id` NOT NULL ist; RLS kennt er nicht (siehe
 * `MealPlanEntryWithRecipe`).
 */
type EntryRow = MealPlanEntryRow & { recipes: Tables<"recipes"> | null };

const DEFAULT_RECIPE_LIMIT = 50;

export const mealKeys = {
  /** Alles zum Meal-Planner. */
  all: ["meals"] as const,
  /**
   * Nur die Wochenpläne. Spätere Mutationen invalidieren hierüber alle Wochen,
   * ohne den langlebigen `recipe`-Cache mitzureißen — dieselbe Trennung wie
   * `taskKeys.familyRoot` gegenüber `taskKeys.all`.
   */
  plansRoot: ["meals", "plan"] as const,
  plan: (weekStart: string) => ["meals", "plan", weekStart] as const,
  recipesRoot: ["meals", "recipes"] as const,
  recipes: (filter: NormalizedRecipeFilter) => ["meals", "recipes", filter] as const,
  recipe: (id: string) => ["meals", "recipe", id] as const,
};

/** Was ein Allergen-Code sein darf — dieselbe Form wie `contains_allergens`. */
const ALLERGEN_CODE_PATTERN = /^[a-z0-9_-]+$/;

/**
 * Bringt einen Filter in die Form, die Cache-Key und Abfrage teilen. Ohne das
 * wären `{}` und `{ limit: 50 }` zwei Einträge für dieselbe Abfrage, und
 * `["milk","egg"]` ein dritter neben `["egg","milk"]`.
 *
 * Codes, die nicht auf `ALLERGEN_CODE_PATTERN` passen, werden verworfen statt
 * durchgereicht: Ein `,` würde in der Postgres-Array-Literalsyntax
 * `{a,b}` ein zweites Element aufmachen, `""` ergäbe das leere Literal `{}`
 * (matcht nichts), und `}` würde PostgREST mit 400 quittieren. Kein
 * Injection-Risiko — PostgREST bindet das geparste Array als Parameter —, aber
 * ein Verhaltensfehler, sobald ein freies "+ Andere"-Allergenfeld existiert
 * (docs/TODO.md).
 */
export function normalizeRecipeFilter(filter: RecipeFilter): NormalizedRecipeFilter {
  const codes = (filter.excludeAllergens ?? []).filter((code) => ALLERGEN_CODE_PATTERN.test(code));

  return {
    search: filter.search?.trim() ?? "",
    excludeAllergens: [...new Set(codes)].sort(),
    limit: normalizeLimit(filter.limit),
  };
}

/**
 * Nur positive Ganzzahlen erreichen `.limit()`. `??` allein reichte nicht: es
 * fängt bloß `null`/`undefined`, sodass `limit: 0` als `.limit(0)` durchging
 * und still eine leere Liste lieferte, während negative, gebrochene, `NaN`- und
 * `Infinity`-Werte PostgREST mit 400 quittierten.
 *
 * Bewusst ohne Obergrenze: eine solche wäre eine neue Richtlinie, und der
 * Aufrufer, der 5000 Rezepte anfordert, will sie auch.
 */
function normalizeLimit(limit: number | undefined): number {
  if (limit === undefined) return DEFAULT_RECIPE_LIMIT;
  return Number.isSafeInteger(limit) && limit > 0 ? limit : DEFAULT_RECIPE_LIMIT;
}

/**
 * Ein Wert innerhalb eines `.or(…)`-Ausdrucks.
 *
 * PostgREST trennt die Bedingungen an Kommas und den Operator am Punkt — ein
 * Suchbegriff, der `,`, `.`, `(` oder `)` enthält, risse den Ausdruck sonst
 * auseinander und quittierte mit 400. Doppelte Anführungszeichen schützen
 * davor; darin werden `"` und `\` mit Backslash maskiert. Der LIKE-Escape aus
 * `escapeLike` läuft davor und bleibt dabei erhalten.
 */
function quoteOrValue(value: string): string {
  return `"${value.replace(/["\\]/g, (char) => `\\${char}`)}"`;
}

/**
 * Die Einträge einer Kalenderwoche.
 *
 * Kein `family_id`-Filter: `meal_plan_entries` läuft mit `force row level
 * security` und `family_id = current_family_id()` auf allen vier Kommandos, die
 * Policy ist also die einzige Definition von "meine Familie". Ein Client-Filter
 * wäre eine zweite, die davon wegdriften kann.
 */
export async function fetchMealPlanWeek(weekStart: Date): Promise<MealPlanEntryWithRecipe[]> {
  const { data, error }: RowsResponse<EntryRow> = await supabase
    .from("meal_plan_entries")
    .select(ENTRY_SELECT)
    .gte("date", toDateKey(weekStart))
    .lte("date", toDateKey(addDays(weekStart, 6)))
    .order("date", { ascending: true })
    // Sonst kommt die Fehlerkarte erst nach rund 15 s, siehe `fetchFamilyTasks`.
    .retry(false);
  if (error) throw error;

  return (data ?? []).map(({ recipes, ...entry }) => ({
    ...entry,
    recipe: recipes ? normalizeRecipe(recipes) : null,
  }));
}

export async function fetchRecipeById(id: string): Promise<RecipeRow | null> {
  const { data, error } = await supabase.from("recipes").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? normalizeRecipe(data) : null;
}

/**
 * Der sichtbare Rezept-Pool, gefiltert.
 *
 * Gefiltert wird gegen `contains_allergens`, nicht gegen `diet_tags` — der
 * Spaltenkommentar in der Migration ist da eindeutig: `diet_tags` sind
 * UI-Badges, `contains_allergens` ist die Quelle der Wahrheit. `not(…, "ov", …)`
 * heißt "überlappt nicht" — eine *negierte* Overlap-Bedingung ist aber nicht
 * indexierbar, `recipes_contains_allergens_gin` bedient nur `&&`/`@>`/`<@`, also
 * scannt Postgres hier sequenziell. Die beiden anderen Teile des Query-Pfads
 * haben Indizes: die Titelsuche (`title->>de` und `title->>en`, je `ilike`)
 * nutzt die Trigram-Indizes `recipes_title_de_trgm_idx` und
 * `recipes_title_en_trgm_idx`, die Sortierung `recipes_created_at_id_idx`.
 */
export async function fetchRecipes(filter: NormalizedRecipeFilter): Promise<RecipeRow[]> {
  let query = supabase.from("recipes").select("*");

  if (filter.search) {
    // Beide Titelsprachen, nicht nur `de`: der Rezept-Browser rendert über
    // `localize()` sprachübergreifend, eine Suche nach "soup" muss die
    // angezeigte "Carrot soup" also auch finden. Bei einem nackten
    // jsonb-String ist `title->>de` zudem NULL, und `NULL ILIKE …` ist nie wahr.
    const pattern = quoteOrValue(`%${escapeLike(filter.search)}%`);
    query = query.or(`title->>de.ilike.${pattern},title->>en.ilike.${pattern}`);
  }
  if (filter.excludeAllergens.length > 0) {
    query = query.not("contains_allergens", "ov", `{${filter.excludeAllergens.join(",")}}`);
  }

  const { data, error }: RowsResponse<Tables<"recipes">> = await query
    .order("created_at", { ascending: false })
    // Tiebreaker: `created_at` defaults to transaction time, so a bulk insert
    // from the gustar.io worker shares one timestamp across a whole batch and
    // Postgres may return those rows in any order between calls. Same fix as
    // `byDueAsc`'s `id`-tiebreak in features/tasks/stats.ts.
    .order("id", { ascending: true })
    .limit(filter.limit);
  if (error) throw error;

  return (data ?? []).map(normalizeRecipe);
}

interface UseMealPlansResult {
  /** Immer sieben Tage, Mo–So. */
  data: MealPlanDay[];
  /** Ob die Woche je geladen war, siehe `UseFamilyEventsResult.hasData`. */
  hasData: boolean;
  /** Nie Daten und ein Versuch gescheitert, siehe `loadFailed` in features/shared. */
  loadFailed: boolean;
  isLoading: boolean;
  /** True während eines Pull-to-Refresh oder eines Hintergrund-Refetch. */
  isRefetching: boolean;
  error: unknown;
  /** Auf `() => void` verengt: Aufrufer reichen das direkt an `onRefresh`. */
  refetch: () => void;
}

/**
 * Der Wochenplan der Familie.
 *
 * `weekStart` wird selbst auf den Montag gezogen — ein Aufrufer, der irgendein
 * Datum aus der Woche übergibt, landet damit auf demselben Cache-Eintrag statt
 * einen siebten anzulegen.
 *
 * Einträge, deren Löschung noch im Undo-Fenster steht, sind ausgeblendet
 * (`usePendingMealIds`): Die Löschung wird verzögert statt zurückgerollt, das
 * Item ist bis dahin nur versteckt. `useTodaysMeal` erbt das.
 */
export function useMealPlans(weekStart: Date): UseMealPlansResult {
  const today = useToday();
  const signedIn = useIsSignedIn();
  const start = useMemo(() => weekStartFor(weekStart), [weekStart]);

  const query = useQuery({
    queryKey: mealKeys.plan(toDateKey(start)),
    queryFn: () => fetchMealPlanWeek(start),
    enabled: signedIn,
  });

  const pendingIds = usePendingMealIds();
  const data = useMemo(
    () => groupByDay(withoutPendingMealDeletes(query.data ?? [], pendingIds), start, today),
    [query.data, pendingIds, start, today],
  );

  return {
    data,
    hasData: query.data !== undefined,
    loadFailed: loadFailed(query),
    isLoading: query.isLoading,
    isRefetching: query.isRefetching,
    error: query.error,
    refetch: () => void query.refetch(),
  };
}

interface UseTodaysMealResult {
  /** `null`, wenn für diesen Slot nichts geplant ist — kein Fallback auf einen anderen. */
  entry: MealPlanEntryWithRecipe | null;
  /** `slotForTime` wählt nie `snack` — der Typ hält diese Garantie an einer Stelle. */
  slot: Exclude<MealSlot, "snack">;
  /** Ob die Woche je geladen war: Erst dann heißt `entry: null` „nichts geplant“. */
  hasData: boolean;
  /** Aus `useMealPlans` durchgereicht, ebenso `isLoading` und `refetch`. */
  loadFailed: boolean;
  isLoading: boolean;
  refetch: () => void;
}

/**
 * Der Slot der aktuellen Uhrzeit, neu berechnet sobald er sich ändert.
 *
 * Derselbe Aufbau wie `useToday`, aus demselben Grund: der Timer fängt die
 * Grenze, während die App im Vordergrund liegt, der `AppState`-Listener die
 * Grenzen, die im Hintergrund vergangen sind — JS-Timer schlafen dort und
 * feuern nie nach. Ohne beides bliebe „Was essen wir?" um 11:30 beim
 * Frühstück stehen, wenn der Screen um 10:58 geöffnet wurde.
 *
 * Der Slot behält seine Identität, solange er sich nicht ändert, damit der
 * Effekt nicht bei jedem Vordergrund-Wechsel neu aufsetzt.
 */
function useCurrentSlot(): Exclude<MealSlot, "snack"> {
  const [slot, setSlot] = useState(() => slotForTime(new Date()));

  useEffect(() => {
    const sync = () => {
      const current = slotForTime(new Date());
      setSlot((prev) => (prev === current ? prev : current));
    };

    // Die zusätzliche Sekunde verhindert, dass ein knapp zu früh feuernder
    // Timer sich auf ~0 ms neu stellt und in einer Schleife landet.
    const timer = setTimeout(sync, nextSlotBoundary(new Date()).getTime() - Date.now() + 1_000);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") sync();
    });

    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [slot]);

  return slot;
}

/**
 * Die Mahlzeit für jetzt — ein Selektor auf `useMealPlans`, keine eigene Query.
 * Heute liegt per Definition in der aktuellen Woche, der Cache-Eintrag existiert
 * also ohnehin; ein eigener Key wäre eine zweite Kopie derselben Zeile, die
 * keine spätere Mutation invalidiert. Analog zu `useTask` in features/tasks.
 */
export function useTodaysMeal(): UseTodaysMealResult {
  const today = useToday();
  const weekStart = useMemo(() => weekStartFor(today), [today]);
  const { data, hasData, loadFailed, isLoading, refetch } = useMealPlans(weekStart);
  const slot = useCurrentSlot();

  const entry = useMemo(() => data.find((day) => day.isToday)?.slots[slot] ?? null, [data, slot]);

  return { entry, slot, hasData, loadFailed, isLoading, refetch };
}

/**
 * Ein einzelnes Rezept — hier doch eine eigene Query, weil die Rezeptliste
 * gefiltert und limitiert ist: ein Rezept aus einem Wochenplan-Eintrag muss in
 * ihr nicht vorkommen. Pool-Rezepte sind serverseitig unveränderlich, daher der
 * lange `staleTime`.
 */
export function useRecipeById(id: string): UseQueryResult<RecipeRow | null, Error> {
  const signedIn = useIsSignedIn();
  return useQuery({
    queryKey: mealKeys.recipe(id),
    queryFn: () => fetchRecipeById(id),
    enabled: signedIn && !!id,
    staleTime: 5 * 60_000,
  });
}

/**
 * Der Rezept-Pool. `keepPreviousData`, damit die Liste beim Tippen nicht auf
 * `isLoading` zurückfällt und weiß blinkt.
 *
 * Der Filter wird pro Render neu normalisiert; React Query hasht Query-Keys
 * strukturell, ein frisches Objekt gleichen Inhalts trifft also denselben
 * Cache-Eintrag.
 */
export function useRecipes(filter: RecipeFilter = {}): UseQueryResult<RecipeRow[], Error> {
  const normalized = normalizeRecipeFilter(filter);
  const signedIn = useIsSignedIn();

  return useQuery({
    queryKey: mealKeys.recipes(normalized),
    queryFn: () => fetchRecipes(normalized),
    enabled: signedIn,
    placeholderData: keepPreviousData,
  });
}
