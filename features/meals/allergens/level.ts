/**
 * Die Warnstufen eines Allergens, stärkste zuerst: Die Reihenfolge ist die
 * Rangfolge, nach der bei mehreren Funden zum selben Key einer gewinnt.
 */
export const LEVELS = ["contains", "maybe", "traces", "check"] as const;

/**
 * `contains` kommt aus der Deklaration eines Rezepts; der Scanner vergibt nur
 * die übrigen Stufen, denn eine Begriffsliste belegt nichts sicher.
 */
export type AllergenLevel = (typeof LEVELS)[number];

/** Steht `a` in der Rangfolge vor `b`? */
export function isStronger(a: AllergenLevel, b: AllergenLevel): boolean {
  return LEVELS.indexOf(a) < LEVELS.indexOf(b);
}
