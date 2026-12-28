import { QueryClient } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import type { DateTimePickerSheetProps } from "@/app-sections/shared";
import type { CalendarOccurrence, EditScope, EventChanges } from "@/features/calendar";
import type { EventWithRelations } from "@/features/calendar/expand";

import { useConflictStore } from "@/app-sections/shared";
import { EventConflictError, EventNotFoundError, occurrenceVersion } from "@/features/calendar";
import { calendarKeys, fetchEventById } from "@/features/calendar/queries";
import i18n from "@/features/i18n";
import { createTestQueryClient, renderScreen } from "@/testing/renderScreen";

import { EventEditScreen } from "./EventEditScreen";

const mockUpdateEvent = jest.fn();
const mockShowToast = jest.fn();
/** Die Props des zuletzt gerenderten Pickers; über sein `onPick` wählt ein Test den Tag. */
let mockPickerProps: DateTimePickerSheetProps | null = null;
/** Was `useFamilyEvents` an Occurrences liefert; die Kollisionsprüfung liest daraus. */
let mockFamilyOccurrences: CalendarOccurrence[] = [];
/** Zählt die Läufe der Serienprüfung. */
const mockSeriesCheck = jest.fn();
/** Gesetzt, scheitert das Zählen der Einzeltermine, die ein Speichern löscht. */
let mockLostError: Error | null = null;

jest.mock("./eventConflicts", () => {
  const actual = jest.requireActual<typeof import("./eventConflicts")>("./eventConflicts");
  return {
    ...actual,
    findSeriesConflicts: (...args: Parameters<typeof actual.findSeriesConflicts>) => {
      mockSeriesCheck();
      return actual.findSeriesConflicts(...args);
    },
  };
});

jest.mock("@/features/calendar/queries", () => {
  const actual = jest.requireActual<typeof import("@/features/calendar/queries")>(
    "@/features/calendar/queries",
  );
  return { ...actual, fetchEventById: jest.fn(actual.fetchEventById) };
});

jest.mock("@/app-sections/shared", () => ({
  ...jest.requireActual<typeof import("@/app-sections/shared")>("@/app-sections/shared"),
  useToast: () => ({ show: mockShowToast, dismiss: jest.fn() }),
  DateTimePickerSheet: (props: DateTimePickerSheetProps) => {
    mockPickerProps = props;
    return null;
  },
}));

jest.mock("@/features/calendar", () => {
  const actual = jest.requireActual<typeof import("@/features/calendar")>("@/features/calendar");
  return {
    ...actual,
    useFamilyEvents: () => ({ data: mockFamilyOccurrences, segments: [], hasData: true }),
    useUpdateEvent: () => ({ mutateAsync: mockUpdateEvent, isPending: false, error: null }),
    lostExceptions: (...args: Parameters<typeof actual.lostExceptions>) =>
      mockLostError ? Promise.reject(mockLostError) : actual.lostExceptions(...args),
  };
});

type NavState = {
  index: number;
  routes: { name: string; params?: { id: string } }[];
};

const editRoute = { name: "event/edit/[id]", params: { id: "e1" } };

/** Kalender-Tab, darüber das Detail-Sheet von e1, darüber dessen Bearbeiten-Sheet. */
function stackedOverDetail(detailId = "e1"): NavState {
  return {
    index: 2,
    routes: [{ name: "(tabs)" }, { name: "event/[id]", params: { id: detailId } }, editRoute],
  };
}

let mockNavState: NavState = stackedOverDetail();
let mockPrevent: boolean | undefined;
const mockDisable = jest.fn();
/** Die Routen-Parameter des Bearbeiten-Sheets; ein Test setzt `occ` für eine bestimmte Occurrence. */
let mockSearchParams: { id: string; occ?: string } = { id: "e1" };

beforeEach(() => {
  mockSearchParams = { id: "e1" };
  mockFamilyOccurrences = [];
});

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockSearchParams,
  useNavigation: () => ({ getState: () => mockNavState }),
  router: {
    canGoBack: jest.fn(() => true),
    back: jest.fn(),
    dismiss: jest.fn(),
    dismissAll: jest.fn(),
    replace: jest.fn(),
    push: jest.fn(),
  },
  Stack: { Screen: () => null },
  useRoute: () => ({ key: "own-key" }),
  usePreventRemove: (prevent: boolean) => {
    mockPrevent = prevent;
    return mockDisable;
  },
}));

const mockPickScope = jest.fn<Promise<EditScope | null>, []>();

jest.mock("./scopeDialog", () => ({
  pickScope: () => mockPickScope(),
}));

/** Einzeltermin "Elternabend" in der Fassung, aus der das Formular entsteht. */
const versionA: EventWithRelations = {
  id: "e1",
  family_id: "f1",
  type_id: "t1",
  child_id: null,
  parent_id: null,
  title: "Elternabend",
  description: null,
  location: null,
  start_at: "2026-10-01T17:00:00.000Z",
  end_at: "2026-10-01T18:30:00.000Z",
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

/** Die Fassung, die ein fremder Refetch nachschiebt. */
const versionB: EventWithRelations = {
  ...versionA,
  title: "Elternabend (verschoben)",
  updated_at: "2026-10-01T09:00:00.000Z",
};

/** Derselbe Termin als wöchentliche Serie: Speichern fragt nach dem Scope. */
const seriesA: EventWithRelations = { ...versionA, rrule_freq: "weekly" };

type SaveVars = {
  baseVersion: string;
  occurrenceKey: string;
  scope: string;
  changes: EventChanges;
  recurrence: { rrule_byweekday: number[] | null } | null;
};

function savedVars(): SaveVars {
  expect(mockUpdateEvent).toHaveBeenCalledTimes(1);
  return mockUpdateEvent.mock.calls[0][0] as SaveVars;
}

describe("EventEditScreen: baseVersion bleibt die der Hydration", () => {
  beforeEach(() => {
    mockUpdateEvent.mockReset();
    mockUpdateEvent.mockResolvedValue(undefined);
  });

  it("Kontrolle: ohne Fremd-Refetch geht die Version von A ans Speichern", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), versionA);
    await renderScreen(<EventEditScreen />, { queryClient });

    await fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));

    const vars = savedVars();
    expect(vars.baseVersion).toBe(occurrenceVersion(versionA, vars.occurrenceKey));
    expect(vars.scope).toBe("all");
  });

  it("nach einem Fremd-Refetch geht weiter die Version von A ans Speichern, nicht die von B", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), versionA);
    await renderScreen(<EventEditScreen />, { queryClient });

    await act(() => {
      queryClient.setQueryData(calendarKeys.one("e1"), versionB);
    });
    // Gegen einen leeren Test: B muss unter dem Key liegen, den der Screen beobachtet.
    expect(
      queryClient
        .getQueryCache()
        .find({ queryKey: calendarKeys.one("e1") })
        ?.getObserversCount(),
    ).toBeGreaterThan(0);

    await fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));

    const vars = savedVars();
    expect(vars.baseVersion).toBe(occurrenceVersion(versionA, vars.occurrenceKey));
    expect(vars.baseVersion).not.toBe(occurrenceVersion(versionB, vars.occurrenceKey));
    expect(vars.changes.title).toBe("Elternabend");
  });
});

type RetryToast = { action: { label: string; onPress: () => void } };

describe("EventEditScreen: die Kennung gehört zur Absicht, nicht zum Versuch", () => {
  beforeEach(() => {
    mockUpdateEvent.mockReset();
    mockShowToast.mockReset();
  });

  async function renderLoaded() {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), versionA);
    await renderScreen(<EventEditScreen />, { queryClient });
  }

  const pressSave = () =>
    fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));

  it("Erneut versuchen schickt dieselbe requestId wie der gescheiterte Versuch", async () => {
    mockUpdateEvent.mockRejectedValueOnce(new Error("Network request failed"));
    mockUpdateEvent.mockResolvedValue(undefined);
    await renderLoaded();

    await pressSave();
    await waitFor(() => expect(mockShowToast).toHaveBeenCalledTimes(1));
    const toast = mockShowToast.mock.calls[0][0] as RetryToast;
    expect(toast.action.label).toBe(i18n.t("action.retry"));

    await act(() => {
      toast.action.onPress();
    });

    expect(mockUpdateEvent).toHaveBeenCalledTimes(2);
    const first = mockUpdateEvent.mock.calls[0][0] as { requestId: string };
    const second = mockUpdateEvent.mock.calls[1][0] as { requestId: string };
    expect(first.requestId).toEqual(expect.any(String));
    expect(second.requestId).toBe(first.requestId);
  });

  it("ein neues Speichern trägt eine andere requestId", async () => {
    mockUpdateEvent.mockResolvedValue(undefined);

    // Der Screen sperrt ein zweites Speichern; eine neue Absicht ist ein neu geöffneter Screen.
    await renderLoaded();
    await pressSave();
    await screen.unmount();
    await renderLoaded();
    await pressSave();

    expect(mockUpdateEvent).toHaveBeenCalledTimes(2);
    const first = mockUpdateEvent.mock.calls[0][0] as { requestId: string };
    const second = mockUpdateEvent.mock.calls[1][0] as { requestId: string };
    expect(second.requestId).not.toBe(first.requestId);
  });
});

describe("EventEditScreen: zu Hause", () => {
  it("zeigt unter den Uhrzeiten keinen Satz zur deutschen Zeit", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), versionA);
    await renderScreen(<EventEditScreen />, { queryClient });
    expect(screen.getByRole("button", { name: "Von, 19:00" })).toBeTruthy();
    expect(screen.queryByText(/in Deutschland/)).toBeNull();
  });
});

describe("EventEditScreen: Schließen nach dem Speichern", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUpdateEvent.mockReset();
    mockUpdateEvent.mockResolvedValue(undefined);
    mockPickScope.mockReset();
    jest.mocked(router.canGoBack).mockReturnValue(true);
    mockNavState = stackedOverDetail();
  });

  /** Speichert `row` unverändert; eine Serie beantwortet den Scope-Dialog mit `scope`. */
  async function save(row: EventWithRelations, scope?: EditScope) {
    if (scope) mockPickScope.mockResolvedValue(scope);
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), row);
    await renderScreen(<EventEditScreen />, { queryClient });
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));
    await waitFor(() => expect(mockUpdateEvent).toHaveBeenCalledTimes(1));
  }

  it("Serie, „dieser und folgende“ schließt beide", async () => {
    await save(seriesA, "forward");

    expect(savedVars().scope).toBe("forward");
    expect(router.dismiss).toHaveBeenCalledWith(2);
    expect(router.back).not.toHaveBeenCalled();
  });

  it("Serie, „alle“ schließt beide", async () => {
    await save(seriesA, "all");

    expect(savedVars().scope).toBe("all");
    expect(router.dismiss).toHaveBeenCalledWith(2);
  });

  it("Serie, „nur diesen“ kehrt ins Detail zurück", async () => {
    await save(seriesA, "this");

    expect(savedVars().scope).toBe("this");
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.dismiss).not.toHaveBeenCalled();
  });

  it("Einzeltermin kehrt ins Detail zurück", async () => {
    await save(versionA);

    expect(mockPickScope).not.toHaveBeenCalled();
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.dismiss).not.toHaveBeenCalled();
  });

  it("Einzeltermin, dem eine Wiederholung gegeben wird, schließt beide", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), versionA);
    await renderScreen(<EventEditScreen />, { queryClient });
    await fireEvent.press(screen.getByText(i18n.t("cal.recur.weekly")));
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));
    await waitFor(() => expect(mockUpdateEvent).toHaveBeenCalledTimes(1));

    expect(mockPickScope).not.toHaveBeenCalled();
    expect(router.dismiss).toHaveBeenCalledWith(2);
    expect(router.back).not.toHaveBeenCalled();
  });

  it("darunter liegt das Detail eines anderen Termins", async () => {
    mockNavState = stackedOverDetail("e2");
    await save(seriesA, "forward");

    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.dismiss).not.toHaveBeenCalled();
  });

  it("Detail ganz unten im Stack (Kaltstart, Neuladen auf Web) schließt beide und landet im Kalender", async () => {
    mockNavState = {
      index: 1,
      routes: [{ name: "event/[id]", params: { id: "e1" } }, editRoute],
    };
    await save(seriesA, "forward");

    // `dismiss(2)` ließe hier das Detail stehen: `POP` hält immer eine Route.
    expect(router.dismiss).not.toHaveBeenCalled();
    expect(router.dismissAll).toHaveBeenCalledTimes(1);
    expect(router.replace).toHaveBeenCalledWith("/(tabs)/kalender");
    // Erst bis aufs Detail schließen, dann das Detail ersetzen — umgekehrt bliebe es übrig.
    expect(jest.mocked(router.dismissAll).mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(router.replace).mock.invocationCallOrder[0]!,
    );
  });

  it("Kaltstart-Deep-Link ohne Verlauf", async () => {
    mockNavState = { index: 0, routes: [editRoute] };
    jest.mocked(router.canGoBack).mockReturnValue(false);
    await save(seriesA, "forward");

    expect(router.replace).toHaveBeenCalledWith("/(tabs)/kalender");
    expect(router.dismiss).not.toHaveBeenCalled();
  });
});

