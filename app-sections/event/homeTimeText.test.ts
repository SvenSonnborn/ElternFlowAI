import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import { hereTimeText, homeRangeText, homeTimeText } from "./homeTimeText";

describe("auf einem Gerät in New York", () => {
  const previousTZ = process.env.TZ;
  beforeEach(() => {
    process.env.TZ = "America/New_York";
  });
  afterEach(() => {
    process.env.TZ = previousTZ ?? "Etc/UTC";
  });

  const sameDay = new Date("2027-01-12T20:00:00.000Z");
  const otherDay = new Date("2027-01-13T01:00:00.000Z");

  test("gleicher Tag: nur die Uhrzeit", () => {
    expect(homeTimeText(sameDay, "de")).toBe("21:00");
    expect(hereTimeText(sameDay, "de")).toBe("15:00");
  });

  test("anderer Tag: mit Tag davor", () => {
    expect(homeTimeText(otherDay, "de")).toBe("Mi., 13. Jan., 02:00");
    expect(homeTimeText(otherDay, "en")).toBe("Wed, Jan 13, 02:00");
    expect(hereTimeText(otherDay, "de")).toBe("Di., 12. Jan., 20:00");
  });

  test("Spanne, ein Ende an einem anderen Tag: Tag an beiden", () => {
    const start = new Date("2027-01-13T01:00:00.000Z");
    const end = new Date("2027-01-14T21:00:00.000Z");

    expect(homeRangeText(start, end, "de")).toEqual({
      from: "Mi., 13. Jan., 02:00",
      to: "Do., 14. Jan., 22:00",
    });
  });

  test("Spanne am selben Tag: nur Uhrzeiten", () => {
    const start = new Date("2027-01-13T14:00:00.000Z");
    const end = new Date("2027-01-13T15:00:00.000Z");

    expect(homeRangeText(start, end, "de")).toEqual({ from: "15:00", to: "16:00" });
  });
});

describe("auf einem Gerät in Bangkok", () => {
  const previousTZ = process.env.TZ;
  beforeEach(() => {
    process.env.TZ = "Asia/Bangkok";
  });
  afterEach(() => {
    process.env.TZ = previousTZ ?? "Etc/UTC";
  });

  test("Spanne, nur der Anfang an einem anderen Tag: Tag an beiden", () => {
    const start = new Date("2027-01-12T19:00:00.000Z");
    const end = new Date("2027-01-14T03:00:00.000Z");

    expect(homeRangeText(start, end, "de")).toEqual({
      from: "Di., 12. Jan., 20:00",
      to: "Do., 14. Jan., 04:00",
    });
  });
});
