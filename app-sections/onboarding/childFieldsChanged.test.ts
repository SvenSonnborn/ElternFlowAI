import { describe, expect, it } from "bun:test";

import type { ChildRow } from "@/features/auth";

import { childFieldsChanged, type ChildFields } from "./childFieldsChanged";

const COLOR = "#7DB6A8";
const row = {
  id: "c1",
  family_id: "f1",
  name: "Mia",
  birthday: "2019-05-01",
  color: COLOR,
  school: null,
  allergies: ["nuts", "milk"],
} as ChildRow;

const fields = (over: Partial<ChildFields> = {}): ChildFields => ({
  name: "Mia",
  birthday: "2019-05-01",
  color: COLOR,
  school: null,
  allergies: ["nuts", "milk"],
  ...over,
});

describe("childFieldsChanged", () => {
  it("gleiche Werte: false", () => {
    expect(childFieldsChanged(row, fields())).toBe(false);
  });

  it("andere Reihenfolge der Allergien: false", () => {
    expect(childFieldsChanged(row, fields({ allergies: ["milk", "nuts"] }))).toBe(false);
  });

  it.each([
    ["name", { name: "Lena" }],
    ["birthday", { birthday: "2019-05-02" }],
    ["color", { color: "#000000" }],
    ["school", { school: "Grundschule" }],
    ["weniger Allergien", { allergies: ["nuts"] }],
    ["mehr Allergien", { allergies: ["nuts", "milk", "egg"] }],
  ] as [string, Partial<ChildFields>][])("%s weicht ab: true", (_label, over) => {
    expect(childFieldsChanged(row, fields(over))).toBe(true);
  });
});
