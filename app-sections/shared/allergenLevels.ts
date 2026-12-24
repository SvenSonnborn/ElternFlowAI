import type { TFunction } from "i18next";

import type { AllergenFinding, AllergenLevel } from "@/features/meals";

// Aus dem Blatt-Modul, nicht aus dem Barrel `@/features/meals`: `recipeA11y` ist
// bun-getestet, und der Barrel zieht `@/features/auth` und nativewind herein.
import { groupByLevel } from "@/features/meals/allergens";

import type { PillTone } from "./Pill";

/** Der Farbton je Stufe, derselbe Name in `Pill`, `Text` und im Theme. */
export const allergenTone = {
  contains: "allergenContains",
  maybe: "allergenMaybe",
  traces: "allergenTraces",
  check: "allergenCheck",
} as const satisfies Record<AllergenLevel, PillTone>;

/** Eine Zeile pro Stufe, z. B. „Enthalten: Milch“. */
export function levelTitles(t: TFunction, findings: readonly AllergenFinding[]): string[] {
  return groupByLevel(findings).map((group) =>
    t(`meals.allergen.title.${group.level}`, {
      list: group.findings.map((finding) => t(`onb.s4.allergies.${finding.key}`)).join(", "),
    }),
  );
}