describe("EventEditScreen: Rückfrage vor dem Verwerfen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUpdateEvent.mockReset();
    mockUpdateEvent.mockResolvedValue(undefined);
    mockPickScope.mockReset();
    jest.mocked(router.canGoBack).mockReturnValue(true);
    mockNavState = stackedOverDetail();
    mockPrevent = undefined;
  });

  /** Rendert `row` und tippt einen anderen Titel. */
  async function renderEdited(row: EventWithRelations) {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), row);
    await renderScreen(<EventEditScreen />, { queryClient });
    await fireEvent.changeText(screen.getByDisplayValue("Elternabend"), "Elternabend 2");
    return queryClient;
  }

  it("hydriertes Formular sperrt nicht", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), versionA);
    await renderScreen(<EventEditScreen />, { queryClient });
    expect(screen.getByDisplayValue("Elternabend")).toBeTruthy();
    expect(mockPrevent).toBe(false);
  });

  it("ein Fremd-Refetch nach der Hydration sperrt nicht", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), versionA);
    await renderScreen(<EventEditScreen />, { queryClient });

    await act(() => {
      queryClient.setQueryData(calendarKeys.one("e1"), versionB);
    });

    expect(mockPrevent).toBe(false);
  });

  it("Titeländerung sperrt", async () => {
    await renderEdited(versionA);
    expect(mockPrevent).toBe(true);
  });

  it("Termin remote gelöscht nach einer Änderung: Das Formular bleibt, die Sperre auch", async () => {
    const queryClient = await renderEdited(versionA);
    expect(mockPrevent).toBe(true);

    await act(() => {
      queryClient.setQueryData(calendarKeys.one("e1"), null);
    });

    expect(screen.getByDisplayValue("Elternabend 2")).toBeTruthy();
    expect(mockPrevent).toBe(true);
  });

  it("Termin beim Öffnen schon weg: Leerzustand mit „Schließen“, keine Sperre", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), null);
    await renderScreen(<EventEditScreen />, { queryClient });

    expect(screen.getByRole("button", { name: i18n.t("cal.detail.close") })).toBeTruthy();
    expect(mockPrevent).toBe(false);
  });

  it("Speichern hebt die Sperre vor dem Schließen auf (router.back)", async () => {
    await renderEdited(versionA);
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));
    await waitFor(() => expect(mockUpdateEvent).toHaveBeenCalledTimes(1));

    expect(router.back).toHaveBeenCalledTimes(1);
    expect(mockDisable).toHaveBeenCalledTimes(1);
    expect(mockDisable.mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(router.back).mock.invocationCallOrder[0]!,
    );
    expect(mockPrevent).toBe(false);
  });

  it("Speichern hebt die Sperre vor dem Schließen auf (dismiss(2) über dem Detail)", async () => {
    mockPickScope.mockResolvedValue("forward");
    await renderEdited(seriesA);
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));
    await waitFor(() => expect(mockUpdateEvent).toHaveBeenCalledTimes(1));

    expect(router.dismiss).toHaveBeenCalledWith(2);
    expect(mockDisable).toHaveBeenCalledTimes(1);
    expect(mockDisable.mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(router.dismiss).mock.invocationCallOrder[0]!,
    );
    expect(mockPrevent).toBe(false);
  });

  it("Abbruch der Scope-Auswahl lässt die Sperre stehen", async () => {
    mockPickScope.mockResolvedValue(null);
    await renderEdited(seriesA);
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));
    await waitFor(() => expect(mockPickScope).toHaveBeenCalledTimes(1));

    expect(mockUpdateEvent).not.toHaveBeenCalled();
    expect(mockDisable).not.toHaveBeenCalled();
    expect(mockPrevent).toBe(true);
  });
});

/**
 * Ganztägig am 28.10. in Auckland (UTC+13). Für jeden Leser außerhalb von UTC+13
 * beginnt der Termin an einem anderen Uhrzeit-Punkt als 00:00 — der Fall, in dem
 * „lokal derselbe Tag" und „in der Terminzone derselbe Tag" auseinanderfallen.
 */
const allDayAuckland: EventWithRelations = {
  ...versionA,
  all_day: true,
  timezone: "Pacific/Auckland",
  start_at: "2026-10-27T11:00:00.000Z",
  end_at: "2026-10-28T10:59:00.000Z",
};

describe("EventEditScreen: Ganztägig, gelesen aus einer anderen Zone", () => {
  beforeEach(() => {
    mockUpdateEvent.mockReset();
    mockUpdateEvent.mockResolvedValue(undefined);
  });

  it("ein Enddatum vor dem Start in der Terminzone sperrt das Speichern", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), allDayAuckland);
    await renderScreen(<EventEditScreen />, { queryClient });
    const error = i18n.t("cal.edit.error.invalidDateRange");
    expect(screen.queryByText(error)).toBeNull();

    // Ende auf den lokalen Tag des Starts: Die Uhrzeit des Endes bleibt, das Ende liegt
    // eine Minute vor dem Start — lokal derselbe Tag, in Auckland der 27. vor dem 28.
    // Der Name trägt hinter dem Label den Wert, der von der Zone des Testlaufs abhängt.
    const endDateLabel = i18n.t("cal.edit.fieldEndDate").replace(/[()]/g, "\\$&");
    await fireEvent.press(screen.getByRole("button", { name: new RegExp(`^${endDateLabel},`) }));
    await act(() => {
      mockPickerProps?.onPick(new Date(allDayAuckland.start_at));
    });

    expect(screen.getByText(error)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));
    expect(mockUpdateEvent).not.toHaveBeenCalled();
  });
});

/** Eine Occurrence in der Form, die `useFamilyEvents` liefert; Standard: familienweit, von e1. */
function occurrenceOf(over: Partial<CalendarOccurrence>): CalendarOccurrence {
  return {
    eventId: "e1",
    occurrenceKey: "2026-10-01",
    occurrenceDate: "2026-10-01",
    timezone: "Europe/Berlin",
    startAt: new Date(versionA.start_at),
    endAt: new Date(versionA.end_at),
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
    ...over,
  };
}

describe("EventEditScreen: Kollisionshinweis", () => {
  beforeEach(() => {
    mockFamilyOccurrences = [];
  });

  async function renderLoaded() {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), versionA);
    await renderScreen(<EventEditScreen />, { queryClient });
  }

  it("zeigt den Kollisionshinweis bei einer echten Überschneidung", async () => {
    mockFamilyOccurrences = [
      occurrenceOf({
        eventId: "e2",
        title: "Zahnarzt",
        startAt: new Date("2026-10-01T17:30:00.000Z"),
        endAt: new Date("2026-10-01T18:00:00.000Z"),
      }),
    ];
    await renderLoaded();

    expect(screen.getByText(/Kollision mit Zahnarzt/)).toBeTruthy();
  });

  it("zeigt keinen Hinweis beim unveränderten Öffnen", async () => {
    mockFamilyOccurrences = [occurrenceOf({})];
    await renderLoaded();

    expect(screen.queryByText(/Kollision/)).toBeNull();
  });
});

/**
 * „Klavier" aus Spec B (2026-11-19): montags 16:00–17:00 in Berlin, zehnmal. Der 22.06. ist per
 * „Nur diesen" auf Dienstag, 23.06., 18:00–19:00 verschoben.
 */
const klavier: EventWithRelations = {
  ...versionA,
  title: "Musikschule",
  start_at: "2026-06-01T14:00:00.000Z",
  end_at: "2026-06-01T15:00:00.000Z",
  rrule_freq: "weekly",
  rrule_interval: 1,
  rrule_byweekday: [1],
  rrule_count: 10,
  event_exceptions: [
    {
      id: "x-2026-06-22",
      event_id: "e1",
      occurrence_date: "2026-06-22",
      action: "modified",
      override: {
        title: "Musikschule Raum 2",
        start_at: "2026-06-23T16:00:00.000Z",
        end_at: "2026-06-23T17:00:00.000Z",
      },
      created_at: "2026-06-01T00:00:00.000Z",
      updated_at: "2026-06-01T00:00:00.000Z",
    },
  ],
};

/** `klavier` als ganztägige Serie; der 22.06. behält als Override seine eigene Uhrzeit. */
const klavierGanztag: EventWithRelations = {
  ...klavier,
  all_day: true,
  start_at: "2026-05-31T22:00:00.000Z",
  end_at: "2026-06-01T21:59:00.000Z",
  event_exceptions: klavier.event_exceptions!.map((ex) => ({
    ...ex,
    override: { ...(ex.override as Record<string, string>), all_day: false },
  })),
};

describe("EventEditScreen: Wiederholung auf einer verschobenen Occurrence", () => {
  beforeEach(() => {
    mockUpdateEvent.mockReset();
    mockUpdateEvent.mockResolvedValue(undefined);
    mockNavState = stackedOverDetail();
  });

  async function renderKlavier(occ: string) {
    mockSearchParams = { id: "e1", occ };
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), klavier);
    await renderScreen(<EventEditScreen />, { queryClient });
  }

  /** Setzt die Anzahl und speichert; eine Regeländerung fragt nicht nach dem Scope. */
  async function saveWithCount(count: string) {
    await fireEvent.changeText(
      screen.getByLabelText(i18n.t("cal.create.fieldRecurrenceCount")),
      count,
    );
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));
    await waitFor(() => expect(mockUpdateEvent).toHaveBeenCalledTimes(1));
  }

  it("verschobene Occurrence zeigt den Recurrence-Editor mit Wöchentlich und dem Serienende", async () => {
    await renderKlavier("2026-06-22");

    expect(screen.getByRole("radio", { name: i18n.t("cal.recur.weekly") })).toBeChecked();
    expect(screen.getByLabelText(i18n.t("cal.create.fieldRecurrenceCount"))).toHaveDisplayValue(
      "10",
    );
  });

  it("nur die Anzahl geändert: Wochentag vom Regel-Tag", async () => {
    await renderKlavier("2026-06-22");
    await saveWithCount("12");

    expect(savedVars().recurrence?.rrule_byweekday).toEqual([1]);
  });

  it("unverschobener Montag, Datum auf Mittwoch plus Anzahl: Wochentag vom Formular", async () => {
    await renderKlavier("2026-06-29");
    const startDateLabel = i18n.t("cal.edit.fieldStartDate").replace(/[()]/g, "\\$&");
    await fireEvent.press(screen.getByRole("button", { name: new RegExp(`^${startDateLabel},`) }));
    // Genau zwei Tage nach dem Start: Der Picker übernimmt das lokale Datum, die Uhrzeit bleibt.
    // So liegt der neue Start in jeder Zone des Testlaufs am Mittwoch, 01.07., 16:00 Berlin.
    await act(() => {
      mockPickerProps?.onPick(new Date("2026-07-01T14:00:00.000Z"));
    });
    await saveWithCount("12");

    expect(savedVars().recurrence?.rrule_byweekday).toEqual([3]);
  });

  it("Link ohne occ, erste Occurrence abgesagt: Wöchentlich nimmt den Tag der geöffneten", async () => {
    // Täglich ab Montag, 01.06., 16:00 Berlin; der 01.06. ist abgesagt. Ohne `occ` öffnet das
    // Sheet die erste aufgelöste Occurrence, Dienstag 02.06. — der Regel-Anker muss derselbe sein.
    const taeglich: EventWithRelations = {
      ...klavier,
      rrule_freq: "daily",
      rrule_byweekday: null,
      event_exceptions: [
        {
          id: "x-2026-06-01",
          event_id: "e1",
          occurrence_date: "2026-06-01",
          action: "cancelled",
          override: null,
          created_at: "2026-06-01T00:00:00.000Z",
          updated_at: "2026-06-01T00:00:00.000Z",
        },
      ],
    };
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), taeglich);
    await renderScreen(<EventEditScreen />, { queryClient });

    await fireEvent.press(screen.getByRole("radio", { name: i18n.t("cal.recur.weekly") }));
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));
    await waitFor(() => expect(mockUpdateEvent).toHaveBeenCalledTimes(1));

    expect(savedVars().recurrence?.rrule_byweekday).toEqual([2]);
  });
});

