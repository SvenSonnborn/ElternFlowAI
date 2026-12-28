import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { addMonths, format } from "date-fns";
import { router } from "expo-router";

import type { DateTimePickerSheetProps } from "@/app-sections/shared";
import type { CalendarOccurrence } from "@/features/calendar";

import i18n from "@/features/i18n";
import { renderScreen } from "@/testing/renderScreen";

import { EventCreateScreen } from "./EventCreateScreen";

const mockCreateEvent = jest.fn();
const mockShowToast = jest.fn();
/** Was `useFamilyEvents` an Occurrences liefert; die Kollisionsprüfung liest daraus. */
let mockFamilyOccurrences: CalendarOccurrence[] = [];
/** Ab diesem Ende lädt ein Fenster noch und liefert nichts; `null`: alles ist geladen. */
let mockLoadingFrom: Date | null = null;
/** Zeichnet die Monate auf, mit denen der Screen die Kollisionsdaten lädt. */
const mockUseFamilyEvents = jest.fn((...args: Date[]) => ({
  data: mockLoadingFrom && args[1]! >= mockLoadingFrom ? [] : mockFamilyOccurrences,
}));
/** Die Props des zuletzt gerenderten Pickers; über sein `onPick` wählt ein Test den Tag. */
let mockPickerProps: DateTimePickerSheetProps | null = null;

jest.mock("@/app-sections/shared", () => ({
  ...jest.requireActual<typeof import("@/app-sections/shared")>("@/app-sections/shared"),
  useToast: () => ({ show: mockShowToast, dismiss: jest.fn() }),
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

let mockPrevent: boolean | undefined;
const mockDisable = jest.fn();

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({}),
  router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn(), push: jest.fn() },
  Stack: { Screen: () => null },
  useRoute: () => ({ key: "own-key" }),
  usePreventRemove: (prevent: boolean) => {
    mockPrevent = prevent;
    return mockDisable;
  },
}));

type RetryToast = { action: { label: string; onPress: () => void } };
type CreateVars = { id: string };

/** Rendert den Screen, tippt einen Titel und drückt Speichern. */
async function fillAndSave() {
  await renderScreen(<EventCreateScreen />);
  await fireEvent.changeText(screen.getByLabelText(i18n.t("cal.edit.fieldTitle")), "Zahnarzt");
  await fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.create.save") }));
}

describe("EventCreateScreen: die id gehört zur Absicht, nicht zum Versuch", () => {
  beforeEach(() => {
    mockCreateEvent.mockReset();
    mockShowToast.mockReset();
  });

  it("Erneut versuchen schickt dieselbe id wie der gescheiterte Versuch", async () => {
    mockCreateEvent.mockRejectedValueOnce(new Error("Network request failed"));
    mockCreateEvent.mockResolvedValue(undefined);

    await fillAndSave();
    await waitFor(() => expect(mockShowToast).toHaveBeenCalledTimes(1));
    const toast = mockShowToast.mock.calls[0][0] as RetryToast;
    expect(toast.action.label).toBe(i18n.t("action.retry"));

    await act(() => {
      toast.action.onPress();
    });

    expect(mockCreateEvent).toHaveBeenCalledTimes(2);
    const first = mockCreateEvent.mock.calls[0][0] as CreateVars;
    const second = mockCreateEvent.mock.calls[1][0] as CreateVars;
    expect(first.id).toEqual(expect.any(String));
    expect(second.id).toBe(first.id);
  });

  it("ein neues Speichern (frisch geöffneter Screen) trägt eine andere id", async () => {
    mockCreateEvent.mockResolvedValue(undefined);

    await fillAndSave();
    await screen.unmount();
    await fillAndSave();

    expect(mockCreateEvent).toHaveBeenCalledTimes(2);
    const first = mockCreateEvent.mock.calls[0][0] as CreateVars;
    const second = mockCreateEvent.mock.calls[1][0] as CreateVars;
    expect(second.id).not.toBe(first.id);
  });
});

describe("EventCreateScreen: „Titel fehlt“ erst nach Berührung", () => {
  it("zeigt „Titel fehlt“ nicht vor der ersten Eingabe", async () => {
    await renderScreen(<EventCreateScreen />);

    expect(screen.queryByText(i18n.t("cal.edit.error.titleRequired"))).toBeNull();
    expect(screen.getByRole("button", { name: i18n.t("cal.create.save") })).toBeDisabled();
  });

  it("zeigt „Titel fehlt“, nachdem der Titel geleert wurde", async () => {
    await renderScreen(<EventCreateScreen />);

    const field = screen.getAllByDisplayValue("")[0]!;
    await fireEvent.changeText(field, "Z");
    await fireEvent.changeText(screen.getByDisplayValue("Z"), "");

    expect(screen.getByText(i18n.t("cal.edit.error.titleRequired"))).toBeTruthy();
  });
});

