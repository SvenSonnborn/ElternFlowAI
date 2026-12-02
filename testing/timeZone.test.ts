/**
 * Wächter für `bun test`: Die Suite läuft fest in `Europe/Berlin`, gesetzt in
 * `bun.test.preload.ts`. Bun läuft ohne `TZ` in UTC; fiele die Zeile still weg,
 * blieben die Tests grün und verdeckten genau die Verwechslung von lokaler und
 * UTC-Zeit, für die Berlin (Sommerzeit, Versatz) gewählt ist.
 */
import { expect, test } from "bun:test";

test("Tests laufen in Europe/Berlin, egal welche Zone die Shell hat", () => {
  expect(new Date("2026-01-15T12:00:00Z").getTimezoneOffset()).toBe(-60);
  expect(new Date("2026-07-15T12:00:00Z").getTimezoneOffset()).toBe(-120);
  expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe("Europe/Berlin");
});
