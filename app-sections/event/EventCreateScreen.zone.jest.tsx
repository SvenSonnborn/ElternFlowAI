import { act, fireEvent, screen } from "@testing-library/react-native";

import type { DateTimePickerSheetProps } from "@/app-sections/shared";
import type { CalendarOccurrence, CreateEventVars } from "@/features/calendar";

import { deviceTimeZone } from "@/features/calendar";
import i18n from "@/features/i18n";
import { renderScreen } from "@/testing/renderScreen";

import { EventCreateScreen } from "./EventCreateScreen";

const mockCreateEvent = jest.fn();
/** Was `useFamilyEvents` an Occurrences liefert; die Kollisionsprüfung liest daraus. */
let mockFamilyOccurrences: CalendarOccurrence[] = [];
const mockUseFamilyEvents = jest.fn((..._args: Date[]) => ({ data: mockFamilyOccurrences }));
/** Die Props des zuletzt gerenderten Pickers; über sein `onPick` wählt ein Test Tag und Uhrzeit. */
let mockPickerProps: DateTimePickerSheetProps | null = null;
let mockPrevent: boolean | undefined;

// Im Urlaub: zu Hause ist New York, das Gerät steht in Berlin (feste Zone der
// Suite). Die Texte nennen weiter Deutschland, das ist hier egal.
jest.mock("@/features/calendar/homeTimeZone", () => ({ HOME_TIME_ZONE: "America/New_York" }));

// Der Mock von jest-expo meldet New York als Gerätezone, also gerade das Zuhause:
// „Hier“ und „Zuhause“ speicherten dieselbe Zone, und kein Test sähe einen Tausch.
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

jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useCurrentParent: () => ({ data: { id: "p1", family_id: "f1" } }),
  useFamilyChildren: () => ({ data: [] }),
  useFamilyParents: () => ({ data: [] }),
}));

jest.mock("@/features/calendar", () => ({
  ...jest.requireActual<typeof import("@/features/calendar")>("@/features/calendar"),
  useCreateEvent: () => ({ mutateAsync: mockCreateEvent, isPending: false, error: null }),
  useEventTypes: () => ({ data: [{ id: "t1", slug: "family", color: "#00AA88" }] }),
  useFamilyEvents: (...args: Date[]) => mockUseFamilyEvents(...args),
}));

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ date: "2027-01-12" }),
  router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn(), push: jest.fn() },
  Stack: { Screen: () => null },
  useRoute: () => ({ key: "own-key" }),
  usePreventRemove: (prevent: boolean) => {
    mockPrevent = prevent;
    return jest.fn();
  },
}));

const choice = (option: "here" | "home") =>
  screen.getByRole("radio", { name: i18n.t(`cal.zone.${option}`) });
const choose = (option: "here" | "home") => fireEvent.press(choice(option));
const typeTitle = (title: string) =>
  fireEvent.changeText(screen.getByLabelText(i18n.t("cal.edit.fieldTitle")), title);
const saveButton = () => screen.getByRole("button", { name: i18n.t("cal.create.save") });

/** Öffnet die Auswahl zum Feld `label` und wählt darin `value`. */
async function pick(label: string, value: Date) {
  const name = new RegExp(`^${i18n.t(label).replace(/[()]/g, "\\$&")},`);
  await fireEvent.press(screen.getByRole("button", { name }));
  await act(() => {
    mockPickerProps?.onPick(value);
  });
}

/** Tippt einen Titel, speichert und gibt zurück, was gespeichert wurde. */
async function save(): Promise<CreateEventVars> {
  await typeTitle("Zahnarzt");
  await fireEvent.press(saveButton());
  expect(mockCreateEvent).toHaveBeenCalledTimes(1);
  return mockCreateEvent.mock.calls[0][0] as CreateEventVars;
}

/** Ein vorhandener familienweiter Termin zwischen zwei Zeitpunkten. */
function existing(startAt: string, endAt: string): CalendarOccurrence {
  return {
    eventId: `existing-${startAt}`,
    occurrenceKey: startAt.slice(0, 10),
    occurrenceDate: startAt.slice(0, 10),
    timezone: "Europe/Berlin",
    startAt: new Date(startAt),
    endAt: new Date(endAt),
    title: "Elternabend",
    description: null,
    location: null,
    allDay: false,
    childId: null,
    parentId: null,
    isException: false,
    isRecurring: false,
    version: "v",
    rrule: { freq: null, interval: 1, byweekday: null, count: null, until: null },
    type: { slug: "family", color: "#000", iconName: "calendar", labelDe: "", labelEn: "" },
  };
}

