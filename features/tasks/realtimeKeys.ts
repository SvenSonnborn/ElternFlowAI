import type { QueryKey } from "@tanstack/react-query";

import type { FamilyChange } from "@/features/realtime/normalize";

import { taskKeys } from "./keys";

/**
 * Welche Query-Keys eine eingehende Änderung veraltet.
 *
 * `familyRoot` statt `taskKeys.all`: `all` zöge `types` (eine Nachschlagetabelle
 * mit fünf Minuten `staleTime`, ohne Trigger) mit (ADR-030 Decision 7). Die
 * Wurzel statt eines einzelnen `family(doneSince)`-Keys, weil das Fenster vom
 * Gerät abhängt, nicht von der Zeile.
 *
 * Der Schlüssel muss gleich der `mutationKey`-Wurzel der Aufgaben-Mutationen
 * oder ein Präfix davon sein, sonst greift die Rückstellung eigener Echos
 * nicht (ADR-065).
 */
export function taskInvalidationKeys(change: FamilyChange): QueryKey[] {
  return change.table === "tasks" ? [taskKeys.familyRoot] : [];
}
