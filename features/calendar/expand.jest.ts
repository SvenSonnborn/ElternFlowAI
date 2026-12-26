import { lightTheme } from "@/design-system/themes";

import type { EventWithRelations } from "./expand";

import "@/features/i18n";

import { expandEvents } from "./expand";

type EventType = NonNullable<EventWithRelations["event_types"]>;

function labelsFor(type: Partial<EventType>) {
  const row: EventWithRelations = {
    id: "evt-1",
    family_id: "fam-1",
    type_id: "type-1",
    child_id: null,
    parent_id: null,
    title: "Kinderturnen",
    description: null,
    location: null,
    start_at: "2026-06-10T08:00:00.000Z",
    end_at: "2026-06-10T09:00:00.000Z",
    all_day: false,
    timezone: "Europe/Berlin",
    rrule_freq: null,
    rrule_interval: 1,
    rrule_byweekday: null,
    rrule_count: null,
    rrule_until: null,
    created_at: "2026-01-01T00:00:00.000Z",
    created_by: null,
    updated_at: "2026-01-01T00:00:00.000Z",
    event_types: {
      id: "type-1",
      slug: "training",
      family_id: null,
      label: { de: "Training" },
      color: "accent",
      icon: "activity",
      created_at: "2026-01-01T00:00:00.000Z",
      ...type,
    },
    event_exceptions: [],
  };
  const [occurrence] = expandEvents(
    [row],
    new Date("2026-06-01T00:00:00.000Z"),
    new Date("2026-06-30T00:00:00.000Z"),
    lightTheme,
  );
  return { de: occurrence!.type.labelDe, en: occurrence!.type.labelEn };
}

describe("expandEvents: Name des Termintyps", () => {
  test("ein eingebauter Typ heißt wie in der Legende, nicht wie in der Datenbank", () => {
    expect(labelsFor({})).toEqual({ de: "Sport", en: "Sport" });
  });

  test("ein eigener Typ der Familie behält seinen Namen", () => {
    expect(labelsFor({ family_id: "fam-1", slug: "reiten", label: { de: "Reiten" } })).toEqual({
      de: "Reiten",
      en: "reiten",
    });
  });
});
