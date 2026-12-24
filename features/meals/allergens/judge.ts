import type { Ingredient, LocalizedText } from "../types";

import { scanIngredients, scanTitle } from "./classify";
import { ALLERGEN_KEYS, type AllergenKey } from "./keys";
import { isStronger, LEVELS, type AllergenLevel } from "./level";
import { isKnownDeclaredCode, keysForDeclaredCode } from "./terms";

/** Ein Allergen der Familie am Rezept: genau ein Fund pro Key, mit der höchsten Stufe. */
export interface AllergenFinding {
  readonly key: AllergenKey;
  readonly level: AllergenLevel;
  /** Was den Fund auslöste: Deklarationscode, Zutat oder Gerichtsname. */
  readonly evidence: string;
}

/**
 * `found` führt nie eine leere Liste; sortiert nach Stufe, darin in der
 * Reihenfolge von `ALLERGEN_KEYS`. `alsoUnverified`: Alle Funde sind nur `check`
 * und das Rezept ist ungeprüft. Dann steht „Allergene unbekannt" daneben, sonst
 * läse sich „Rezeptur prüfen: Ei" so, als wären die übrigen Allergien geklärt.
 * Ab „Spuren möglich" warnt das Rezept schon selbst.
 */
export type RecipeAllergenVerdict =
  | { readonly status: "safe" }
  | { readonly status: "unverified" }
  | {
      readonly status: "found";
      readonly findings: readonly AllergenFinding[];
      readonly alsoUnverified: boolean;
    };

/**
 * Wiegt der Fund schwer genug für eine Warnung? `check` ist nur ein Hinweis zum
 * Nachsehen. Die eine Stelle, an der diese Grenze steht.
 */
export function isWarningFinding(finding: AllergenFinding): boolean {
  return finding.level !== "check";
}

/** Gibt es einen Fund ab „Spuren möglich“? Steuert Ausgrauen, Nachfrage und Tausch. */
export function needsWarning(verdict: RecipeAllergenVerdict): boolean {
  return verdict.status === "found" && verdict.findings.some(isWarningFinding);
}

/** Die Funde je Stufe in Rangfolge, leere Stufen entfallen. */
export function groupByLevel(
  findings: readonly AllergenFinding[],
): { readonly level: AllergenLevel; readonly findings: readonly AllergenFinding[] }[] {
  return LEVELS.map((level) => ({
    level,
    findings: findings.filter((finding) => finding.level === level),
  })).filter((group) => group.findings.length > 0);
}

/**
 * Strukturell getypt statt an `RecipeRow` gebunden: die spätere
 * Klassifizierungs-Edge-Function reicht ein einfaches Objekt herein und muss
 * dafür nicht die halbe Datenbank-Typdatei importieren.
 */
export interface JudgeableRecipe {
  readonly title: LocalizedText;
  readonly contains_allergens: readonly string[] | null;
  /**
   * Wann das Rezept klassifiziert wurde, sonst `null`. Pflichtfeld, nicht
   * optional: ohne es ließe sich „geprüft, nichts gefunden" nicht von „nie
   * geprüft" unterscheiden — beides ist ein leeres `contains_allergens` —, und
   * jeder Aufrufer, der das Feld vergisst, läse still „nie geprüft". Nur der
   * Zeitstempel erlaubt `safe`; das Array hält allein, was gefunden wurde.
   */
  readonly allergens_classified_at: string | null;
  readonly ingredients: readonly Ingredient[];
}

/**
 * Das Urteil über ein Rezept für die Allergien einer Familie. Jeder Key bekommt
 * seinen eigenen Fund aus Deklaration, Zutaten und Gerichtsname, keiner
 * verdeckt einen anderen; bei gleicher Stufe zählt die erste Quelle als Beleg.
 * Sobald eine Zutat lesbar ist, ergibt der Name höchstens `check`: sonst würde
 * „Spaghetti Bolognese" mit glutenfreien Spaghetti zur Warnung. `safe` gibt es
 * nur für ein klassifiziertes Rezept (`allergens_classified_at`) ohne
 * unbekannten Code — außer für eine Familie ohne Allergien; ein Fund hängt nicht
 * am Zeitstempel, denn er gilt, auch wenn niemand ihn bestätigt hat.
 */
