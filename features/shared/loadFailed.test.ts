import { describe, expect, it } from "bun:test";

import { loadFailed } from "./loadFailed";

describe("loadFailed", () => {
  it("ohne Daten und ohne Fehler: false", () => {
    expect(loadFailed({ data: undefined, errorUpdateCount: 0 })).toBe(false);
  });

  it("ohne Daten nach einem Fehler: true", () => {
    expect(loadFailed({ data: undefined, errorUpdateCount: 1 })).toBe(true);
  });

  it.each([[[]], [null]])("mit Daten (%p) nach einem Fehler: false", (data) => {
    expect(loadFailed({ data, errorUpdateCount: 1 })).toBe(false);
  });
});