describe("EventEditScreen: Kollisionen der Serie", () => {
  /** „Zahnarzt" 17:30–18:00 Z an `date`, mitten in den Terminen von `seriesA` (17:00–18:30 Z). */
  const dentist = (date: string) =>
    occurrenceOf({
      eventId: `dentist-${date}`,
      occurrenceKey: date,
      title: "Zahnarzt",
      startAt: new Date(`${date}T17:30:00.000Z`),
      endAt: new Date(`${date}T18:00:00.000Z`),
    });

  async function renderRow(row: EventWithRelations, others: CalendarOccurrence[]) {
    mockFamilyOccurrences = others;
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), row);
    await renderScreen(<EventEditScreen />, { queryClient });
  }

  /** Öffnet den Picker hinter dem Feld `labelKey` und wählt `iso`. */
  async function pick(labelKey: string, iso: string) {
    const label = i18n.t(labelKey).replace(/[()]/g, "\\$&");
    await fireEvent.press(screen.getByRole("button", { name: new RegExp(`^${label},`) }));
    await act(() => {
      mockPickerProps?.onPick(new Date(iso));
    });
  }

  const repeat = (option: string) =>
    fireEvent.press(screen.getByRole("radio", { name: i18n.t(`cal.recur.${option}`) }));

  it("Kollision nur zwei Wochen später", async () => {
    await renderRow(seriesA, [dentist("2026-10-15")]);

    expect(screen.getByText("1 Termin der Serie überschneidet sich, am 15. Oktober")).toBeTruthy();
  });

  it("der bearbeitete und ein späterer: zusammen gezählt, Datum des bearbeiteten", async () => {
    mockSearchParams = { id: "e1", occ: "2026-10-08" };
    await renderRow(seriesA, [dentist("2026-10-01"), dentist("2026-10-08"), dentist("2026-10-22")]);

    expect(
      screen.getByText("2 Termine der Serie überschneiden sich, zuerst am 8. Oktober"),
    ).toBeTruthy();
  });

  it("nur der bearbeitete: heutiger Text", async () => {
    await renderRow(seriesA, [dentist("2026-10-01")]);

    expect(screen.getByText(/Kollision mit Zahnarzt/)).toBeTruthy();
  });

  it("die eigenen Folgetermine sind keine Kollision", async () => {
    await renderRow(seriesA, [
      occurrenceOf({}),
      occurrenceOf({
        occurrenceKey: "2026-10-08",
        startAt: new Date("2026-10-08T17:00:00.000Z"),
        endAt: new Date("2026-10-08T18:30:00.000Z"),
      }),
    ]);

    expect(screen.queryByText(/Kollision|überschneide/)).toBeNull();
  });

  it("geprüft wird die neue Uhrzeit", async () => {
    await renderRow(seriesA, [dentist("2026-10-15")]);
    // Eine Stunde früher zu Ende: 17:00–17:30 Z berührt den Zahnarzt nur noch.
    await pick("cal.edit.fieldEnd", "2026-10-01T17:30:00.000Z");

    expect(screen.queryByText(/überschneide/)).toBeNull();
  });

  it("neues Datum: Die Serie bleibt auf ihren Tagen, geprüft wird ab dem bearbeiteten Termin", async () => {
    await renderRow(seriesA, [dentist("2026-10-15")]);
    await pick("cal.edit.fieldStartDate", "2026-12-01T17:00:00.000Z");

    expect(screen.getByText("1 Termin der Serie überschneidet sich, am 15. Oktober")).toBeTruthy();
  });

  it("Serie wird Einzeltermin: nur der bearbeitete zählt", async () => {
    await renderRow(seriesA, [dentist("2026-10-15")]);
    await repeat("none");

    expect(screen.queryByText(/überschneide/)).toBeNull();
  });

  it("verschobener Termin wird Einzeltermin mit neuer Uhrzeit: zählt nicht als eigener Folgetermin", async () => {
    // Regel-Tag 22.06., liegt am 23.06.: Der Einzeltermin steht danach am 23.06., also hinter dem
    // Regel-Tag, von dem aus die Serie sonst geprüft würde.
    mockSearchParams = { id: "e1", occ: "2026-06-22" };
    await renderRow(klavier, [
      { ...dentist("2026-06-23"), startAt: new Date("2026-06-23T15:30:00.000Z") },
    ]);
    await repeat("none");
    await pick("cal.edit.fieldStart", "2026-06-23T15:00:00.000Z");

    expect(screen.getByText(/Kollision mit Zahnarzt/)).toBeTruthy();
    expect(screen.queryByText(/überschneide/)).toBeNull();
  });

  it("Einzeltermin: ein Termin zwei Wochen später zählt nicht", async () => {
    await renderRow(versionA, [dentist("2026-10-15")]);

    expect(screen.queryByText(/Kollision|überschneide/)).toBeNull();
  });

  it("Einzeltermin wird auf neuem Datum zur Serie: Sein eigener Tag zählt nicht doppelt", async () => {
    await renderRow(versionA, [dentist("2026-10-08")]);
    await pick("cal.edit.fieldStartDate", "2026-10-08T17:00:00.000Z");
    await repeat("weekly");

    expect(screen.getByText(/Kollision mit Zahnarzt/)).toBeTruthy();
  });

  describe("der Tag aus dem Formular zählt nur einmal und nur als Teil der Serie", () => {
    const dailyA: EventWithRelations = { ...versionA, rrule_freq: "daily" };
    const single = "Kollision mit Zahnarzt · 19:30–20:00";

    it("täglich, 1. auf 2. Oktober, ein Termin dort: heutiger Text", async () => {
      await renderRow(dailyA, [dentist("2026-10-02")]);
      await pick("cal.edit.fieldStartDate", "2026-10-02T17:00:00.000Z");

      expect(screen.getByText(single)).toBeTruthy();
    });

    it("wöchentlich, um eine Woche verschoben, ein Termin dort: heutiger Text", async () => {
      await renderRow(seriesA, [dentist("2026-10-08")]);
      await pick("cal.edit.fieldStartDate", "2026-10-08T17:00:00.000Z");

      expect(screen.getByText(single)).toBeTruthy();
    });

    it("täglich, auf dem 2. Oktober liegt nur der eigene Folgetermin: zählt nicht", async () => {
      await renderRow(dailyA, [
        occurrenceOf({
          occurrenceKey: "2026-10-02",
          startAt: new Date("2026-10-02T17:00:00.000Z"),
          endAt: new Date("2026-10-02T18:30:00.000Z"),
        }),
        dentist("2026-10-20"),
      ]);
      await pick("cal.edit.fieldStartDate", "2026-10-02T17:00:00.000Z");

      expect(
        screen.getByText("1 Termin der Serie überschneidet sich, am 20. Oktober"),
      ).toBeTruthy();
    });

    it("Einzeltermin auf Samstag und „Werktags“: Der Samstag gehört nicht zur Serie", async () => {
      await renderRow(versionA, [dentist("2026-10-03"), dentist("2026-10-05")]);
      await pick("cal.edit.fieldStartDate", "2026-10-03T17:00:00.000Z");
      await repeat("weekdays");

      expect(screen.getByText("1 Termin der Serie überschneidet sich, am 5. Oktober")).toBeTruthy();
    });

    it("donnerstags, einer auf Freitag verschoben: Freitag und späterer Donnerstag zählen", async () => {
      await renderRow(seriesA, [dentist("2026-10-02"), dentist("2026-10-15")]);
      await pick("cal.edit.fieldStartDate", "2026-10-02T17:00:00.000Z");

      expect(
        screen.getByText("2 Termine der Serie überschneiden sich, zuerst am 2. Oktober"),
      ).toBeTruthy();
    });

    describe("einzeln auf den Abend des 2. Oktober gelegt", () => {
      // Der Termin vom 1. liegt am 2. um 22:00, der reguläre vom 2. wie immer um 19:00.
      const evening: EventWithRelations = {
        ...dailyA,
        event_exceptions: [
          {
            id: "x-2026-10-01",
            event_id: "e1",
            occurrence_date: "2026-10-01",
            action: "modified",
            override: {
              start_at: "2026-10-02T20:00:00.000Z",
              end_at: "2026-10-02T21:00:00.000Z",
            },
            created_at: "2026-09-01T00:00:00.000Z",
            updated_at: "2026-09-01T00:00:00.000Z",
          },
        ],
      };

      it("dort kollidiert nur der Folgetermin: Serientext", async () => {
        mockSearchParams = { id: "e1", occ: "2026-10-01" };
        await renderRow(evening, [dentist("2026-10-02")]);

        expect(
          screen.getByText("1 Termin der Serie überschneidet sich, am 2. Oktober"),
        ).toBeTruthy();
      });

      it("beide kollidieren dort: beide zählen", async () => {
        mockSearchParams = { id: "e1", occ: "2026-10-01" };
        const late: CalendarOccurrence = {
          ...dentist("2026-10-02"),
          eventId: "late",
          startAt: new Date("2026-10-02T20:30:00.000Z"),
          endAt: new Date("2026-10-02T21:00:00.000Z"),
        };
        await renderRow(evening, [dentist("2026-10-02"), late]);

        expect(
          screen.getByText("2 Termine der Serie überschneiden sich, zuerst am 2. Oktober"),
        ).toBeTruthy();
      });
    });

    it("neue Anzahl und eine frühere Uhrzeit: Der bearbeitete Tag bleibt Teil der Serie", async () => {
      const early = (date: string): CalendarOccurrence => ({
        ...dentist(date),
        startAt: new Date(`${date}T14:15:00.000Z`),
        endAt: new Date(`${date}T14:45:00.000Z`),
      });
      await renderRow(seriesA, [early("2026-10-01"), early("2026-10-15")]);
      await fireEvent.changeText(
        screen.getByLabelText(i18n.t("cal.create.fieldRecurrenceCount")),
        "12",
      );
      await pick("cal.edit.fieldStart", "2026-10-01T14:00:00.000Z");
      await pick("cal.edit.fieldEnd", "2026-10-01T15:00:00.000Z");

      expect(
        screen.getByText("2 Termine der Serie überschneiden sich, zuerst am 1. Oktober"),
      ).toBeTruthy();
    });
  });

  it("Tippen in Titel und Notizen rechnet nicht neu", async () => {
    await renderRow(seriesA, [dentist("2026-10-15")]);
    mockSeriesCheck.mockClear();

    await fireEvent.changeText(screen.getByDisplayValue("Elternabend"), "Elternabend 2");
    await fireEvent.changeText(screen.getByLabelText(i18n.t("cal.edit.fieldNotes")), "Raum 12");

    expect(mockSeriesCheck).not.toHaveBeenCalled();
    // Gegen einen leeren Test: Eine neue Uhrzeit rechnet neu.
    await pick("cal.edit.fieldEnd", "2026-10-01T19:00:00.000Z");
    expect(mockSeriesCheck).toHaveBeenCalled();
  });
});