describe("EventCreateScreen: Rückfrage vor dem Verwerfen", () => {
  beforeEach(() => {
    mockCreateEvent.mockReset();
    mockCreateEvent.mockResolvedValue(undefined);
    mockDisable.mockReset();
    jest.mocked(router.back).mockReset();
  });

  it("frisches Formular sperrt das Schließen nicht", async () => {
    await renderScreen(<EventCreateScreen />);
    expect(mockPrevent).toBe(false);
  });

  it("Eingabe sperrt das Schließen", async () => {
    await renderScreen(<EventCreateScreen />);
    await fireEvent.changeText(screen.getAllByDisplayValue("")[0]!, "Zahnarzt");
    expect(mockPrevent).toBe(true);
  });

  it("Speichern hebt die Sperre vor dem Schließen auf", async () => {
    await fillAndSave();
    expect(mockDisable).toHaveBeenCalledTimes(1);
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(mockDisable.mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(router.back).mock.invocationCallOrder[0]!,
    );
  });
});

describe("EventCreateScreen: Ganztägig ist eine Bedienstelle", () => {
  it("die Zeile ist der einzige Schalter und schaltet um", async () => {
    await renderScreen(<EventCreateScreen />);
    const name = i18n.t("cal.create.fieldAllDay");

    // Der RN-Schalter in der Zeile ist verborgen und zählt nicht mit.
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    const row = screen.getByRole("switch", { name });
    expect(row).not.toBeChecked();

    await fireEvent.press(row);

    expect(screen.getByRole("switch", { name })).toBeChecked();
  });
});

describe("EventCreateScreen: Kollisionsprüfung lädt bis zum Ende", () => {
  /** Rendert das Formular (Start heute 09:00) und wählt als Enddatum `day`. */
  async function pickEndDate(day: Date) {
    await renderScreen(<EventCreateScreen />);
    const endDateLabel = i18n.t("cal.edit.fieldEndDate").replace(/[()]/g, "\\$&");
    await fireEvent.press(screen.getByRole("button", { name: new RegExp(`^${endDateLabel},`) }));
    await act(() => {
      mockPickerProps?.onPick(day);
    });
  }

  it("ein Ende in einem späteren Monat kommt als zweiter Monat an", async () => {
    await pickEndDate(addMonths(new Date(), 2));

    const [first, last] = mockUseFamilyEvents.mock.calls.at(-1)!;
    expect(format(last!, "yyyy-MM")).toBe(format(addMonths(new Date(), 2), "yyyy-MM"));
    expect(format(first!, "yyyy-MM")).toBe(format(new Date(), "yyyy-MM"));
  });

  it("ein Ende vor dem Start kehrt das Fenster nicht um", async () => {
    await pickEndDate(addMonths(new Date(), -2));

    // Gegen einen leeren Test: Die Wahl ist angekommen, das Formular meldet sie.
    expect(screen.getByText(i18n.t("cal.edit.error.invalidDateRange"))).toBeTruthy();
    const [first, last] = mockUseFamilyEvents.mock.calls.at(-1)!;
    expect(last!.getTime()).toBe(first!.getTime());
  });
});

