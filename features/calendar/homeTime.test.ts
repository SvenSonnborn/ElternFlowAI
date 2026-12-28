import { afterEach, describe, expect, test } from "bun:test";

import { differsFromHome, homeClock, isAwayFromHome, toHomeTime } from "./homeTime";

const previousTZ = process.env.TZ;
afterEach(() => {
  process.env.TZ = previousTZ ?? "Etc/UTC";
});

/** Stellt das Gerät in diese Zone; `Date`-Getter folgen sofort. */
function device(zone: string): void {
  process.env.TZ = zone;
}

describe("isAwayFromHome", () => {
  const cases: [string, boolean][] = [
    ["Europe/Berlin", false],
    ["Europe/Vienna", false],
    ["Europe/Madrid", false],
    ["Atlantic/Canary", true],
    ["America/New_York", true],
    ["Africa/Tunis", true],
  ];
  test.each(cases)("%s → %p", (zone, away) => {
    device(zone);
    expect(isAwayFromHome(new Date("2027-01-12T12:00:00.000Z"))).toBe(away);
  });
});

describe("differsFromHome", () => {
  test("Tunis gleicht Deutschland im Winter, im Sommer nicht", () => {
    device("Africa/Tunis");
    expect(differsFromHome(new Date("2027-01-12T12:00:00.000Z"))).toBe(false);
    expect(differsFromHome(new Date("2027-07-12T12:00:00.000Z"))).toBe(true);
  });
});

describe("toHomeTime", () => {
  test.each(["Atlantic/Canary", "America/New_York"])(
    "%s: 15–16 Uhr gilt als deutsche Zeit",
    (zone) => {
      device(zone);
      const next = toHomeTime({
        startAt: new Date(2027, 0, 12, 15, 0),
        endAt: new Date(2027, 0, 12, 16, 0),
      });
      expect(next.startAt.toISOString()).toBe("2027-01-12T14:00:00.000Z");
      expect(next.endAt.toISOString()).toBe("2027-01-12T15:00:00.000Z");
    },
  );

  test("Uhrzeit in der deutschen Sprunglücke: Ende vor Start, das Formular fängt es ab", () => {
    device("Atlantic/Canary");
    const next = toHomeTime({
      startAt: new Date(2027, 2, 28, 2, 30),
      endAt: new Date(2027, 2, 28, 3, 0),
    });
    expect(next.startAt.toISOString()).toBe("2027-03-28T01:30:00.000Z");
    expect(next.endAt.toISOString()).toBe("2027-03-28T01:00:00.000Z");
  });
});

describe("homeClock", () => {
  test("zeigt die deutsche Uhr, nicht die des Geräts", () => {
    device("America/New_York");
    expect(homeClock(new Date("2027-01-13T01:00:00.000Z"))).toBe("02:00");
  });
});