describe("EventEditScreen: unter „Alle“ nur Geändertes in die Serie", () => {
  beforeEach(() => {
    mockUpdateEvent.mockReset();
    mockUpdateEvent.mockResolvedValue(undefined);
    mockPickScope.mockReset();
    mockNavState = stackedOverDetail();
    useConflictStore.setState({ queue: [] });
  });

  /** Öffnet `row`; mit `occ` an dieser Occurrence, sonst an der ersten. */
  async function renderRow(row: EventWithRelations, occ?: string) {
    if (occ) mockSearchParams = { id: "e1", occ };
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), row);
    await renderScreen(<EventEditScreen />, { queryClient });
  }

  /** Speichert; fragt der Screen nach dem Scope, antwortet er mit `scope`. */
  async function save(scope?: EditScope) {
    if (scope) mockPickScope.mockResolvedValue(scope);
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));
    await waitFor(() => expect(mockUpdateEvent).toHaveBeenCalledTimes(1));
  }

  /** Wählt im Uhrzeit-Picker hinter dem Feld `labelKey` den Zeitpunkt `iso`. */
  async function pickTime(labelKey: string, iso: string) {
    await fireEvent.press(
      screen.getByRole("button", { name: new RegExp(`^${i18n.t(labelKey)},`) }),
    );
    await act(() => {
      mockPickerProps?.onPick(new Date(iso));
    });
  }

  it("nur die Anzahl: Master bleibt 16–17 Uhr Musikschule", async () => {
    await renderRow(klavier, "2026-06-22");
    await fireEvent.changeText(
      screen.getByLabelText(i18n.t("cal.create.fieldRecurrenceCount")),
      "12",
    );
    await save();

    expect(savedVars().changes).toEqual({
      title: "Musikschule",
      start_at: "2026-06-22T14:00:00.000Z",
      end_at: "2026-06-22T15:00:00.000Z",
      location: null,
      description: null,
      all_day: false,
    });
  });

  it("nur der Titel unter Alle", async () => {
    await renderRow(klavier, "2026-06-22");
    await fireEvent.changeText(screen.getByDisplayValue("Musikschule Raum 2"), "Klavier");
    await save("all");

    const { changes } = savedVars();
    expect(changes.title).toBe("Klavier");
    expect(changes.start_at).toBe("2026-06-22T14:00:00.000Z");
    expect(changes.end_at).toBe("2026-06-22T15:00:00.000Z");
  });

  it.each([
    ["mit Uhrzeit", klavier, false],
    ["ganztägig", klavierGanztag, true],
  ])("Serie %s, Occurrence ohne Override: der geladene Wert geht mit", async (_name, row, want) => {
    await renderRow(row, "2026-06-29");
    await fireEvent.changeText(screen.getByDisplayValue("Musikschule"), "Klavier");
    await save("this");

    expect(savedVars().changes.all_day).toBe(want);
  });

  it("Override mit Uhrzeit in einer ganztägigen Serie, nur der Titel unter Alle: Zeiten und Ganztägig der Serie", async () => {
    await renderRow(klavierGanztag, "2026-06-22");
    await fireEvent.changeText(screen.getByDisplayValue("Musikschule Raum 2"), "Klavier");
    await save("all");

    expect(savedVars().changes).toEqual({
      title: "Klavier",
      start_at: "2026-06-21T22:00:00.000Z",
      end_at: "2026-06-22T21:59:00.000Z",
      location: null,
      description: null,
      all_day: true,
    });
  });

  it("Zeit 17–18 Uhr unter Alle", async () => {
    await renderRow(klavier, "2026-06-22");
    // Der Picker setzt die lokale Uhrzeit auf den lokalen Tag des Feldes. Eine Stunde früher als
    // bisher bleibt in UTC wie in Berlin derselbe Tag: 23.06., 17:00–18:00 Berlin.
    await pickTime("cal.edit.fieldStart", "2026-06-23T15:00:00.000Z");
    await pickTime("cal.edit.fieldEnd", "2026-06-23T16:00:00.000Z");
    await save("all");

    const { changes } = savedVars();
    expect(changes.start_at).toBe("2026-06-22T15:00:00.000Z");
    expect(changes.end_at).toBe("2026-06-22T16:00:00.000Z");
    expect(changes.title).toBe("Musikschule");
  });

  it("Keine Wiederholung auf verschobener Occurrence: Master am Regel-Tag mit Master-Titel", async () => {
    await renderRow(klavier, "2026-06-22");
    await fireEvent.press(screen.getByRole("radio", { name: i18n.t("cal.recur.none") }));
    // Die Regeländerung erzwingt „Alle"; der Scope-Dialog erscheint nicht.
    await save();

    const vars = savedVars();
    expect(vars.changes).toEqual({
      title: "Musikschule",
      start_at: "2026-06-22T14:00:00.000Z",
      end_at: "2026-06-22T15:00:00.000Z",
      location: null,
      description: null,
      all_day: false,
    });
    expect(vars.recurrence).toMatchObject({ rrule_freq: null });
  });

  it("Keine Wiederholung mit geänderter Zeit gilt wörtlich: bleibt am geöffneten Tag", async () => {
    await renderRow(klavier, "2026-06-22");
    await fireEvent.press(screen.getByRole("radio", { name: i18n.t("cal.recur.none") }));
    // Wie bei „Zeit 17–18 Uhr unter Alle": 23.06., 17:00–18:00 Berlin. `literal` übernimmt die
    // Formularzeiten, statt sie am Regel-Tag (22.06.) zu verankern.
    await pickTime("cal.edit.fieldStart", "2026-06-23T15:00:00.000Z");
    await pickTime("cal.edit.fieldEnd", "2026-06-23T16:00:00.000Z");
    await save();

    const vars = savedVars();
    expect(vars.changes.start_at).toBe("2026-06-23T15:00:00.000Z");
    expect(vars.changes.end_at).toBe("2026-06-23T16:00:00.000Z");
    expect(vars.recurrence).toMatchObject({ rrule_freq: null });
  });

  it("Nur diesen bleibt beim Formular", async () => {
    await renderRow(klavier, "2026-06-22");
    await fireEvent.changeText(screen.getByDisplayValue("Musikschule Raum 2"), "Klavier");
    await save("this");

    const { changes } = savedVars();
    expect(changes.start_at).toBe("2026-06-23T16:00:00.000Z");
    expect(changes.title).toBe("Klavier");
  });

  it("unverschoben, nur Titel unter Alle", async () => {
    await renderRow(seriesA);
    await fireEvent.changeText(screen.getByDisplayValue("Elternabend"), "Elternabend 2");
    await save("all");

    expect(savedVars().changes).toEqual({
      title: "Elternabend 2",
      start_at: "2026-10-01T17:00:00.000Z",
      end_at: "2026-10-01T18:30:00.000Z",
      location: null,
      description: null,
      all_day: false,
    });
  });

  /** Öffnet den verschobenen 22.06., ändert nur die Anzahl (erzwingt „Alle“) und speichert. */
  async function saveCountAgainst(theirs: EventWithRelations) {
    mockUpdateEvent.mockRejectedValueOnce(new EventConflictError(theirs));
    await renderRow(klavier, "2026-06-22");
    await fireEvent.changeText(
      screen.getByLabelText(i18n.t("cal.create.fieldRecurrenceCount")),
      "12",
    );
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));
  }

  it("Konflikt: eine fremd umbenannte Serie wird nicht still überschrieben", async () => {
    // `changes.title` ist der Master-Titel beim Öffnen. Gegen den unveränderten Override-Titel
    // des 22.06. verglichen, sähe niemand die Umbenennung, und das stille Nachspeichern schriebe
    // „Musikschule“ über „Klavierstunde“.
    await saveCountAgainst({
      ...klavier,
      title: "Klavierstunde",
      updated_at: "2026-10-01T09:00:00.000Z",
    });

    await waitFor(() => expect(useConflictStore.getState().queue).toHaveLength(1));
    expect(mockUpdateEvent).toHaveBeenCalledTimes(1);
    const { rows } = useConflictStore.getState().queue[0]!;
    expect(rows.map((row) => row.label)).toEqual([i18n.t("cal.edit.fieldTitle")]);
    expect(rows[0]!.theirs).toContain("Klavierstunde");
  });

  it("Konflikt ohne fremde Änderung an der Serie: speichert still nach", async () => {
    // Die neue Anzahl löscht den Override des 22.06. Den gab es schon beim Öffnen, und das
    // Formular hat ihn vor dem Speichern genannt.
    const theirs = { ...klavier, updated_at: "2026-10-01T09:00:00.000Z" };
    await saveCountAgainst(theirs);

    await waitFor(() => expect(mockUpdateEvent).toHaveBeenCalledTimes(2));
    expect(mockUpdateEvent.mock.calls[1][0].baseVersion).toBe(
      occurrenceVersion(theirs, "2026-06-22"),
    );
    expect(useConflictStore.getState().queue).toHaveLength(0);
  });

  it("Konflikt nur am Override der geöffneten Occurrence: speichert still nach", async () => {
    // Fremd geändert ist allein der Override des 22.06.; die Serie bleibt. „Alle“ ohne neue Regel
    // schreibt den Master, der Override wird davon nicht erreicht: Es gibt nichts zu fragen.
    expect(klavier.event_exceptions).toHaveLength(1);
    const theirs: EventWithRelations = {
      ...klavier,
      event_exceptions: (klavier.event_exceptions ?? []).map((exception) => ({
        ...exception,
        override: { ...(exception.override as object), location: "Raum 3" },
        updated_at: "2026-10-01T09:00:00.000Z",
      })),
    };
    mockUpdateEvent.mockRejectedValueOnce(new EventConflictError(theirs));
    await renderRow(klavier, "2026-06-22");
    await fireEvent.changeText(
      screen.getByLabelText(i18n.t("cal.edit.fieldLocation")),
      "Turnhalle",
    );
    // `save` wartet auf genau einen Aufruf; das stille Nachspeichern macht sofort den zweiten.
    mockPickScope.mockResolvedValue("all");
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));

    await waitFor(() => expect(mockUpdateEvent).toHaveBeenCalledTimes(2));
    expect(mockUpdateEvent.mock.calls[1][0].baseVersion).toBe(
      occurrenceVersion(theirs, "2026-06-22"),
    );
    expect(mockUpdateEvent.mock.calls[1][0].changes.location).toBe("Turnhalle");
    expect(useConflictStore.getState().queue).toHaveLength(0);
  });
});

describe("EventEditScreen: bearbeitete Occurrence fehlt in der fremden Fassung", () => {
  beforeEach(() => {
    mockUpdateEvent.mockReset();
    mockUpdateEvent.mockResolvedValue(undefined);
    mockPickScope.mockReset();
    mockShowToast.mockReset();
    mockNavState = stackedOverDetail();
    useConflictStore.setState({ queue: [] });
  });

  /** Ändert den Ort an der Occurrence 22.06., speichert mit `scope`; die fremde Fassung ist `theirs`. */
  async function saveAgainst(theirs: EventWithRelations, scope: EditScope) {
    mockUpdateEvent.mockRejectedValueOnce(new EventConflictError(theirs));
    mockSearchParams = { id: "e1", occ: "2026-06-22" };
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), klavier);
    await renderScreen(<EventEditScreen />, { queryClient });
    await fireEvent.changeText(
      screen.getByLabelText(i18n.t("cal.edit.fieldLocation")),
      "Turnhalle",
    );
    mockPickScope.mockResolvedValue(scope);
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));
    await waitFor(() => expect(mockUpdateEvent).toHaveBeenCalledTimes(1));
  }

  const cancelled: EventWithRelations = {
    ...klavier,
    event_exceptions: [
      {
        ...klavier.event_exceptions![0]!,
        action: "cancelled",
        override: null,
        updated_at: "2026-10-01T09:00:00.000Z",
      },
    ],
  };

  function expectGoneToast() {
    expect(useConflictStore.getState().queue).toHaveLength(0);
    expect(mockShowToast).toHaveBeenLastCalledWith({
      title: i18n.t("cal.edit.error.saveFailed"),
      message: i18n.t("cal.error.eventGone"),
      variant: "error",
      position: "bottom",
    });
  }

  it.each<EditScope>(["this", "forward"])(
    "Umfang „%s“, fremde Seite hat die Occurrence abgesagt: Toast statt Dialog, nichts gespeichert",
    async (scope) => {
      await saveAgainst(cancelled, scope);

      await waitFor(expectGoneToast);
      expect(mockUpdateEvent).toHaveBeenCalledTimes(1);
    },
  );

  it("„Dieser und folgende“, fremde Regel endet vor der Occurrence: Toast statt Dialog", async () => {
    await saveAgainst(
      { ...klavier, rrule_count: 2, event_exceptions: [], updated_at: "2026-10-01T09:00:00.000Z" },
      "forward",
    );

    await waitFor(expectGoneToast);
    expect(mockUpdateEvent).toHaveBeenCalledTimes(1);
  });

  /** Die Zeilen des Dialogs unter „Alle“; gespeichert ist bis dahin nur einmal, also nichts still. */
  async function rowsForAll(theirs: EventWithRelations) {
    await saveAgainst(theirs, "all");
    await waitFor(() => expect(useConflictStore.getState().queue).toHaveLength(1));
    expect(mockUpdateEvent).toHaveBeenCalledTimes(1);
    expect(mockShowToast).not.toHaveBeenCalled();
    return useConflictStore.getState().queue[0]!.rows;
  }

  it("„Alle“, fremde Absage ohne weitere Änderung: nur „Abgesagt“, ohne eigene Seite, nichts still gespeichert", async () => {
    expect(await rowsForAll(cancelled)).toEqual([
      { label: "Dieser Termin", theirs: "Jetzt gespeichert: Abgesagt" },
    ]);
  });

  it("„Alle“, fremde Absage und neuer Titel der Serie: beide Zeilen, die Absage zuerst", async () => {
    expect(await rowsForAll({ ...cancelled, title: "Musikschule Nord" })).toEqual([
      { label: "Dieser Termin", theirs: "Jetzt gespeichert: Abgesagt" },
      {
        label: "Titel",
        theirs: "Jetzt gespeichert: Musikschule Nord",
        mine: "Deine Fassung: Musikschule",
      },
    ]);
  });

  it("„Alle“, die fremde Regel endet vorher: „Nicht mehr in der Serie“", async () => {
    const shorter = { ...klavier, rrule_count: 2, event_exceptions: [] };
    expect(await rowsForAll(shorter)).toEqual([
      { label: "Dieser Termin", theirs: "Jetzt gespeichert: Nicht mehr in der Serie" },
    ]);
  });
});

