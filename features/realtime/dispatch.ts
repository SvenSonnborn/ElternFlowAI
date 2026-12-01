/**
 * Die einzige Datei der Sync-Schicht, die weiß, welche Query-Keys eine
 * Feature-Tabelle bei einer Änderung veraltet. Nicht die einzige, die
 * überhaupt Features kennt — `useFamilyRealtime.ts` importiert
 * `@/features/auth` und `@/features/supabase`, aber für Auth-Session und
 * Client, nicht für Query-Keys.
 *
 * Der Kanal ist familienweit (ADR-030 Decision 2); welche Query-Keys eine
 * Änderung veraltet, weiß nur das besitzende Feature. Die Alternative — eine
 * Registry, bei der jedes Feature sich beim Modul-Laden anmeldet — wäre ein
 * impliziter Seiteneffekt beim Import und in Tests schwerer zu fassen als
 * dieser explizite Aufruf.
 *
 * Jeder Mapper-Schlüssel muss gleich der `mutationKey`-Wurzel der eigenen
 * Mutationen oder ein Präfix davon sein, sonst greift die Rückstellung
 * eigener Echos nicht (Spec §3).
 */
import type { QueryKey } from "@tanstack/react-query";

import { calendarKeys } from "@/features/calendar/queries";
import { calendarInvalidationKeys } from "@/features/calendar/realtimeKeys";
import { mealKeys } from "@/features/meals/queries";
import { mealPlanInvalidationKeys } from "@/features/meals/realtimeKeys";
import { taskKeys } from "@/features/tasks/keys";
import { taskInvalidationKeys } from "@/features/tasks/realtimeKeys";

import type { FamilyChange } from "./normalize";

import { mergeInvalidationKeys } from "./coalesce";

const MAPPERS: ((change: FamilyChange) => QueryKey[])[] = [
  calendarInvalidationKeys,
  mealPlanInvalidationKeys,
  taskInvalidationKeys,
];

/**
 * Fasst ein Sammelfenster eingehender Änderungen zu den Query-Keys zusammen,
 * die dafür zu invalidieren sind — dedupliziert über {@link mergeInvalidationKeys}.
 */
export function invalidationKeysFor(changes: readonly FamilyChange[]): QueryKey[] {
  return mergeInvalidationKeys(changes.flatMap((change) => MAPPERS.flatMap((map) => map(change))));
}

/**
 * Was nach einer Verbindungsunterbrechung nachzuladen ist.
 *
 * Verpasste Broadcasts werden nicht nachgeliefert, also lässt sich nicht
 * bestimmen, *was* fehlt — nur, *was hätte kommen können*. Das ist die
 * Vereinigung der Wurzeln, die überhaupt aus einem Broadcast entstehen können,
 * und ausdrücklich nicht `calendarKeys.all`.
 */
export function reconnectInvalidationKeys(): QueryKey[] {
  return mergeInvalidationKeys([
    calendarKeys.eventsRoot,
    calendarKeys.oneRoot,
    mealKeys.plansRoot,
    taskKeys.familyRoot,
  ]);
}
