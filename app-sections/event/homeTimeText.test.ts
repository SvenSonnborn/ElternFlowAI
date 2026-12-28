import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import { hereTimeText, homeTimeText } from "./homeTimeText";

describe("auf einem Gerät in New York", () => {
  const previousTZ = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = "America/New_York";
  });
  afterAll(() => {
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
});