describe("EventEditScreen: der Termin fällt weg, während das Formular offen ist", () => {
  beforeEach(() => {
    mockUpdateEvent.mockReset();
    mockPickScope.mockReset();
    mockShowToast.mockReset();
    mockNavState = stackedOverDetail();
    useConflictStore.setState({ queue: [] });
  });

  /** Der 29.06. ist fremd abgesagt; die Serie läuft weiter. */
  const cancelled: EventWithRelations = {
    ...klavier,
    event_exceptions: [
      ...klavier.event_exceptions!,
      {
        ...klavier.event_exceptions![0]!,
        id: "x-2026-06-29",
        occurrence_date: "2026-06-29",
        action: "cancelled",
        override: null,
        updated_at: "2026-10-01T09:00:00.000Z",
      },
    ],
  };

  /**
   * Öffnet den 29.06., tippt „Klavier“, dann liefert die Query `live` nach. Gespeichert wird mit
   * `scope`, der Server lehnt mit `failure` ab.
   */
  async function typeLoseSave(
    live: EventWithRelations | null,
    scope: EditScope,
    failure: Error,
  ): Promise<void> {
    mockSearchParams = { id: "e1", occ: "2026-06-29" };
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), klavier);
    await renderScreen(<EventEditScreen />, { queryClient });
    await fireEvent.changeText(screen.getByDisplayValue("Musikschule"), "Klavier");
    await act(() => {
      queryClient.setQueryData(calendarKeys.one("e1"), live);
    });

    expect(screen.getByDisplayValue("Klavier")).toBeTruthy();
    mockUpdateEvent.mockRejectedValueOnce(failure);
    mockPickScope.mockResolvedValue(scope);
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));
    await waitFor(() => expect(mockUpdateEvent).toHaveBeenCalledTimes(1));
    expect(savedVars()).toMatchObject({
      occurrenceKey: "2026-06-29",
      baseVersion: occurrenceVersion(klavier, "2026-06-29"),
      changes: { title: "Klavier", start_at: "2026-06-29T14:00:00.000Z" },
    });
  }

  const expectGoneToast = () =>
    waitFor(() =>
      expect(mockShowToast).toHaveBeenLastCalledWith(
        expect.objectContaining({ message: "Der Termin existiert nicht mehr." }),
      ),
    );

  it("abgesagt, „Alle“: Der getippte Titel bleibt, der Dialog nennt die Absage", async () => {
    await typeLoseSave(cancelled, "all", new EventConflictError(cancelled));

    await waitFor(() => expect(useConflictStore.getState().queue).toHaveLength(1));
    expect(useConflictStore.getState().queue[0]!.rows).toEqual([
      { label: "Dieser Termin", theirs: "Jetzt gespeichert: Abgesagt" },
    ]);
  });

  it.each<EditScope>(["this", "forward"])(
    "abgesagt, Umfang „%s“: Der getippte Titel bleibt, der Toast nennt den Verlust",
    async (scope) => {
      await typeLoseSave(cancelled, scope, new EventConflictError(cancelled));

      await expectGoneToast();
      expect(useConflictStore.getState().queue).toHaveLength(0);
    },
  );

  it("ganz gelöscht: Der getippte Titel bleibt, Speichern endet im Fehler-Toast", async () => {
    await typeLoseSave(null, "all", new EventNotFoundError("e1"));

    await expectGoneToast();
  });
});

describe("EventEditScreen: was „Deine Fassung speichern“ kostet", () => {
  beforeEach(() => {
    mockUpdateEvent.mockReset();
    mockUpdateEvent.mockResolvedValue(undefined);
    mockPickScope.mockReset();
    mockShowToast.mockReset();
    mockLostError = null;
    mockNavState = stackedOverDetail();
    useConflictStore.setState({ queue: [] });
  });

  afterEach(() => {
    mockLostError = null;
  });

  const cancelledOn = (day: string) => ({
    ...klavier.event_exceptions![0]!,
    id: `x-${day}`,
    occurrence_date: day,
    action: "cancelled" as const,
    override: null,
  });

  /** Fremd beendet am 20.01.2027, dazu die Einzeltermine `exceptions`. */
  const endsInJanuary = (
    ...exceptions: NonNullable<EventWithRelations["event_exceptions"]>
  ): EventWithRelations => ({
    ...klavier,
    rrule_count: null,
    rrule_until: "2027-01-20T22:59:59.999Z",
    event_exceptions: exceptions,
    updated_at: "2026-10-01T09:00:00.000Z",
  });

  async function open(row: EventWithRelations, occ: string) {
    mockSearchParams = { id: "e1", occ };
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), row);
    await renderScreen(<EventEditScreen />, { queryClient });
  }

  const pressSave = () =>
    fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));
  const setCount = (count: string) =>
    fireEvent.changeText(screen.getByLabelText(i18n.t("cal.create.fieldRecurrenceCount")), count);

  /** Öffnet `mine` am 29.06., setzt die Anzahl auf 12 (erzwingt „Alle“) und speichert gegen `theirs`. */
  async function saveCountAgainst(theirs: EventWithRelations, mine = klavier) {
    mockUpdateEvent.mockRejectedValueOnce(new EventConflictError(theirs));
    await open(mine, "2026-06-29");
    await setCount("12");
    await pressSave();
  }

  async function shownConflict() {
    await waitFor(() => expect(useConflictStore.getState().queue).toHaveLength(1));
    return useConflictStore.getState().queue[0]!;
  }

  it("Regelwechsel gegen eine beendete Serie mit einer Absage: Enddatum und Warnsatz mit 1", async () => {
    await saveCountAgainst(endsInJanuary(cancelledOn("2026-07-06")));

    const { rows, warning } = await shownConflict();
    expect(rows).toEqual([
      {
        label: "Ende der Serie",
        theirs: "Jetzt gespeichert: 20. Januar 2027",
        mine: "Deine Fassung: nach 12 Terminen",
      },
    ]);
    expect(warning).toBe(
      "Speicherst du deine Fassung, geht 1 einzeln geänderter oder abgesagter Termin verloren.",
    );
  });

  it("Regelwechsel gegen eine Serie ohne Einzeländerungen: kein Warnsatz", async () => {
    await saveCountAgainst(endsInJanuary());

    expect((await shownConflict()).warning).toBeUndefined();
  });

  it("Regelwechsel, die fremde Serie endet vor dem Termin: erst der Termin, dann das Ende", async () => {
    await saveCountAgainst({ ...klavier, rrule_count: 2, event_exceptions: [] });

    expect((await shownConflict()).rows).toEqual([
      { label: "Dieser Termin", theirs: "Jetzt gespeichert: Nicht mehr in der Serie" },
      {
        label: "Ende der Serie",
        theirs: "Jetzt gespeichert: nach 2 Terminen",
        mine: "Deine Fassung: nach 12 Terminen",
      },
    ]);
  });

  it("zweiter Konflikt nach „Deine Fassung speichern“: die Zahl der neuen fremden Fassung", async () => {
    await saveCountAgainst(endsInJanuary(cancelledOn("2026-07-06")));
    const first = await shownConflict();

    useConflictStore.setState({ queue: [] });
    mockUpdateEvent.mockRejectedValueOnce(
      new EventConflictError(endsInJanuary(cancelledOn("2026-07-06"), cancelledOn("2026-07-13"))),
    );
    await act(() => {
      first.onKeepMine();
    });

    expect((await shownConflict()).warning).toBe(
      "Speicherst du deine Fassung, gehen 2 einzeln geänderte oder abgesagte Termine verloren.",
    );
  });

  describe("Regelwechsel, die andere Seite hat nur diesen Termin angefasst", () => {
    const mine: EventWithRelations = { ...klavier, event_exceptions: [] };
    const changedAlone = { label: "Dieser Termin", theirs: "Jetzt gespeichert: Einzeln geändert" };

    it("dazu die Serie umbenannt: erst „Einzeln geändert“, dann der Titel", async () => {
      const theirs: EventWithRelations = {
        ...mine,
        title: "Musikschule Nord",
        event_exceptions: [{ ...klavier.event_exceptions![0]!, occurrence_date: "2026-06-29" }],
      };
      await saveCountAgainst(theirs, mine);

      expect((await shownConflict()).rows).toEqual([
        changedAlone,
        {
          label: "Titel",
          theirs: "Jetzt gespeichert: Musikschule Nord",
          mine: "Deine Fassung: Musikschule",
        },
      ]);
    });

    it("verschoben und umbenannt: Dialog mit Warnsatz statt stillem Löschen", async () => {
      // An der Serie weicht nichts ab, und trotzdem löschte das Speichern die fremde Änderung.
      const theirs: EventWithRelations = {
        ...mine,
        event_exceptions: [{ ...klavier.event_exceptions![0]!, occurrence_date: "2026-06-29" }],
      };
      await saveCountAgainst(theirs, mine);

      const { rows, warning, onKeepMine } = await shownConflict();
      expect(rows).toEqual([changedAlone]);
      expect(warning).toBe(
        "Speicherst du deine Fassung, geht 1 einzeln geänderter oder abgesagter Termin verloren.",
      );
      expect(mockUpdateEvent).toHaveBeenCalledTimes(1);

      await act(() => {
        onKeepMine();
      });
      expect(mockUpdateEvent).toHaveBeenCalledTimes(2);
      expect(mockUpdateEvent.mock.calls[1][0].baseVersion).toBe(
        occurrenceVersion(theirs, "2026-06-29"),
      );
    });

    it("abgesagt: „Abgesagt“ und Warnsatz", async () => {
      await saveCountAgainst({ ...mine, event_exceptions: [cancelledOn("2026-06-29")] }, mine);

      const { rows, warning } = await shownConflict();
      expect(rows).toEqual([{ label: "Dieser Termin", theirs: "Jetzt gespeichert: Abgesagt" }]);
      expect(warning).toBe(
        "Speicherst du deine Fassung, geht 1 einzeln geänderter oder abgesagter Termin verloren.",
      );
    });
  });

  it("Regelwechsel, die eigene Einzeländerung ist fremd aufgehoben: nicht „Einzeln geändert“", async () => {
    // Der Stempel weicht ab, weil die Exception fehlt; verloren geht nur die Absage am 06.07.
    const own = [{ ...klavier.event_exceptions![0]!, occurrence_date: "2026-06-29" }];
    await saveCountAgainst(endsInJanuary(cancelledOn("2026-07-06")), {
      ...klavier,
      event_exceptions: own,
    });

    const { rows, warning } = await shownConflict();
    expect(rows.map((row) => row.label)).toEqual(["Ende der Serie"]);
    expect(warning).toContain("geht 1 einzeln geänderter");
  });

  it("„Dieser und folgende“ am ersten Termin mit Override: die Einzeltermine dahinter, nicht der eigene", async () => {
    // Nur mit `tailChanges` schneidet das Speichern hier die Serie; ohne sie behielte es
    // alle Exceptions, und die Zahl wäre 0.
    const row: EventWithRelations = {
      ...klavier,
      event_exceptions: [
        {
          ...klavier.event_exceptions![0]!,
          occurrence_date: "2026-06-01",
          override: { location: "Raum 2" },
        },
        cancelledOn("2026-07-06"),
      ],
    };
    mockUpdateEvent.mockRejectedValueOnce(
      new EventConflictError({ ...row, title: "Musikschule Nord" }),
    );
    await open(row, "2026-06-01");
    await fireEvent.changeText(screen.getByLabelText(i18n.t("cal.edit.fieldNotes")), "Noten");
    mockPickScope.mockResolvedValue("forward");
    await pressSave();

    expect((await shownConflict()).warning).toBe(
      "Speicherst du deine Fassung, geht 1 einzeln geänderter oder abgesagter Termin verloren.",
    );
  });

  it("scheitert das Zählen, erscheint der Toast mit „Erneut versuchen“ statt gar nichts", async () => {
    mockLostError = new Error("Network request failed");
    await saveCountAgainst(endsInJanuary(cancelledOn("2026-07-06")));

    await waitFor(() =>
      expect(mockShowToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: i18n.t("cal.edit.error.saveFailed"),
          action: expect.objectContaining({ label: i18n.t("action.retry") }),
        }),
      ),
    );
    expect(useConflictStore.getState().queue).toHaveLength(0);
  });

  const appliesToAll = "Änderungen an der Wiederholung gelten für alle Termine der Serie.";

  it.each([
    [0, appliesToAll],
    [1, `${appliesToAll} Dabei geht 1 einzeln geänderter oder abgesagter Termin verloren.`],
    [2, `${appliesToAll} Dabei gehen 2 einzeln geänderte oder abgesagte Termine verloren.`],
  ])("Formular, Regel geändert, %i Einzeltermine: Hinweis", async (count, hint) => {
    const exceptions = [cancelledOn("2026-07-06"), cancelledOn("2026-07-13")].slice(0, count);
    await open({ ...klavier, event_exceptions: exceptions }, "2026-06-29");
    expect(screen.queryByText(/Dabei geh/)).toBeNull();
    await setCount("12");

    expect(screen.getByText(hint)).toBeTruthy();
  });
});

