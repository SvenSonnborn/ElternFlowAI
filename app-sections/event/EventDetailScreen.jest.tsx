import { fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";

import type { EditScope } from "@/features/calendar";
import type { EventWithRelations } from "@/features/calendar/expand";

import { lightTheme } from "@/design-system/themes";
import { calendarKeys } from "@/features/calendar/queries";
import i18n from "@/features/i18n";
import { refocus } from "@/testing/focusEffect";
import { createTestQueryClient, renderScreen } from "@/testing/renderScreen";
import { tapTwice } from "@/testing/tapTwice";

import { EventDetailScreen } from "./EventDetailScreen";

const mockToggle = jest.fn();
const mockShowAlert = jest.fn();
const mockConfirm = jest.fn<Promise<boolean>, unknown[]>();
const mockPickScope = jest.fn<Promise<EditScope | null>, unknown[]>();
let mockRemindersError = false;

jest.mock("@/app-sections/shared", () => ({
  ...jest.requireActual<typeof import("@/app-sections/shared")>("@/app-sections/shared"),
  confirmDestructive: (...args: unknown[]) => mockConfirm(...args),
  showAlert: (...args: unknown[]) => {
    mockShowAlert(...args);
  },
  useToast: () => ({ show: jest.fn(), dismiss: jest.fn() }),
}));

jest.mock("@/features/calendar", () => ({
  ...jest.requireActual<typeof import("@/features/calendar")>("@/features/calendar"),
  useEventReminders: () => ({
    data: [],
    isPending: false,
    isError: mockRemindersError,
    refetch: jest.fn(),
  }),
  useToggleReminder: () => ({ mutate: mockToggle, isPending: false }),
}));

jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useCurrentParent: () => ({ data: { family_id: "f1" } }),
  useFamilyChildren: () => ({ data: [] }),
  useFamilyParents: () => ({ data: [] }),
}));

jest.mock("./scopeDialog", () => ({
  pickScope: (...args: unknown[]) => mockPickScope(...args),
}));

jest.mock("expo-router", () => ({
  useFocusEffect:
    jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
      .useFocusEffectMock,
  useLocalSearchParams: () => ({ id: "e1" }),
  router: {
    canGoBack: jest.fn(() => true),
    back: jest.fn(),
    dismiss: jest.fn(),
    dismissAll: jest.fn(),
    replace: jest.fn(),
    push: jest.fn(),
  },
  Stack: { Screen: () => null },
}));

/** Einzeltermin "Elternabend", mittags in Ortszeit, damit der Tag in jeder Zone der 1. 10. bleibt. */
const event: EventWithRelations = {
  id: "e1",
  family_id: "f1",
  type_id: "t1",
  child_id: null,
  parent_id: null,
  title: "Elternabend",
  description: null,
  location: null,
  start_at: new Date(2026, 9, 1, 12, 0).toISOString(),
  end_at: new Date(2026, 9, 1, 13, 30).toISOString(),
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

describe("EventDetailScreen: Erinnerungs-Fehler", () => {
  it("zeigt eine übersetzte Meldung statt der rohen Server-Meldung", async () => {
    mockToggle.mockImplementation((_vars: unknown, opts: { onError: (err: unknown) => void }) =>
      opts.onError({ code: "42501", message: "new row violates row-level security policy" }),
    );
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), event);
    await renderScreen(<EventDetailScreen />, { queryClient });

    // Die Zeile ist der Schalter; der RN-Schalter darin ist verborgen.
    const row = screen.getByRole("switch", { name: i18n.t("cal.detail.reminder24h") });
    expect(row).not.toBeChecked();
    expect(screen.getAllByRole("switch")).toHaveLength(2);
    await fireEvent.press(row);

    expect(mockShowAlert).toHaveBeenCalledWith({
      title: i18n.t("cal.detail.reminderError"),
      body: i18n.t("cal.error.notAuthenticated"),
    });
  });
});

describe("EventDetailScreen: Typ-Pille", () => {
  it("beschriftet den Typ in Textfarbe, nicht in der Typfarbe", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), event);
    await renderScreen(<EventDetailScreen />, { queryClient });
    expect(screen.getByText("Familie")).not.toHaveStyle({ color: lightTheme.eventFamily });
  });
});

