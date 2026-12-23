// Laktose-Intoleranz: ein Hinweis neben dem Allergie-Urteil, keine fünfte Stufe
// darin. Eine Allergie warnt vor dem Milcheiweiß, eine Intoleranz weist auf den
// Milchzucker hin; „laktosefrei" entlastet nur die zweite (ADR-014, ADR-077).

import type { Ingredient } from "../types";

import { scanLactose } from "./classify";

/** Der Wert in `children.intolerances` und `parents.intolerances`. */
export const LACTOSE_INTOLERANCE = "lactose";

/** Wie `AllergyBearer`: strukturell getypt, damit das Modul ohne Datenbank-Typen auskommt. */
export interface IntoleranceBearer {
  readonly intolerances: string[] | null;
}

/**
 * Trägt jemand in der Familie die Laktose-Intoleranz? `intolerances` ist ein
 * freies `text[]`; andere Werte (Fructose, Histamin) zählen bewusst nicht, weil
 * sie sich aus Zutatenlisten nicht verlässlich ableiten lassen.
 */
export function hasLactoseIntolerance(rows: readonly IntoleranceBearer[]): boolean {
  return rows.some((row) => row.intolerances?.includes(LACTOSE_INTOLERANCE));
}

/**
 * Die erste Zutat, die den Hinweis auslöst, im Original — oder `null`.
 *
 * `null` heißt „kein Hinweis", **nicht** „laktosefrei": Die Begriffsliste kann
 * Anwesenheit belegen, nie Abwesenheit. Eine Oberfläche darf daraus keine
 * Entwarnung machen.
 *
 * Liest nur die Zutaten, nicht `contains_allergens`: Der Code `milk` meint dort
 * das Eiweiß und steht auch an einem Rezept mit laktosefreier Milch. Sagt nur
 * eine Sprachfassung „laktosefrei", bleibt der Hinweis, wie bei `scanIngredients`.
 */
export function lactoseHint(
  ingredients: readonly Ingredient[],
  lactoseIntolerant: boolean,
): string | null {
  if (!lactoseIntolerant) return null;

  for (const { name } of ingredients) {
    for (const variant of [name.de, name.en]) {
      const evidence = variant?.trim();
      if (evidence && scanLactose(evidence)) return evidence;
    }
  }
  return null;
}