describe("EventCreateScreen: Hier oder Zuhause", () => {
  beforeEach(() => {
    mockCreateEvent.mockReset();
    mockCreateEvent.mockResolvedValue(undefined);
    mockFamilyOccurrences = [];
  });

  it("unterwegs steht die Wahl da, „Hier“ ist gewählt", async () => {
    await renderScreen(<EventCreateScreen />);

    expect(screen.getByText("Zeiten gelten")).toBeTruthy();
    expect(screen.getByLabelText("Zeiten gelten")).toBeTruthy();
    expect(choice("here")).toBeChecked();
    expect(choice("home")).not.toBeChecked();
    expect(screen.getByText("09:00 hier ist 03:00 in Deutschland.")).toBeTruthy();
  });

  it("ohne Tippen auf die Wahl gilt die Zeit am Gerät", async () => {
    await renderScreen(<EventCreateScreen />);

    expect(await save()).toMatchObject({
      startAt: "2027-01-12T08:00:00.000Z",
      endAt: "2027-01-12T09:00:00.000Z",
      timezone: deviceTimeZone(),
    });
  });

  it("„Zuhause“ speichert dieselbe Uhrzeit als Zeit zu Hause, die Felder bleiben", async () => {
    await renderScreen(<EventCreateScreen />);
    await choose("home");

    expect(choice("home")).toBeChecked();
    expect(screen.getByRole("button", { name: "Von, 09:00" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Bis, 10:00" })).toBeTruthy();
    expect(screen.getByText("09:00 in Deutschland ist 15:00 hier.")).toBeTruthy();
    expect(await save()).toMatchObject({
      startAt: "2027-01-12T14:00:00.000Z",
      endAt: "2027-01-12T15:00:00.000Z",
      timezone: "America/New_York",
    });
  });

  it("„Zuhause“ und „Ganztägig“: der ganze Tag zu Hause, der Satz entfällt", async () => {
    await renderScreen(<EventCreateScreen />);
    // 03:00 hier ist zu Hause noch der 11.: Gemeint ist trotzdem der 12.
    await pick("cal.edit.fieldStart", new Date(2027, 0, 12, 3, 0));
    await choose("home");
    await fireEvent.press(screen.getByRole("switch", { name: i18n.t("cal.create.fieldAllDay") }));

    expect(choice("home")).toBeChecked();
    expect(screen.queryByText(/in Deutschland/)).toBeNull();
    expect(await save()).toMatchObject({
      startAt: "2027-01-12T05:00:00.000Z",
      endAt: "2027-01-13T04:59:00.000Z",
      allDay: true,
      timezone: "America/New_York",
    });
  });

  it("„Zuhause“ in der Sprunglücke: Das Ende läge vor dem Start, Speichern ist gesperrt", async () => {
    await renderScreen(<EventCreateScreen />);
    await typeTitle("Zahnarzt");
    await pick("cal.edit.fieldStartDate", new Date(2027, 2, 14));
    await pick("cal.edit.fieldStart", new Date(2027, 2, 14, 2, 30));
    await pick("cal.edit.fieldEnd", new Date(2027, 2, 14, 3, 0));
    const error = i18n.t("cal.edit.error.invalidTimeRange");
    expect(screen.queryByText(error)).toBeNull();
    expect(saveButton()).toBeEnabled();

    await choose("home");

    expect(screen.getByText(error)).toBeTruthy();
    expect(saveButton()).toBeDisabled();
  });

  it("die Kollision zählt zur Zeit, die gespeichert würde", async () => {
    mockFamilyOccurrences = [existing("2027-01-12T14:00:00.000Z", "2027-01-12T15:00:00.000Z")];
    await renderScreen(<EventCreateScreen />);
    expect(screen.queryByText(/Kollision/)).toBeNull();

    await choose("home");

    expect(screen.getByText("Kollision mit Elternabend · 15:00–16:00")).toBeTruthy();
  });

  it("die Serie läuft in der Zeit zu Hause, auch über deren Umstellung hinweg", async () => {
    // 03:00, weil die getippte Zeit (Berlin) in New York noch auf den Vortag fällt:
    // Wer sie statt der gemeinten nähme, zählte den ersten Termin nicht mit. Am
    // 16. März hat New York schon Sommerzeit, Berlin noch nicht.
    mockFamilyOccurrences = [
      existing("2027-01-12T08:00:00.000Z", "2027-01-12T09:00:00.000Z"),
      existing("2027-03-16T07:00:00.000Z", "2027-03-16T08:00:00.000Z"),
    ];
    await renderScreen(<EventCreateScreen />);
    await pick("cal.edit.fieldStart", new Date(2027, 0, 12, 3, 0));
    await pick("cal.edit.fieldEnd", new Date(2027, 0, 12, 4, 0));
    await choose("home");
    await fireEvent.press(screen.getByRole("radio", { name: i18n.t("cal.recur.weekly") }));

    expect(
      screen.getByText("2 Termine der Serie überschneiden sich, zuerst am 12. Januar"),
    ).toBeTruthy();
  });

  it("„Zuhause“ behält beim Tippen dasselbe Date", async () => {
    await renderScreen(<EventCreateScreen />);
    await choose("home");
    const [start, end] = mockUseFamilyEvents.mock.calls.at(-1)!;
    expect(start).toEqual(new Date("2027-01-12T14:00:00.000Z"));
    expect(end).toEqual(new Date("2027-01-12T15:00:00.000Z"));
    mockUseFamilyEvents.mockClear();

    await typeTitle("Yoga");

    // Beide Fenster: das für den Termin und das für die Serie.
    expect(mockUseFamilyEvents.mock.calls.length).toBeGreaterThanOrEqual(2);
    for (const call of mockUseFamilyEvents.mock.calls) {
      expect(call[0]).toBe(start);
      expect(call[1]).toBe(end);
    }
  });

  it("die Wahl allein sperrt das Schließen, zurück auf „Hier“ hebt es auf", async () => {
    await renderScreen(<EventCreateScreen />);
    expect(mockPrevent).toBe(false);

    await choose("home");
    expect(mockPrevent).toBe(true);

    await choose("here");
    expect(mockPrevent).toBe(false);
  });
});