describe("EventEditScreen: Datumsformat folgt der Sprache", () => {
  /** Do 01.10.2026 12:00–13:00 in Ortszeit, damit Tag und Uhrzeit in jeder Zone gelten. */
  const localEvent: EventWithRelations = {
    ...versionA,
    start_at: new Date(2026, 9, 1, 12, 0).toISOString(),
    end_at: new Date(2026, 9, 1, 13, 0).toISOString(),
  };

  beforeEach(() => {
    // Das Datumsfeld lässt das Jahr nur im laufenden weg.
    jest.useFakeTimers({ now: new Date(2026, 9, 1, 12), advanceTimers: true });
    mockUpdateEvent.mockReset();
    mockNavState = stackedOverDetail();
    useConflictStore.setState({ queue: [] });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  async function renderLoaded(language: "de" | "en") {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), localEvent);
    await renderScreen(<EventEditScreen />, { queryClient, language });
  }

  const startDateButton = (value: string) =>
    screen.getByRole("button", {
      name: `${i18n.t("cal.edit.fieldStartDate")}, ${value}`,
    });

  it("Englisch: Startdatum ohne deutschen Punkt, Monat vor dem Tag", async () => {
    await renderLoaded("en");
    expect(startDateButton("Thu, Oct 1")).toBeTruthy();
  });

  it("Deutsch: Startdatum behält den Punkt nach dem Tag", async () => {
    await renderLoaded("de");
    expect(startDateButton("Do., 1. Okt.")).toBeTruthy();
  });

  /** Fremd verschoben auf 13:00; der Nutzer ändert nur den Titel. */
  async function conflictOnStart(language: "de" | "en") {
    const theirs: EventWithRelations = {
      ...localEvent,
      start_at: new Date(2026, 9, 1, 13, 0).toISOString(),
      end_at: new Date(2026, 9, 1, 14, 0).toISOString(),
      updated_at: "2026-10-01T09:00:00.000Z",
    };
    mockUpdateEvent.mockRejectedValueOnce(new EventConflictError(theirs));
    await renderLoaded(language);
    await fireEvent.changeText(screen.getByLabelText(i18n.t("cal.edit.fieldTitle")), "Neu");
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));
    await waitFor(() => expect(useConflictStore.getState().queue).toHaveLength(1));
    return useConflictStore.getState().queue[0]!.rows;
  }

  it("Englisch: Konfliktzeile mit Monat vor dem Tag und Uhrzeit", async () => {
    const rows = await conflictOnStart("en");
    const start = rows.find((row) => row.label === i18n.t("cal.edit.fieldStart"));
    expect(start?.theirs).toContain("Thu, Oct 1, 2026, 13:00");
  });

  it("Deutsch: Konfliktzeile behält den Punkt nach dem Tag", async () => {
    const rows = await conflictOnStart("de");
    const start = rows.find((row) => row.label === i18n.t("cal.edit.fieldStart"));
    expect(start?.theirs).toContain("Do., 1. Okt. 2026, 13:00");
  });
});

describe("EventEditScreen: Konflikt an einem fremd verschobenen Einzeltermin", () => {
  beforeEach(() => {
    mockUpdateEvent.mockReset();
    mockNavState = stackedOverDetail();
    useConflictStore.setState({ queue: [] });
  });

  /**
   * Die andere Seite schiebt den Termin um einen Tag, der Nutzer ändert nur
   * den Titel. Mit dem Starttag wandert auch der `occurrenceKey` — die
   * einzige Occurrence muss trotzdem als fremde Fassung erscheinen, nicht als
   * Absage. Ortszeiten, damit die erwartete Zeile in jeder Leserzone gilt.
   */
  it("zeigt den neuen Starttag als fremde Fassung", async () => {
    const mine: EventWithRelations = {
      ...versionA,
      start_at: new Date(2026, 9, 1, 12, 0).toISOString(),
      end_at: new Date(2026, 9, 1, 13, 0).toISOString(),
    };
    const theirs: EventWithRelations = {
      ...mine,
      start_at: new Date(2026, 9, 2, 12, 0).toISOString(),
      end_at: new Date(2026, 9, 2, 13, 0).toISOString(),
      updated_at: "2026-10-01T09:00:00.000Z",
    };
    mockUpdateEvent.mockRejectedValueOnce(new EventConflictError(theirs));
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), mine);
    await renderScreen(<EventEditScreen />, { queryClient });

    await fireEvent.changeText(screen.getByLabelText(i18n.t("cal.edit.fieldTitle")), "Neu");
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));
    await waitFor(() => expect(useConflictStore.getState().queue).toHaveLength(1));

    const start = useConflictStore
      .getState()
      .queue[0]!.rows.find((row) => row.label === i18n.t("cal.edit.fieldStart"));
    expect(start?.theirs).toContain("Fr., 2. Okt. 2026, 12:00");
  });
});

