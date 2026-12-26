import { describe, expect, it } from "bun:test";

import { formatFieldDate } from "./formatFieldDate";

const today = new Date(2026, 11, 26);

describe("formatFieldDate", () => {
  it("im laufenden Jahr mit Wochentag, ohne Jahr", () => {
    expect(formatFieldDate(new Date(2026, 11, 26), today, "de")).toBe("Sa., 26. Dez.");
    expect(formatFieldDate(new Date(2026, 11, 26), today, "en")).toBe("Sat, Dec 26");
  });

  it("in einem anderen Jahr mit Jahr, ohne Wochentag", () => {
    expect(formatFieldDate(new Date(2027, 0, 2), today, "de")).toBe("2. Jan. 2027");
    expect(formatFieldDate(new Date(2027, 0, 2), today, "en")).toBe("Jan 2, 2027");
  });
});
