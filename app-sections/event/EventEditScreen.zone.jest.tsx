import { act, fireEvent, screen } from "@testing-library/react-native";

import type { DateTimePickerSheetProps } from "@/app-sections/shared";
import type { EventWithRelations } from "@/features/calendar/expand";

import { calendarKeys } from "@/features/calendar/queries";
import i18n from "@/features/i18n";
import { createTestQueryClient, renderScreen } from "@/testing/renderScreen";

import { EventEditScreen } from "./EventEditScreen";

/** Die Props des zuletzt gerenderten Pickers; über sein `onPick` wählt ein Test die Uhrzeit. */
let mockPickerProps: DateTimePickerSheetProps | null = null;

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
  DateTimePickerSheet: (props: DateTimePickerSheetProps) => {
    mockPickerProps = props;
    return null;
  },
}));

jest.mock("@/features/calendar", () => ({
  ...jest.requireActual<typeof import("@/features/calendar")>("@/features/calendar"),
  useFamilyEvents: () => ({ data: [], segments: [], hasData: true }),
  useUpdateEvent: () => ({ mutateAsync: jest.fn(), isPending: false, error: null }),
}));

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: "e1" }),
  useNavigation: () => ({ getState: () => ({ index: 0, routes: [] }) }),
  router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn(), push: jest.fn() },
  Stack: { Screen: () => null },
  useRoute: () => ({ key: "own-key" }),
  usePreventRemove: () => jest.fn(),
}));

/** 15:00 bis 16:00 am Gerät, zu Hause 09:00 bis 10:00. */
const event: EventWithRelations = {
  id: "e1",
  family_id: "f1",
  type_id: "t1",
  child_id: null,
  parent_id: null,
  title: "Zahnarzt",
  description: null,
  location: null,
  start_at: "2027-01-12T14:00:00.000Z",
  end_at: "2027-01-12T15:00:00.000Z",
  all_day: false,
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

async function renderEdit() {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(calendarKeys.one("e1"), event);
  await renderScreen(<EventEditScreen />, { queryClient });
}

describe("EventEditScreen: deutsche Zeit unterwegs", () => {
  it("steht als Satz unter den Uhrzeiten, ohne Wahl", async () => {
    await renderEdit();

    expect(screen.getByText("15:00 hier ist 09:00 in Deutschland.")).toBeTruthy();
    expect(screen.queryByLabelText("Zeiten gelten")).toBeNull();
  });

  it("folgt der gewählten Startzeit", async () => {
    await renderEdit();

    await fireEvent.press(screen.getByRole("button", { name: "Von, 15:00" }));
    await act(() => {
      mockPickerProps?.onPick(new Date("2027-01-12T15:00:00.000Z"));
    });

    expect(screen.getByText("16:00 hier ist 10:00 in Deutschland.")).toBeTruthy();
  });

  it("entfällt bei „Ganztägig“", async () => {
    await renderEdit();

    await fireEvent.press(screen.getByRole("switch", { name: i18n.t("cal.create.fieldAllDay") }));

    expect(screen.queryByText(/in Deutschland/)).toBeNull();
  });
});