describe("EventDetailScreen: zu Hause", () => {
  it("zeigt keine zweite Zeile mit der deutschen Zeit", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), event);
    await renderScreen(<EventDetailScreen />, { queryClient });
    expect(screen.getByText(/12:00 – 13:30$/)).toBeTruthy();
    expect(screen.queryByText(/In Deutschland/)).toBeNull();
  });
});

describe("EventDetailScreen: gesperrte Erinnerung", () => {
  afterEach(() => {
    mockRemindersError = false;
  });

  it("dimmt den Schalter, solange die Zeile gesperrt ist", async () => {
    mockRemindersError = true;
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), event);
    await renderScreen(<EventDetailScreen />, { queryClient });

    const row = screen.getByRole("switch", { name: i18n.t("cal.detail.reminder24h") });
    expect(row).toBeDisabled();
    // Ohne Dimmen sähe die gesperrte Zeile bedienbar aus, und ein Tipp täte nichts.
    expect(within(row).getByRole("switch", { includeHiddenElements: true })).toHaveStyle({
      opacity: 0.5,
    });
  });
});

describe("EventDetailScreen: Datumsformat folgt der Sprache", () => {
  const multiDay: EventWithRelations = {
    ...event,
    end_at: new Date(2026, 9, 3, 13, 30).toISOString(),
  };

  async function renderEvent(row: EventWithRelations, language: "de" | "en") {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), row);
    await renderScreen(<EventDetailScreen />, { queryClient, language });
  }

  it("Englisch, eintägig: Monat vor dem Tag", async () => {
    await renderEvent(event, "en");
    expect(screen.getByText(/^Thursday, October 1 · /)).toBeTruthy();
  });

  it("Englisch, mehrtägig: beide Enden im Muster Thu, Oct 1", async () => {
    await renderEvent(multiDay, "en");
    expect(screen.getByText(/^Thu, Oct 1 – Sat, Oct 3 · /)).toBeTruthy();
  });

  it("Deutsch, eintägig: Punkt nach dem Tag", async () => {
    await renderEvent(event, "de");
    expect(screen.getByText(/^Donnerstag, 1. Oktober · /)).toBeTruthy();
  });

  it("Deutsch, mehrtägig: Punkt nach dem Tag", async () => {
    await renderEvent(multiDay, "de");
    expect(screen.getByText(/^Do., 1. Okt. – Sa., 3. Okt. · /)).toBeTruthy();
  });
});

describe("EventDetailScreen: Bearbeiten und Löschen sperren synchron", () => {
  const series: EventWithRelations = { ...event, rrule_freq: "weekly" };

  async function renderEvent(row: EventWithRelations) {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.one("e1"), row);
    await renderScreen(<EventDetailScreen />, { queryClient });
  }
  const editButton = () => screen.getByRole("button", { name: i18n.t("cal.detail.edit") });
  const deleteButton = () => screen.getByRole("button", { name: i18n.t("cal.detail.delete") });

  beforeEach(() => {
    jest.clearAllMocks();
    mockConfirm.mockReset();
  });

  it("Doppeltipp auf Bearbeiten: ein Push", async () => {
    await renderEvent(event);
    await tapTwice(editButton());
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it("Bearbeiten wirkt nach refocus wieder", async () => {
    await renderEvent(event);
    await tapTwice(editButton());
    await refocus();
    await tapTwice(editButton());
    expect(router.push).toHaveBeenCalledTimes(2);
  });

  it("Doppeltipp auf Löschen: ein Dialog", async () => {
    mockConfirm.mockReturnValue(new Promise<boolean>(() => {}));
    await renderEvent(event);
    await tapTwice(deleteButton());
    expect(mockConfirm).toHaveBeenCalledTimes(1);
  });

  it("Löschen abgebrochen: Bearbeiten wirkt", async () => {
    mockConfirm.mockResolvedValue(false);
    await renderEvent(event);
    await tapTwice(deleteButton());
    await tapTwice(editButton());
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it("Umfang abgebrochen (Serie): Löschen fragt erneut", async () => {
    mockConfirm.mockResolvedValue(true);
    mockPickScope.mockResolvedValue(null);
    await renderEvent(series);
    await tapTwice(deleteButton());
    await tapTwice(deleteButton());
    expect(mockConfirm).toHaveBeenCalledTimes(2);
    expect(router.back).not.toHaveBeenCalled();
  });
});
