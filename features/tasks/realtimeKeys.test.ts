import { describe, expect, test } from "bun:test";

import type { FamilyChange, FamilyChangeType } from "@/features/realtime/normalize";

import { taskKeys } from "./keys";
import { taskInvalidationKeys } from "./realtimeKeys";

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

describe("taskInvalidationKeys", () => {
  test("INSERT, UPDATE und DELETE treffen dieselbe Wurzel", () => {
    expect(taskInvalidationKeys(change("tasks", "INSERT", { id: "t1" }))).toEqual([
      taskKeys.familyRoot,
    ]);
    expect(taskInvalidationKeys(change("tasks", "UPDATE", { id: "t1" }))).toEqual([
      taskKeys.familyRoot,
    ]);
    expect(taskInvalidationKeys(change("tasks", "DELETE", null, { id: "t1" }))).toEqual([
      taskKeys.familyRoot,
    ]);
  });

  test("andere Tabellen fallen heraus", () => {
    expect(taskInvalidationKeys(change("events", "INSERT", { id: "e1" }))).toEqual([]);
  });

  test("nicht taskKeys.all — types bleibt unberührt", () => {
    const keys = taskInvalidationKeys(change("tasks", "UPDATE", { id: "t1" }));
    expect(keys).not.toContainEqual(taskKeys.all);
    expect(keys).not.toContainEqual(taskKeys.types);
  });
});
