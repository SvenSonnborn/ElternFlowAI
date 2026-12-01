/**
 * Die Query-Keys der Aufgaben, bewusst ohne Abhängigkeiten.
 *
 * Eigenes Modul, weil `queries.ts` den `@/features/auth`-Barrel lädt und der
 * `react-native-css-interop` (NativeWind) nachzieht — das stürzt unter
 * `bun test` ab. `realtimeKeys.ts` und damit `features/realtime/dispatch.ts`
 * müssen die Keys ohne diese Kette laden können (ADR-030 Decision 14).
 */
export const taskKeys = {
  /** Everything tasks-related. Matches the lists *and* `types` by prefix. */
  all: ["tasks"] as const,
  /**
   * The task lists alone — every `family(doneSince)` entry, and deliberately
   * not `types`. Mutations scope their cancel/snapshot/patch/invalidate to
   * this: under `all` they would drop the type lookup's five-minute
   * `staleTime` on every write, and hand `TaskTypeRow[]` to updaters typed for
   * `TaskWithType[]`.
   */
  familyRoot: ["tasks", "family"] as const,
  family: (doneSince: string) => ["tasks", "family", doneSince] as const,
  types: ["tasks", "types"] as const,
};