/** „Zahnarzt" am `day`. Oktober 2026, 09:30–10:00 — mitten im neuen Termin (09:00–10:00). */
function dentist(day: number): CalendarOccurrence {
  return {
    eventId: `dentist-${day}`,
    occurrenceKey: `2026-10-${String(day).padStart(2, "0")}`,
    occurrenceDate: `2026-10-${String(day).padStart(2, "0")}`,
    timezone: "Europe/Berlin",
    startAt: new Date(2026, 9, day, 9, 30),
    endAt: new Date(2026, 9, day, 10),
    title: "Zahnarzt",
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

describe("EventCreateScreen: Kollisionen der Serie", () => {
  beforeEach(() => {
    // Do 01.10.2026: der neue Termin beginnt um 09:00.
    jest.useFakeTimers({ now: new Date(2026, 9, 1, 12), advanceTimers: true });
    mockUseFamilyEvents.mockClear();
  });
  afterEach(() => {
    jest.useRealTimers();
    mockFamilyOccurrences = [];
    mockLoadingFrom = null;
  });

  async function renderWith(occurrences: CalendarOccurrence[], language?: "en") {
    mockFamilyOccurrences = occurrences;
    await renderScreen(<EventCreateScreen />, { language });
  }
  const repeat = (option: string) =>
    fireEvent.press(screen.getByRole("radio", { name: i18n.t(`cal.recur.${option}`) }));

  it("wöchentlich, erster und dritter Termin kollidieren: Anzahl und Datum des ersten", async () => {
    await renderWith([dentist(1), dentist(15)]);
    await repeat("weekly");

    expect(
      screen.getByText("2 Termine der Serie überschneiden sich, zuerst am 1. Oktober"),
    ).toBeTruthy();
    expect(screen.queryByText(/Kollision/)).toBeNull();
  });

  it("Englisch: Monat vor dem Tag", async () => {
    await renderWith([dentist(1), dentist(15)], "en");
    await repeat("weekly");

    expect(screen.getByText("2 events in the series clash, first on October 1")).toBeTruthy();
  });

  it("wöchentlich, nur ein Folgetermin kollidiert: Einzahl und sein Datum", async () => {
    await renderWith([dentist(15)]);
    expect(screen.queryByText(/Serie überschneide/)).toBeNull();
    await repeat("weekly");

    expect(screen.getByText("1 Termin der Serie überschneidet sich, am 15. Oktober")).toBeTruthy();
  });

  it("wöchentlich, nur der erste kollidiert: heutiger Text", async () => {
    await renderWith([dentist(1)]);
    await repeat("weekly");

    expect(screen.getByText("Kollision mit Zahnarzt · 09:30–10:00")).toBeTruthy();
  });

  it("Einzeltermin: ein Termin zwei Wochen später zählt nicht", async () => {
    await renderWith([dentist(1), dentist(15)]);

    expect(screen.getByText("Kollision mit Zahnarzt · 09:30–10:00")).toBeTruthy();
  });

  /** Wählt Samstag, den 3. Oktober, und „Werktags“: Die Serie beginnt am Montag, dem 5. */
  async function weekdaysFromSaturday() {
    const label = i18n.t("cal.edit.fieldStartDate").replace(/[()]/g, "\\$&");
    await fireEvent.press(screen.getByRole("button", { name: new RegExp(`^${label},`) }));
    await act(() => {
      mockPickerProps?.onPick(new Date(2026, 9, 3));
    });
    await repeat("weekdays");
  }

  it("„Werktags“ ab Samstag: Der Samstag gehört nicht zur Serie", async () => {
    await renderWith([dentist(3), dentist(5)]);
    await weekdaysFromSaturday();

    expect(screen.getByText("1 Termin der Serie überschneidet sich, am 5. Oktober")).toBeTruthy();
  });

  it("„Werktags“ ab Samstag, Kollision nur am Samstag: heutiger Text", async () => {
    await renderWith([dentist(3)]);
    await weekdaysFromSaturday();

    expect(screen.getByText("Kollision mit Zahnarzt · 09:30–10:00")).toBeTruthy();
  });

  it("Anzahl 2: der dritte Termin gehört nicht mehr zur Serie", async () => {
    await renderWith([dentist(15)]);
    await repeat("weekly");
    await fireEvent.changeText(
      screen.getByLabelText(i18n.t("cal.create.fieldRecurrenceCount")),
      "2",
    );

    expect(screen.queryByText(/überschneide/)).toBeNull();
  });

  it("solange die drei Monate laden, bleibt die Warnung zum ersten Termin stehen", async () => {
    mockLoadingFrom = new Date(2026, 11, 1);
    await renderWith([dentist(1), dentist(15)]);
    await repeat("weekly");

    expect(screen.getByText("Kollision mit Zahnarzt · 09:30–10:00")).toBeTruthy();
  });

  it("lädt drei Monate und behält beim Tippen dasselbe Date", async () => {
    await renderWith([]);
    await repeat("weekly");
    const before = mockUseFamilyEvents.mock.calls.at(-1)!;
    expect(before[1]).toEqual(new Date(2027, 0, 1, 9));

    await fireEvent.changeText(screen.getByLabelText(i18n.t("cal.edit.fieldTitle")), "Yoga");

    const after = mockUseFamilyEvents.mock.calls.at(-1)!;
    expect(after[0]).toBe(before[0]);
    expect(after[1]).toBe(before[1]);
  });
});

describe("EventCreateScreen: Datumsformat folgt der Sprache", () => {
  beforeEach(() => {
    // Do 01.10.2026 mittags: das Formular startet mit `new Date()`.
    jest.useFakeTimers({ now: new Date(2026, 9, 1, 12), advanceTimers: true });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  /** Der sichtbare Wert des Startdatum-Felds, abgelesen am Namen der Schaltfläche. */
  const startDateButton = (value: string) =>
    screen.getByRole("button", {
      name: `${i18n.t("cal.edit.fieldStartDate")}, ${value}`,
    });

  it("Englisch: Startdatum ohne deutschen Punkt, Monat vor dem Tag", async () => {
    await renderScreen(<EventCreateScreen />, { language: "en" });
    expect(startDateButton("Thu, Oct 1")).toBeTruthy();
  });

  it("Deutsch: Startdatum behält den Punkt nach dem Tag", async () => {
    await renderScreen(<EventCreateScreen />);
    expect(startDateButton("Do., 1. Okt.")).toBeTruthy();
  });
});

describe("EventCreateScreen: Hier oder Zuhause", () => {
  it("zu Hause gibt es die Wahl nicht", async () => {
    await renderScreen(<EventCreateScreen />);

    expect(screen.queryByText("Zeiten gelten")).toBeNull();
    // Gegen einen leeren Test: Das Formular steht da.
    expect(screen.getByText(i18n.t("cal.create.fieldRecurrence"))).toBeTruthy();
  });
});
