import { describe, expect, test } from "bun:test";

import type { FamilyChange, FamilyChangeType } from "@/features/realtime/normalize";

import { mealKeys } from "./queries";
import { mealPlanInvalidationKeys } from "./realtimeKeys";

function change(
  table: string,
  type: FamilyChangeType,
  record: Record<string, unknown> | null,
  oldRecord: Record<string, unknown> | null = null,
): FamilyChange {
  const rowId = typeof record?.id === "string" ? record.id : null;
  const oldId = typeof oldRecord?.id === "string" ? oldRecord.id : null;
  return { table, type, rowId: rowId ?? oldId, record, oldRecord, receivedAt: 0 };
}

describe("mealPlanInvalidationKeys", () => {
  test("INSERT, UPDATE und DELETE treffen dieselbe Wurzel", () => {
    expect(mealPlanInvalidationKeys(change("meal_plan_entries", "INSERT", { id: "m1" }))).toEqual([
      mealKeys.plansRoot,
    ]);
    expect(mealPlanInvalidationKeys(change("meal_plan_entries", "UPDATE", { id: "m1" }))).toEqual([
      mealKeys.plansRoot,
    ]);
    expect(
      mealPlanInvalidationKeys(change("meal_plan_entries", "DELETE", null, { id: "m1" })),
    ).toEqual([mealKeys.plansRoot]);
  });

  test("andere Tabellen fallen heraus", () => {
    expect(mealPlanInvalidationKeys(change("events", "INSERT", { id: "e1" }))).toEqual([]);
  });
});
