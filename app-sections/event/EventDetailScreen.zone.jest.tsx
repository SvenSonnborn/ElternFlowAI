import { screen } from "@testing-library/react-native";

import type { EventWithRelations } from "@/features/calendar/expand";

import { calendarKeys } from "@/features/calendar/queries";
import { createTestQueryClient, renderScreen } from "@/testing/renderScreen";

import { EventDetailScreen } from "./EventDetailScreen";

// Im Urlaub: zu Hause ist New York, das Gerät steht in Berlin (feste Zone der
// Suite). Die Texte nennen weiter Deutschland, das ist hier egal.
jest.mock("@/features/calendar/homeTimeZone", () => ({ HOME_TIME_ZONE: "America/New_York" }));

// Der Mock von jest-expo meldet New York als Gerätezone, also gerade das Zuhause.
jest.mock("expo-localization", () => ({
  ...jest.requireActual<typeof import("expo-localization")>("expo-localization"),
  getCalendars: () => [{ timeZone: "Europe/Berlin" }],
}));

jest.mock("@/app-sections/shared", () => ({
  ...jest.requireActual<typeof import("@/app-sections/shared")>("@/app-sections/shared"),
  useToast: () => ({ show: jest.fn(), dismiss: jest.fn() }),
}));

jest.mock("@/features/calendar", () => ({
  ...jest.requireActual<typeof import("@/features/calendar")>("@/features/calendar"),
  useEventReminders: () => ({ data: [], isPending: false, isError: false, refetch: jest.fn() }),
  useToggleReminder: () => ({ mutate: jest.fn(), isPending: false }),
}));

jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useCurrentParent: () => ({ data: { family_id: "f1" } }),
  useFamilyChildren: () => ({ data: [] }),
  useFamilyParents: () => ({ data: [] }),
}));

jest.mock("expo-router", () => ({
  useFocusEffect:
    jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
      .useFocusEffectMock,
  useLocalSearchParams: () => ({ id: "e1" }),
  router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn(), push: jest.fn() },
  Stack: { Screen: () => null },
}));

async function renderEvent(startAt: string, endAt: string, allDay = false) {
  const event: EventWithRelations = {
    id: "e1",
    family_id: "f1",
    type_id: "t1",
    child_id: null,
    parent_id: null,
    title: "Zahnarzt",
    description: null,
    location: null,
    start_at: startAt,
    end_at: endAt,
    all_day: allDay,
    timezone: "Europe/Berlin",
    rrule_freq: null,
    rrule_interval: 1,
    rrule_byweekday: null,
    rrule_count: null,
    rrule_until: null,
    created_by: null,
    created_at: "2026-09-01T00:00:00.000Z",
    updated_at: "2026-10-01T08:00:00.000Z",
    event_types: null,
    event_exceptions: [],
  };
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(calendarKeys.one("e1"), event);
  await renderScreen(<EventDetailScreen />, { queryClient });
}

describe("EventDetailScreen: deutsche Zeit unterwegs", () => {
  it("steht unter der Uhrzeit von hier", async () => {
    await renderEvent("2027-01-12T14:00:00.000Z", "2027-01-12T15:00:00.000Z");

    expect(screen.getByText(/ · 15:00 – 16:00$/)).toBeTruthy();
    expect(screen.getByText("In Deutschland: 09:00 – 10:00")).toBeTruthy();
  });

  it("nennt an beiden Enden den Tag, wenn er ein anderer ist als hier", async () => {
    await renderEvent("2027-01-13T01:00:00.000Z", "2027-01-13T02:00:00.000Z");

    expect(
      screen.getByText("In Deutschland: Di., 12. Jan., 20:00 – Di., 12. Jan., 21:00"),
    ).toBeTruthy();
  });

  it("nennt den Tag an beiden Enden, auch wenn nur eines abweicht", async () => {
    await renderEvent("2027-01-13T02:00:00.000Z", "2027-01-13T09:00:00.000Z");

    expect(
      screen.getByText("In Deutschland: Di., 12. Jan., 21:00 – Mi., 13. Jan., 04:00"),
    ).toBeTruthy();
  });

  it("entfällt bei ganztägigen Terminen", async () => {
    await renderEvent("2027-01-11T23:00:00.000Z", "2027-01-12T22:59:00.000Z", true);

    expect(screen.getByText("Zahnarzt")).toBeTruthy();
    expect(screen.queryByText(/In Deutschland/)).toBeNull();
  });
});