describe("EventEditScreen: dieser und folgende auf einer Occurrence mit Override", () => {
  beforeEach(() => {
    mockUpdateEvent.mockReset();
    mockUpdateEvent.mockResolvedValue(undefined);
    mockPickScope.mockReset();
    mockNavState = stackedOverDetail();
    useConflictStore.setState({ queue: [] });
  });

  /** Öffnet `klavier` an `occ`, wählt `scope`; `edit` ändert das Formular, dann wird gespeichert. */
  async function pressSaveOn(occ: string, scope: EditScope, edit: () => Promise<void>) {
    mockSearchParams = { id: "e1", occ };
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), klavier);
    await renderScreen(<EventEditScreen />, { queryClient });
    await edit();
    mockPickScope.mockResolvedValue(scope);
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));
  }

  /** Wie `pressSaveOn`, wartet auf genau einen Aufruf und gibt dessen `vars` zurück. */
  async function saveOn(occ: string, scope: EditScope, edit: () => Promise<void>) {
    await pressSaveOn(occ, scope, edit);
    await waitFor(() => expect(mockUpdateEvent).toHaveBeenCalledTimes(1));
    return savedVars() as SaveVars & { tailChanges?: EventChanges; tailFollowsDay?: boolean };
  }

  const setLocation = () =>
    fireEvent.changeText(screen.getByLabelText(i18n.t("cal.edit.fieldLocation")), "Raum 5");

  /** Donnerstag, 25.06.: weder der Tag des Overrides (23.) noch der Regel-Tag (22.) noch der 29. */
  async function setStartDay() {
    const label = i18n.t("cal.edit.fieldStartDate").replace(/[()]/g, "\\$&");
    await fireEvent.press(screen.getByRole("button", { name: new RegExp(`^${label},`) }));
    await act(() => {
      mockPickerProps?.onPick(new Date("2026-06-25T16:00:00.000Z"));
    });
  }

  it("nur Ort geändert: Occurrence behält Override, Serie bekommt nur den Ort", async () => {
    const vars = await saveOn("2026-06-22", "forward", setLocation);

    expect(vars.changes).toMatchObject({
      title: "Musikschule Raum 2",
      start_at: "2026-06-23T16:00:00.000Z",
      location: "Raum 5",
    });
    expect(vars.tailChanges).toMatchObject({
      title: "Musikschule",
      start_at: "2026-06-22T14:00:00.000Z",
      end_at: "2026-06-22T15:00:00.000Z",
      location: "Raum 5",
    });
  });

  it("Uhrzeit geändert: Serie bekommt die neue Wandzeit am Regel-Tag", async () => {
    const vars = await saveOn("2026-06-22", "forward", async () => {
      // 18:30 Berlin am Tag des Overrides (23.06.).
      await fireEvent.press(
        screen.getByRole("button", { name: new RegExp(`^${i18n.t("cal.edit.fieldStart")},`) }),
      );
      await act(() => {
        mockPickerProps?.onPick(new Date("2026-06-23T16:30:00.000Z"));
      });
    });

    expect(vars.tailChanges?.start_at).toBe("2026-06-22T16:30:00.000Z");
    expect(vars.tailChanges?.title).toBe("Musikschule");
  });

  it("reines Datum geändert: Die Folgetermine machen den Tag mit, mit den Zeiten der Serie", async () => {
    const vars = await saveOn("2026-06-22", "forward", setStartDay);

    expect(vars.changes.start_at.startsWith("2026-06-25")).toBe(true);
    expect(vars.tailChanges?.start_at).toBe("2026-06-22T14:00:00.000Z");
    expect(vars.tailFollowsDay).toBe(true);
  });

  it("Starttag unverändert: Die Folgetermine bleiben, obwohl der Override auf einem anderen Tag liegt", async () => {
    const vars = await saveOn("2026-06-22", "forward", setLocation);
    expect(vars.tailChanges).toBeDefined();
    expect(vars.tailFollowsDay).toBeUndefined();
  });

  it.each([
    { name: "Occurrence ohne Override", occ: "2026-06-29", scope: "forward" as const },
    { name: "„Nur diesen“ auf dem Override", occ: "2026-06-22", scope: "this" as const },
  ])("$name, Datum geändert: kein tailFollowsDay", async ({ occ, scope }) => {
    const vars = await saveOn(occ, scope, setStartDay);
    expect(vars.tailFollowsDay).toBeUndefined();
  });

  it("Occurrence ohne Override: kein tailChanges", async () => {
    const vars = await saveOn("2026-06-29", "forward", setLocation);
    expect(vars.tailChanges).toBeUndefined();
  });

  it("„Nur diesen“ auf dem Override: kein tailChanges", async () => {
    const vars = await saveOn("2026-06-22", "this", setLocation);
    expect(vars.tailChanges).toBeUndefined();
  });

  it("fremde Serienänderung: Dialog statt stillem Überschreiben", async () => {
    // Der Override-Titel des 22.06. verdeckt die Umbenennung; nur der Vergleich auf der
    // Regel-Seite sieht, dass `tailChanges.title` „Musikschule Nord“ überschriebe.
    mockUpdateEvent.mockRejectedValueOnce(
      new EventConflictError({
        ...klavier,
        title: "Musikschule Nord",
        updated_at: "2026-10-01T09:00:00.000Z",
      }),
    );
    await pressSaveOn("2026-06-22", "forward", setLocation);

    await waitFor(() => expect(useConflictStore.getState().queue).toHaveLength(1));
    expect(mockUpdateEvent).toHaveBeenCalledTimes(1);
    const { rows } = useConflictStore.getState().queue[0]!;
    expect(rows).toEqual([
      {
        label: "Titel, folgende Termine",
        theirs: "Jetzt gespeichert: Musikschule Nord",
        mine: "Deine Fassung: Musikschule",
      },
    ]);
  });

  it("Uhrzeit an Termin und Serie fremd geändert: „Von“ und „Von, folgende Termine“", async () => {
    // Override und Serie beginnen fremd je eine halbe Stunde später; der Titel nur an der Serie.
    mockUpdateEvent.mockRejectedValueOnce(
      new EventConflictError({
        ...klavier,
        title: "Musikschule Nord",
        start_at: "2026-06-01T14:30:00.000Z",
        event_exceptions: klavier.event_exceptions!.map((ex) => ({
          ...ex,
          override: {
            ...(ex.override as Record<string, string>),
            start_at: "2026-06-23T16:30:00.000Z",
          },
        })),
        updated_at: "2026-10-01T09:00:00.000Z",
      }),
    );
    await pressSaveOn("2026-06-22", "forward", setLocation);

    await waitFor(() => expect(useConflictStore.getState().queue).toHaveLength(1));
    expect(useConflictStore.getState().queue[0]!.rows).toEqual([
      {
        label: "Von",
        theirs: "Jetzt gespeichert: Di., 23. Juni 2026, 18:30",
        mine: "Deine Fassung: Di., 23. Juni 2026, 18:00",
      },
      {
        label: "Titel, folgende Termine",
        theirs: "Jetzt gespeichert: Musikschule Nord",
        mine: "Deine Fassung: Musikschule",
      },
      {
        label: "Von, folgende Termine",
        theirs: "Jetzt gespeichert: 16:30",
        mine: "Deine Fassung: 16:00",
      },
    ]);
  });

  // Der Termin selbst liegt jetzt am 25.06.; der 22. ist nur der Regel-Tag, an dem die Zeiten der
  // Folgetermine verglichen werden.
  it.each([
    {
      name: "andere Uhrzeit",
      theirs: {
        ...klavier,
        start_at: "2026-06-01T14:30:00.000Z",
        end_at: "2026-06-01T15:30:00.000Z",
      },
      start: ["16:30", "16:00"],
      end: ["17:30", "17:00"],
    },
    {
      name: "ganztägig",
      theirs: klavierGanztag,
      start: ["Ganztägig", "16:00"],
      end: ["Ganztägig", "17:00"],
    },
    {
      name: "bis nach Mitternacht: Das Ende behält seinen Tag",
      theirs: {
        ...klavier,
        start_at: "2026-06-01T20:00:00.000Z",
        end_at: "2026-06-01T23:00:00.000Z",
      },
      start: ["22:00", "16:00"],
      end: ["Di., 23. Juni 2026, 01:00", "Mo., 22. Juni 2026, 17:00"],
    },
  ])(
    "Datum geändert, Serie fremd geändert, $name: nur „folgende Termine“, ohne den Regel-Tag",
    async ({ theirs, start, end }) => {
      mockUpdateEvent.mockRejectedValueOnce(
        new EventConflictError({ ...theirs, updated_at: "2026-10-01T09:00:00.000Z" }),
      );
      await pressSaveOn("2026-06-22", "forward", setStartDay);

      await waitFor(() => expect(useConflictStore.getState().queue).toHaveLength(1));
      const row = (label: string, [saved, mine]: string[]) => ({
        label: `${label}, folgende Termine`,
        theirs: `Jetzt gespeichert: ${saved}`,
        mine: `Deine Fassung: ${mine}`,
      });
      expect(useConflictStore.getState().queue[0]!.rows).toEqual([
        row("Von", start),
        row("Bis", end),
      ]);
    },
  );

  describe("Termin ohne eigenen Override", () => {
    const stamp = "2026-10-01T09:00:00.000Z";
    /** Fremd an der Serie: neuer Titel und eine halbe Stunde später. */
    const shifted: EventWithRelations = {
      ...klavier,
      title: "Musikschule Nord",
      start_at: "2026-06-01T14:30:00.000Z",
      end_at: "2026-06-01T15:30:00.000Z",
      updated_at: stamp,
    };

    /** Speichert den 29.06. mit Ort „Raum 5“ gegen `theirs`. */
    async function saveAgainst(theirs: EventWithRelations) {
      mockUpdateEvent.mockRejectedValueOnce(new EventConflictError(theirs));
      await pressSaveOn("2026-06-29", "forward", setLocation);
    }

    it.each([
      {
        place: "Raum 8",
        first: [
          { label: "Ort", theirs: "Jetzt gespeichert: Raum 8", mine: "Deine Fassung: Raum 5" },
        ],
      },
      { place: "Raum 5", first: [] },
    ])(
      "fremd „Nur diesen“ mit Ort „$place“ und „Alle“ mit neuem Titel: Der Titel der Serie steht da",
      async ({ place, first }) => {
        await saveAgainst({
          ...klavier,
          title: "Musikschule Nord",
          updated_at: stamp,
          event_exceptions: [
            {
              ...klavier.event_exceptions![0]!,
              occurrence_date: "2026-06-29",
              override: {
                title: "Musikschule",
                start_at: "2026-06-29T14:00:00.000Z",
                end_at: "2026-06-29T15:00:00.000Z",
                location: place,
                description: null,
                all_day: false,
              },
              updated_at: stamp,
            },
          ],
        });

        await waitFor(() => expect(useConflictStore.getState().queue).toHaveLength(1));
        expect(mockUpdateEvent).toHaveBeenCalledTimes(1);
        expect(useConflictStore.getState().queue[0]!.rows).toEqual([
          ...first,
          {
            label: "Titel, folgende Termine",
            theirs: "Jetzt gespeichert: Musikschule Nord",
            mine: "Deine Fassung: Musikschule",
          },
        ]);
      },
    );

    // Wächter: Ohne fremden Override sagen Termin und Serie dasselbe.
    it("nur die Serie fremd geändert: eine Zeile je Feld, mit Tag und ohne Zusatz", async () => {
      await saveAgainst(shifted);

      await waitFor(() => expect(useConflictStore.getState().queue).toHaveLength(1));
      expect(useConflictStore.getState().queue[0]!.rows).toEqual([
        {
          label: "Titel",
          theirs: "Jetzt gespeichert: Musikschule Nord",
          mine: "Deine Fassung: Musikschule",
        },
        {
          label: "Von",
          theirs: "Jetzt gespeichert: Mo., 29. Juni 2026, 16:30",
          mine: "Deine Fassung: Mo., 29. Juni 2026, 16:00",
        },
        {
          label: "Bis",
          theirs: "Jetzt gespeichert: Mo., 29. Juni 2026, 17:30",
          mine: "Deine Fassung: Mo., 29. Juni 2026, 17:00",
        },
      ]);
    });

    it("fremde Änderung ohne Inhaltsabweichung: stilles Nachspeichern", async () => {
      await saveAgainst({ ...klavier, updated_at: stamp });

      await waitFor(() => expect(mockUpdateEvent).toHaveBeenCalledTimes(2));
      expect(useConflictStore.getState().queue).toHaveLength(0);
    });
  });

  it.each([
    {
      name: "vom Override nicht verdeckt: eine Zeile, die Werte sind dieselben",
      override: {},
      want: [["Ort", "Raum 9"]],
    },
    {
      name: "am Override anders als an der Serie: eine Zeile je Seite, auch bei gleicher eigener",
      override: { location: "Raum 8" },
      want: [
        ["Ort", "Raum 8"],
        ["Ort, folgende Termine", "Raum 9"],
      ],
    },
  ])("Ort der Serie fremd geändert, $name", async ({ override, want }) => {
    mockUpdateEvent.mockRejectedValueOnce(
      new EventConflictError({
        ...klavier,
        location: "Raum 9",
        event_exceptions: klavier.event_exceptions!.map((ex) => ({
          ...ex,
          override: { ...(ex.override as Record<string, string>), ...override },
        })),
        updated_at: "2026-10-01T09:00:00.000Z",
      }),
    );
    await pressSaveOn("2026-06-22", "forward", setLocation);

    await waitFor(() => expect(useConflictStore.getState().queue).toHaveLength(1));
    expect(useConflictStore.getState().queue[0]!.rows).toEqual(
      want.map(([label, theirs]) => ({
        label,
        theirs: `Jetzt gespeichert: ${theirs}`,
        mine: "Deine Fassung: Raum 5",
      })),
    );
  });

  it("fremde Änderung ohne Inhaltsabweichung: stilles Nachspeichern mit denselben tailChanges", async () => {
    const theirs = { ...klavier, updated_at: "2026-10-01T09:00:00.000Z" };
    mockUpdateEvent.mockRejectedValueOnce(new EventConflictError(theirs));
    await pressSaveOn("2026-06-22", "forward", setLocation);

    await waitFor(() => expect(mockUpdateEvent).toHaveBeenCalledTimes(2));
    const [[first], [second]] = mockUpdateEvent.mock.calls;
    expect(first.tailChanges).toBeDefined();
    expect(second.tailChanges).toEqual(first.tailChanges);
    expect(second.baseVersion).toBe(occurrenceVersion(theirs, "2026-06-22"));
    expect(useConflictStore.getState().queue).toHaveLength(0);
  });

  it("Datum geändert, fremde Änderung ohne Inhaltsabweichung: stilles Nachspeichern, die Serie wandert weiter mit", async () => {
    // `tailChanges` bleibt am Regel-Tag verankert, die Serien-Seite des Vergleichs
    // sieht im neuen Tag also keine Abweichung.
    const theirs = { ...klavier, updated_at: "2026-10-01T09:00:00.000Z" };
    mockUpdateEvent.mockRejectedValueOnce(new EventConflictError(theirs));
    await pressSaveOn("2026-06-22", "forward", setStartDay);

    await waitFor(() => expect(mockUpdateEvent).toHaveBeenCalledTimes(2));
    expect(mockUpdateEvent.mock.calls[1][0]).toMatchObject({ tailFollowsDay: true });
    expect(useConflictStore.getState().queue).toHaveLength(0);
  });

  it("Datum geändert, Konflikt am Titel der Serie: nur diese Zeile, „Deine Fassung speichern“ lässt die Serie mitwandern", async () => {
    const theirs = {
      ...klavier,
      title: "Musikschule Nord",
      updated_at: "2026-10-01T09:00:00.000Z",
    };
    mockUpdateEvent.mockRejectedValueOnce(new EventConflictError(theirs));
    await pressSaveOn("2026-06-22", "forward", setStartDay);

    await waitFor(() => expect(useConflictStore.getState().queue).toHaveLength(1));
    const { rows, onKeepMine } = useConflictStore.getState().queue[0]!;
    expect(rows.map((row) => row.label)).toEqual(["Titel, folgende Termine"]);

    await act(() => {
      onKeepMine();
    });
    await waitFor(() => expect(mockUpdateEvent).toHaveBeenCalledTimes(2));
    expect(mockUpdateEvent.mock.calls[1][0]).toMatchObject({
      tailFollowsDay: true,
      baseVersion: occurrenceVersion(theirs, "2026-06-22"),
    });
  });
});

