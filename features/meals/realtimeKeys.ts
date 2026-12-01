import type { QueryKey } from "@tanstack/react-query";

import type { FamilyChange } from "@/features/realtime/normalize";

import { mealKeys } from "./queries";

/**
 * Welche Query-Keys eine eingehende Änderung veraltet.
 *
 * Die Wurzel `plansRoot` statt der Woche der Zeile: Eine Verschiebung wechselt
 * die Woche, und ein DELETE trägt nur die alte Zeile — die Wochen-Zuordnung
 * wäre Rechnerei für nichts, offene Wochen laden ohnehin nur, wenn sichtbar
 * (Spec §2). Nicht `mealKeys.all`: Das zöge den langlebigen Rezept-Cache mit.
 *
 * Der Schlüssel muss gleich der `mutationKey`-Wurzel der Plan-Mutationen oder
 * ein Präfix davon sein, sonst greift die Rückstellung eigener Echos nicht
 * (Spec §3).
 */
export function mealPlanInvalidationKeys(change: FamilyChange): QueryKey[] {
  return change.table === "meal_plan_entries" ? [mealKeys.plansRoot] : [];
}
