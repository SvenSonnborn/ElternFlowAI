import { screen } from "@testing-library/react-native";

import type { CalendarOccurrence } from "@/features/calendar";

import { renderScreen } from "@/testing/renderScreen";

import { ConflictNotice } from "./ConflictNotice";

function occurrence(title: string, startAt: Date, endAt: Date, allDay = false): CalendarOccurrence {
  return {
    eventId: title,
    occurrenceKey: "2026-12-23",
    occurrenceDate: "2026-12-23",
    timezone: "Europe/Berlin",
    startAt,
    endAt,
    title,
    description: null,
    location: null,
    allDay,
    childId: null,
    parentId: null,
    isException: false,
    isRecurring: false,
    version: "v",
    rrule: { freq: null, interval: 1, byweekday: null, count: null, until: null },
    type: { slug: "family", color: "#000", iconName: "calendar", labelDe: "", labelEn: "" },
  };
}

const zahnarzt = occurrence(
  "Zahnarzt",
  new Date(2026, 11, 23, 9, 30),
  new Date(2026, 11, 23, 10, 0),
);
const geburtstag = occurrence(
  "Geburtstag Oma",
  new Date(2026, 11, 23, 0, 0),
  new Date(2026, 11, 23, 23, 59),
  true,
);
const ferien = occurrence(
  "Weihnachtsferien",
  new Date(2026, 11, 23, 0, 0),
  new Date(2027, 0, 6, 23, 59),
  true,
);
const probe = occurrence(
  "Silvesterprobe",
  new Date(2026, 11, 23, 22, 0),
  new Date(2026, 11, 24, 1, 0),
);

describe("ConflictNotice: Zeitangabe", () => {
  it.each([
    ["ein Termin an einem Tag", [zahnarzt], "Kollision mit Zahnarzt · 09:30–10:00"],
    ["ganztägig", [geburtstag], "Kollision mit Geburtstag Oma · Ganztägig"],
    [
      "ganztägig über mehrere Tage",
      [ferien],
      "Kollision mit Weihnachtsferien · Mi., 23. Dez. – Mi., 6. Jan.",
    ],
    [
      "mit Uhrzeit über Mitternacht",
      [probe],
      "Kollision mit Silvesterprobe · Mi., 23. Dez. – Do., 24. Dez.",
    ],
    ["zwei Kollisionen", [geburtstag, zahnarzt], "2 Kollisionen — Geburtstag Oma · Ganztägig u.a."],
  ])("%s", async (_name, conflicts, text) => {
    await renderScreen(<ConflictNotice conflicts={conflicts} seriesClashes={[]} />);

    expect(screen.getByText(text)).toBeTruthy();
  });

  it("nennt die Tage auf Englisch", async () => {
    await renderScreen(<ConflictNotice conflicts={[ferien]} seriesClashes={[]} />, {
      language: "en",
    });

    expect(
      screen.getByText("Conflicts with Weihnachtsferien · Wed, Dec 23 – Wed, Jan 6"),
    ).toBeTruthy();
  });
});