describe("EventEditScreen: Hinweis zum Datum einer Serie", () => {
  async function renderRow(row: EventWithRelations) {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), row);
    await renderScreen(<EventEditScreen />, { queryClient });
  }

  /** Öffnet den Picker hinter dem Feld `labelKey` und wählt `iso`. */
  async function pick(labelKey: string, iso: string) {
    const label = i18n.t(labelKey).replace(/[()]/g, "\\$&");
    await fireEvent.press(screen.getByRole("button", { name: new RegExp(`^${label},`) }));
    await act(() => {
      mockPickerProps?.onPick(new Date(iso));
    });
  }

  const hint = () => screen.queryByText(i18n.t("cal.edit.dateStaysForAll"));
  // Ein Tag nach dem Start von `versionA`, in jeder Zone des Testlaufs.
  const nextDay = "2026-10-02T17:00:00.000Z";

  it("Wochenserie, Startdatum auf den nächsten Tag: sichtbar", async () => {
    await renderRow(seriesA);
    expect(hint()).toBeNull();
    await pick("cal.edit.fieldStartDate", nextDay);
    expect(hint()).toBeTruthy();
  });

  it("nicht darstellbare Regel, Startdatum geändert: sichtbar", async () => {
    await renderRow({ ...seriesA, rrule_interval: 2 });
    expect(screen.queryByRole("radio", { name: i18n.t("cal.recur.weekly") })).toBeNull();
    await pick("cal.edit.fieldStartDate", nextDay);
    expect(hint()).toBeTruthy();
  });

  it("nur die Uhrzeit geändert: nicht sichtbar", async () => {
    await renderRow(seriesA);
    await pick("cal.edit.fieldStart", "2026-10-01T16:00:00.000Z");
    expect(hint()).toBeNull();
  });

  it("nur das Enddatum geändert: nicht sichtbar", async () => {
    await renderRow(seriesA);
    await pick("cal.edit.fieldEndDate", nextDay);
    expect(hint()).toBeNull();
  });

  it("Einzeltermin, Datum geändert: nicht sichtbar", async () => {
    await renderRow(versionA);
    await pick("cal.edit.fieldStartDate", nextDay);
    expect(hint()).toBeNull();
  });

  async function changeCount(count: string) {
    await fireEvent.changeText(
      screen.getByLabelText(i18n.t("cal.create.fieldRecurrenceCount")),
      count,
    );
  }

  it("Anzahl geändert, Startdatum um eine Woche verschoben: sichtbar", async () => {
    await renderRow(seriesA);
    await changeCount("12");
    await pick("cal.edit.fieldStartDate", "2026-10-08T17:00:00.000Z");
    expect(hint()).toBeTruthy();
  });

  it("Anzahl geändert, Startdatum auf einen anderen Wochentag: nicht sichtbar", async () => {
    await renderRow(seriesA);
    await changeCount("12");
    await pick("cal.edit.fieldStartDate", nextDay);
    expect(hint()).toBeNull();
  });

  it("verschobene Occurrence zurück auf den Wochentag der Serie: sichtbar", async () => {
    mockSearchParams = { id: "e1", occ: "2026-06-22" };
    await renderRow(klavier);
    await changeCount("12");
    // Die Serie läuft montags, die Occurrence liegt am Dienstag; gewählt ist Montag, 29.06.
    await pick("cal.edit.fieldStartDate", "2026-06-29T16:00:00.000Z");
    expect(hint()).toBeTruthy();
  });

  it("Datum geändert und Wiederholung auf Keine: nicht sichtbar", async () => {
    await renderRow(seriesA);
    await pick("cal.edit.fieldStartDate", nextDay);
    await fireEvent.press(screen.getByRole("radio", { name: i18n.t("cal.recur.none") }));
    expect(hint()).toBeNull();
  });
});

describe("EventEditScreen: Schalter „Ganztägig“", () => {
  /** 1. Oktober, ganztägig in Berlin. */
  const allDayBerlin: EventWithRelations = {
    ...versionA,
    all_day: true,
    start_at: "2026-09-30T22:00:00.000Z",
    end_at: "2026-10-01T21:59:00.000Z",
  };
  /** Mit Uhrzeit: 16:00–17:00 in Berlin. */
  const timed: EventWithRelations = {
    ...versionA,
    start_at: "2026-10-01T14:00:00.000Z",
    end_at: "2026-10-01T15:00:00.000Z",
  };

  beforeEach(() => {
    mockUpdateEvent.mockReset();
    mockUpdateEvent.mockResolvedValue(undefined);
    mockPickScope.mockReset();
    mockNavState = stackedOverDetail();
    mockPrevent = undefined;
    useConflictStore.setState({ queue: [] });
  });

  async function renderRow(row: EventWithRelations) {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), row);
    await renderScreen(<EventEditScreen />, { queryClient });
  }

  const allDaySwitch = () => screen.getByRole("switch", { name: i18n.t("cal.create.fieldAllDay") });
  const toggle = () => fireEvent.press(allDaySwitch());
  const pressSave = () =>
    fireEvent.press(screen.getByRole("button", { name: i18n.t("cal.edit.save") }));

  /** Erwartet die beiden Zeitfelder mit diesen Werten; der Name trägt sie hinter dem Label. */
  function expectTimes(start: string, end: string) {
    expect(screen.getByLabelText(`${i18n.t("cal.edit.fieldStart")}, ${start}`)).toBeTruthy();
    expect(screen.getByLabelText(`${i18n.t("cal.edit.fieldEnd")}, ${end}`)).toBeTruthy();
  }

  it("Termin mit Uhrzeit, an: ganze Tage in der Zone des Termins, nicht des Geräts", async () => {
    // 06:00–07:30 am 2. Oktober in Auckland, auf dem Gerät noch der 1. Oktober.
    await renderRow({ ...versionA, timezone: "Pacific/Auckland" });
    expect(allDaySwitch()).not.toBeChecked();
    await toggle();

    expect(allDaySwitch()).toBeChecked();
    // Wie beim Anlegen: Die Zeitfelder bleiben stehen, zeigen „—“ und sind keine Knöpfe mehr.
    for (const key of ["cal.edit.fieldStart", "cal.edit.fieldEnd"]) {
      expect(screen.getByLabelText(i18n.t(key))).toHaveDisplayValue("—");
      expect(screen.queryByRole("button", { name: new RegExp(`^${i18n.t(key)},`) })).toBeNull();
    }
    await pressSave();
    expect(savedVars().changes).toMatchObject({
      all_day: true,
      start_at: "2026-10-01T11:00:00.000Z",
      end_at: "2026-10-02T10:59:00.000Z",
    });
  });

  it("ganztägiger Termin, aus: 09:00 und 10:00", async () => {
    await renderRow(allDayBerlin);
    expect(allDaySwitch()).toBeChecked();
    await toggle();

    expectTimes("09:00", "10:00");
    await pressSave();
    expect(savedVars().changes).toMatchObject({
      all_day: false,
      start_at: "2026-10-01T07:00:00.000Z",
      end_at: "2026-10-01T08:00:00.000Z",
    });
  });

  it("ganztägiger Termin in einer anderen Zone, aus: 09:00 und 10:00 dort", async () => {
    await renderRow(allDayAuckland);
    await toggle();
    await pressSave();

    expect(savedVars().changes).toMatchObject({
      all_day: false,
      start_at: "2026-10-27T20:00:00.000Z",
      end_at: "2026-10-27T21:00:00.000Z",
    });
  });

  it("an und wieder aus bei 16:00–17:00: alte Zeiten, Schließen fragt nicht nach", async () => {
    await renderRow(timed);
    await toggle();
    expect(mockPrevent).toBe(true);
    await toggle();

    expectTimes("16:00", "17:00");
    expect(mockPrevent).toBe(false);
  });

  it("ganztägiger Termin, aus und wieder an: Schließen fragt nicht nach", async () => {
    await renderRow(allDayBerlin);
    expect(mockPrevent).toBe(false);
    await toggle();
    expect(mockPrevent).toBe(true);
    await toggle();

    expect(mockPrevent).toBe(false);
  });

  it("ganztägiger Termin: eine eingetragene Uhrzeit übersteht an und wieder aus", async () => {
    await renderRow(allDayBerlin);
    await toggle();
    await fireEvent.press(
      screen.getByLabelText(new RegExp(`^${i18n.t("cal.edit.fieldEnd")}, 10:00`)),
    );
    await act(() => {
      mockPickerProps?.onPick(new Date("2026-10-01T13:00:00.000Z"));
    });
    expectTimes("09:00", "15:00");
    await toggle();
    await toggle();

    expectTimes("09:00", "15:00");
  });

  it.each<EditScope>(["this", "forward", "all"])(
    "Serie mit Uhrzeit, an, Umfang „%s“: der ganze Tag geht mit",
    async (scope) => {
      mockSearchParams = { id: "e1", occ: "2026-06-29" };
      mockPickScope.mockResolvedValue(scope);
      await renderRow(klavier);
      await toggle();
      await pressSave();
      await waitFor(() => expect(mockUpdateEvent).toHaveBeenCalledTimes(1));

      const vars = savedVars();
      expect(vars.scope).toBe(scope);
      expect(vars.changes).toMatchObject({
        all_day: true,
        start_at: "2026-06-28T22:00:00.000Z",
        end_at: "2026-06-29T21:59:00.000Z",
      });
    },
  );

  /** Die Zeilen „Von“ und „Bis“ des Konflikt-Dialogs. */
  async function timeRows() {
    await waitFor(() => expect(useConflictStore.getState().queue).toHaveLength(1));
    const { rows } = useConflictStore.getState().queue[0]!;
    expect(rows.map((row) => row.label)).toEqual([
      i18n.t("cal.edit.fieldStart"),
      i18n.t("cal.edit.fieldEnd"),
    ]);
    return rows;
  }

  it("Konflikt, fremd auf ganztägig gestellt: „Ganztägig“ statt Uhrzeit, auch bei gleichen Zeitpunkten", async () => {
    const theirs = { ...allDayBerlin, updated_at: "2026-10-01T09:00:00.000Z" };
    mockUpdateEvent.mockRejectedValueOnce(new EventConflictError(theirs));
    // Von 00:00 bis 23:59 mit Uhrzeit: Beide Seiten unterscheiden sich nur in `all_day`.
    await renderRow({ ...allDayBerlin, all_day: false });
    await pressSave();

    const [start, end] = await timeRows();
    expect(start!.theirs).toBe(`${i18n.t("conflict.theirs")}: Do., 1. Okt. 2026, Ganztägig`);
    expect(start!.mine).toBe(`${i18n.t("conflict.mine")}: Do., 1. Okt. 2026, 00:00`);
    expect(end!.theirs).toBe(`${i18n.t("conflict.theirs")}: Do., 1. Okt. 2026, Ganztägig`);
    expect(end!.mine).toBe(`${i18n.t("conflict.mine")}: Do., 1. Okt. 2026, 23:59`);
  });

  it("Konflikt, selbst auf ganztägig gestellt: „Ganztägig“ steht auf der eigenen Seite", async () => {
    const theirs: EventWithRelations = {
      ...timed,
      start_at: "2026-10-01T16:00:00.000Z",
      end_at: "2026-10-01T17:00:00.000Z",
      updated_at: "2026-10-01T09:00:00.000Z",
    };
    mockUpdateEvent.mockRejectedValueOnce(new EventConflictError(theirs));
    await renderRow(timed);
    await toggle();
    await pressSave();

    const [start, end] = await timeRows();
    expect(start!.theirs).toBe(`${i18n.t("conflict.theirs")}: Do., 1. Okt. 2026, 18:00`);
    expect(start!.mine).toBe(`${i18n.t("conflict.mine")}: Do., 1. Okt. 2026, Ganztägig`);
    expect(end!.mine).toBe(`${i18n.t("conflict.mine")}: Do., 1. Okt. 2026, Ganztägig`);
  });
});

describe("EventEditScreen: Leerzustand", () => {
  /** Titel, Ursache und „Schließen“ — der ganze Leerzustand. */
  function expectEmptyState(cause: "cal.error.eventGone" | "cal.error.network") {
    expect(screen.getByText(i18n.t("cal.edit.title"))).toBeTruthy();
    expect(screen.getByText(i18n.t(cause))).toBeTruthy();
    expect(screen.getByRole("button", { name: i18n.t("cal.detail.close") })).toBeTruthy();
  }

  it("Termin gelöscht: sagt, dass er nicht mehr existiert", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), null);
    await renderScreen(<EventEditScreen />, { queryClient });

    expectEmptyState("cal.error.eventGone");
  });

  it("Occurrence aus `occ` abgesagt: sagt, dass der Termin nicht mehr existiert", async () => {
    mockSearchParams = { id: "e1", occ: "2026-06-29" };
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), {
      ...klavier,
      event_exceptions: [
        {
          ...klavier.event_exceptions![0]!,
          id: "x-2026-06-29",
          occurrence_date: "2026-06-29",
          action: "cancelled",
          override: null,
        },
      ],
    } satisfies EventWithRelations);
    await renderScreen(<EventEditScreen />, { queryClient });

    expectEmptyState("cal.error.eventGone");
  });

  it("Erstes Laden scheitert: nennt die Ursache, nie die rohe Meldung", async () => {
    jest.mocked(fetchEventById).mockRejectedValueOnce(new TypeError("Network request failed"));
    // Ohne den `onError` des Test-Clients: der Fehler ist hier gewollt.
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    await renderScreen(<EventEditScreen />, { queryClient });

    await screen.findByText(i18n.t("cal.error.network"));
    expectEmptyState("cal.error.network");
    expect(screen.queryByText(/Network request failed/)).toBeNull();
  });
});