export function judgeRecipe(
  recipe: JudgeableRecipe,
  familyKeys: readonly AllergenKey[],
): RecipeAllergenVerdict {
  // Nichts zu prüfen — und ohne diesen Kurzschluss stünde bei jeder Familie
  // ohne Allergie-Eintrag überall "Allergene unbekannt".
  if (familyKeys.length === 0) return { status: "safe" };

  const relevant = new Set(familyKeys);
  const declaredCodes = recipe.contains_allergens ?? [];

  const strongest = new Map<AllergenKey, AllergenFinding>();
  const add = (finding: AllergenFinding) => {
    if (!relevant.has(finding.key)) return;
    const seen = strongest.get(finding.key);
    if (!seen || isStronger(finding.level, seen.level)) strongest.set(finding.key, finding);
  };
  let hasUnknownCode = false;

  for (const code of declaredCodes) {
    // Mehrzahl: ein mehrdeutiger Code wie `shellfish` meint Krebs- UND
    // Weichtiere und muss beide treffen.
    const keys = keysForDeclaredCode(code);
    // Ein Code, den wir nicht auflösen können, ist keine Entwarnung: er
    // könnte in einem fremden Vokabular genau das gesuchte Allergen benennen.
    if (keys.length === 0 && !isKnownDeclaredCode(code)) hasUnknownCode = true;
    for (const key of keys) add({ key, level: "contains", evidence: code });
  }

  scanIngredients(recipe.ingredients).forEach(add);

  const hasReadableIngredient = recipe.ingredients.some(({ name }) =>
    [name.de, name.en].some((text) => text?.trim()),
  );
  for (const match of scanTitle(recipe.title)) {
    add(hasReadableIngredient ? { ...match, level: "check" } : match);
  }

  // Die Heuristik kann Anwesenheit belegen, nie Abwesenheit. `safe` braucht
  // deshalb den Zeitstempel einer Klassifizierung — ein leeres Array allein
  // heißt nur „nichts deklariert" — und eine Deklaration, die wir ganz
  // verstehen: ein unbekannter Code könnte das gesuchte Allergen benennen.
  // `typeof` statt `!== null`: ein Objekt aus einer Datenbank ohne die Spalte
  // trägt `undefined`, und das muss geschlossen scheitern (unverified), nie
  // offen (safe).
  const verified = typeof recipe.allergens_classified_at === "string" && !hasUnknownCode;

  if (strongest.size > 0) {
    const inKeyOrder = ALLERGEN_KEYS.flatMap((key) => strongest.get(key) ?? []);
    return {
      status: "found",
      findings: groupByLevel(inKeyOrder).flatMap((group) => group.findings),
      alsoUnverified: !verified && !inKeyOrder.some(isWarningFinding),
    };
  }

  return { status: verified ? "safe" : "unverified" };
}

/**
 * Was `useFamilyAllergies` liefert — als Parameter, damit die Regel ohne React
 * testbar bleibt. `keys` gibt es nur im Zustand `known`: so kann kein Aufrufer
 * ein leeres Array als „keine Allergien" lesen, wenn die Daten fehlen.
 */
export type FamilyAllergyState =
  | { readonly kind: "known"; readonly keys: readonly AllergenKey[] }
  | { readonly kind: "loading" }
  | { readonly kind: "unknown" };

/** Der Teil einer TanStack-Query, den `familyAllergyKind` braucht. */
export interface AllergySource {
  readonly data: unknown;
  readonly error: unknown;
  readonly isFetching: boolean;
}

/**
 * Verdichtet die Query-Kette hinter den Familien-Allergien (Elternteil, Kinder,
 * Eltern) zu einem Zustand. Die erste passende Regel gewinnt:
 *
 * 1. irgendein `error` → `unknown`
 * 2. überall `data !== undefined` → `known` (`null` zählt: ein Elternteil ohne
 *    Zeile ist eine Antwort)
 * 3. irgendein `isFetching` → `loading`
 * 4. sonst → `unknown`
 *
 * Regel 3 nutzt `isFetching` statt `isLoading` und gilt über die **ganze**
 * Kette: Kinder und Eltern sind deaktiviert, bis das Elternteil seine
 * `family_id` liefert; in der Lücke dazwischen lädt keine von ihnen, die Kette
 * aber sehr wohl. Regel 4 fängt pausierte (Web offline) und deaktivierte
 * Queries ohne Daten ab — sie gelten bewusst als unbekannt, nicht als „lädt":
 * sonst wartete das Einplanen offline endlos.
 */
export function familyAllergyKind(sources: readonly AllergySource[]): FamilyAllergyState["kind"] {
  if (sources.some((source) => Boolean(source.error))) return "unknown";
  if (sources.every((source) => source.data !== undefined)) return "known";
  if (sources.some((source) => source.isFetching)) return "loading";
  return "unknown";
}

/**
 * Das Urteil **inklusive** des Zustands der Familien-Allergien.
 *
 * Ein leeres `keys` heißt für `judgeRecipe` „diese Familie hat keine Allergien"
 * und ergibt `safe` — bei `loading` und `unknown` wäre das eine Entwarnung, die
 * niemand geben kann. Bei einem Gesundheitsfeature ist das die falsche
 * Richtung: solange wir es nicht wissen, sagen wir „Allergene unbekannt".
 *
 * Die Regel steht hier statt in jedem Screen, der urteilt — sonst hätte sie ab
 * dem zweiten Aufrufer zwei Definitionen, die auseinanderlaufen können.
 */
export function judgeWithAllergyState(
  recipe: JudgeableRecipe,
  allergies: FamilyAllergyState,
): RecipeAllergenVerdict {
  if (allergies.kind !== "known") return { status: "unverified" };
  return judgeRecipe(recipe, allergies.keys);
}

/** Der schmale Boolean für Aufrufer ohne Bedarf an Nuancen — etwa die KI-Vorschlagslogik. */
export function isRecipeSafeForFamily(
  recipe: JudgeableRecipe,
  familyKeys: readonly AllergenKey[],
): boolean {
  return judgeRecipe(recipe, familyKeys).status === "safe";
}

/**
 * Die betroffenen Keys — als `AllergenKey`, nicht als Rezept-Code: lokalisierte
 * Labels gibt es nur für die Keys (`onb.s4.allergies.<key>`), ein rohes `wheat`
 * hätte keinen Katalog-Eintrag fürs Badge.
 */
export function matchedAllergens(
  recipe: JudgeableRecipe,
  familyKeys: readonly AllergenKey[],
): AllergenKey[] {
  const verdict = judgeRecipe(recipe, familyKeys);
  if (verdict.status !== "found") return [];
  return verdict.findings.map((finding) => finding.key).sort();
}
