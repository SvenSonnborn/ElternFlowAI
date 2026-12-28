import type { Session } from "@supabase/supabase-js";

import { onlineManager } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react-native";
import { addDays, endOfMonth, startOfMonth } from "date-fns";
import { useEffect } from "react";
import { Text, View } from "react-native";

import type { Database } from "@/features/supabase/database.types";

import { useSessionStore } from "@/features/auth/session";
import { usePendingDeleteStore } from "@/features/shared";
import { createTestQueryClient, renderScreen } from "@/testing/renderScreen";

import type { CreateEventVars } from "./createMutation";
import type { ApplyEventChange } from "./eventChange";
import type { EventWithRelations } from "./expand";
import type { DeleteEventVars, UpdateEventVars } from "./mutations";

import { useEvent, useFamilyEvents } from "./hooks";
import { useCreateEvent, useDeleteEvent, useUpdateEvent } from "./mutations";
import { useOptimisticEventsStore } from "./optimisticEvents";
import { calendarKeys, fetchEventById, fetchEventsInRange } from "./queries";
import { occurrenceVersion } from "./version";

// Die Mutationen laufen gegen gemockte Server-Funktionen. Die `useEvent`-Tests
// lesen nur den vorbefüllten Cache und rufen keine davon.
const mockUpsert = jest.fn<Promise<UpsertAnswer>, []>();
const mockApplyChange = jest.fn<ReturnType<ApplyEventChange>, Parameters<ApplyEventChange>>();

jest.mock("./queries", () => ({
  ...jest.requireActual<typeof import("./queries")>("./queries"),
  fetchEventsInRange: jest.fn(),
  fetchEventById: jest.fn(),
}));

jest.mock("./eventChange", () => ({
  ...jest.requireActual<typeof import("./eventChange")>("./eventChange"),
  createSupabaseApplyEventChange: () => mockApplyChange,
}));

// Überschreibt den werfenden Stub aus `testing/jest.setup.ts` mit genau der
// Kette, die `createEvent` ruft. Jeder andere Zugriff scheitert weiter laut.
jest.mock("@/features/supabase", () => ({
  supabase: {
    from: (table: string) => {
      if (table !== "events") throw new Error(`unerwartete Tabelle ${table}`);
      return { upsert: () => ({ select: () => mockUpsert() }) };
    },
  },
}));

interface UpsertAnswer {
  data: { id: string }[] | null;
  error: { message: string; code: string } | null;
}

/** Wöchentliche Serie ab Do 01.10.2026 19:00 Berlin; Einzeltermin über `rrule_freq: null`. */
function row(overrides: Partial<EventWithRelations> = {}): EventWithRelations {
  return {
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
    rrule_freq: "weekly",
    rrule_interval: 1,
    rrule_byweekday: null,
    rrule_count: null,
    rrule_until: null,
    created_by: null,
    created_at: "2026-09-01T00:00:00.000Z",
    updated_at: "2026-10-01T08:00:00.000Z",
    event_types: null,
    event_exceptions: [],
    ...overrides,
  };
}

function Probe({ occ }: { occ?: string }) {
  const { data } = useEvent("e1", occ);
  return <Text>{data ? data.occurrenceKey : "keine"}</Text>;
}

async function renderProbe(event: EventWithRelations, occ?: string) {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(calendarKeys.one("e1"), event);
  return renderScreen(<Probe occ={occ} />, { queryClient });
}

describe("useEvent", () => {
  it("Serie, unbekannter occ: keine Occurrence statt der ersten", async () => {
    const view = await renderProbe(row(), "2026-10-02");
    expect(view.getByText("keine")).toBeTruthy();
  });

  it("Serie, gültiger occ: genau diese Occurrence", async () => {
    const view = await renderProbe(row(), "2026-10-08");
    expect(view.getByText("2026-10-08")).toBeTruthy();
  });

  it("Einzeltermin, veralteter occ: seine Occurrence", async () => {
    const view = await renderProbe(row({ rrule_freq: null }), "2026-09-01");
    expect(view.getByText("2026-10-01")).toBeTruthy();
  });
});

function LoadingProbe() {
  const { data, isLoading } = useEvent("e1");
  return <Text>{`${isLoading ? "lädt" : "fertig"}, ${data === null ? "null" : "Termin"}`}</Text>;
}

describe("useEvent ohne Sitzung", () => {
  it("die deaktivierte Query zählt nicht als Laden", async () => {
    useSessionStore.setState({ session: null, initialized: true });
    const view = await renderScreen(<LoadingProbe />);
    expect(view.getByText("fertig, null")).toBeTruthy();
  });
});

describe("useEvent offline", () => {
  afterEach(() => onlineManager.setOnline(true));

  it("ohne Cache: der pausierte Abruf zählt als Laden, nicht als fehlender Termin", async () => {
    useSessionStore.setState({ session: { user: { id: "u1" } } as Session, initialized: true });
    jest.mocked(fetchEventById).mockReset().mockResolvedValue(null);
    onlineManager.setOnline(false);

    const view = await renderScreen(<LoadingProbe />);
    expect(view.getByText("lädt, null")).toBeTruthy();
    expect(fetchEventById).not.toHaveBeenCalled();

    await act(() => onlineManager.setOnline(true));
    await waitFor(() => expect(view.getByText("fertig, null")).toBeTruthy());
  });
});

type EventTypeRow = Database["public"]["Tables"]["event_types"]["Row"];

const OCTOBER = new Date(2026, 9, 1);
const NOVEMBER = new Date(2026, 10, 1);
const DECEMBER = new Date(2026, 11, 1);
const SERVER_ID = "0d4c6f0e-5a8e-4c1a-9a51-6a2b0f3c9e11";
const OCCURRENCE_KEY = "2026-10-30";
const offline = new Error("Netzwerk weg");

const familyType: EventTypeRow = {
  id: "t1",
  family_id: "f1",
  slug: "family",
  color: "primary",
  icon: "calendar",
  label: { de: "Familie", en: "Family" },
  created_at: "2026-01-01T00:00:00.000Z",
};

/**
 * Einzeltermin Fr 30.10.2026 19:00 Berlin — liegt in der Range von Oktober
 * (bis 07.11.) und von November (ab 25.10.).
 */
function single(overrides: Partial<EventWithRelations> = {}): EventWithRelations {
  return row({
    rrule_freq: null,
    start_at: "2026-10-30T18:00:00.000Z",
    end_at: "2026-10-30T19:30:00.000Z",
    ...overrides,
  });
}

/** Was der Server nach dem Anlegen liefert: die Zeile unter `vars.id`. */
function created(): EventWithRelations {
  return single({ id: SERVER_ID, event_types: familyType });
}

function createVars(): CreateEventVars {
  return {
    id: SERVER_ID,
    familyId: "f1",
    typeId: "t1",
    childId: null,
    parentId: null,
    title: "Elternabend",
    startAt: "2026-10-30T18:00:00.000Z",
    endAt: "2026-10-30T19:30:00.000Z",
    allDay: false,
    timezone: "Europe/Berlin",
    location: null,
    description: null,
    recurrence: "none",
    recurrenceCount: null,
    createdBy: null,
  };
}

function deleteVars(event: EventWithRelations): DeleteEventVars {
  return {
    scope: "all",
    eventId: event.id,
    occurrenceKey: OCCURRENCE_KEY,
    isRecurring: false,
    baseVersion: occurrenceVersion(event, OCCURRENCE_KEY),
    requestId: "a7f1c2d4-3b5e-4f60-8a9b-0c1d2e3f4a5b",
  };
}

function updateVars(event: EventWithRelations): UpdateEventVars {
  return {
    ...deleteVars(event),
    changes: {
      title: "Elternabend neu",
      start_at: event.start_at,
      end_at: event.end_at,
      location: null,
      description: null,
      all_day: event.all_day,
    },
    timezone: event.timezone,
  };
}

/**
 * Die Range, die `useFamilyEvents` für `first` bis `last` lädt — nachgebaut,
 * weil die Tests ihren Cache-Schlüssel vorbefüllen und ihr Laden einzeln
 * beantworten.
 */
function rangeOf(first: Date, last: Date = first): { start: Date; end: Date } {
  return { start: addDays(startOfMonth(first), -7), end: addDays(endOfMonth(last), 7) };
}

function rangeKey(first: Date, last: Date = first) {
  const { start, end } = rangeOf(first, last);
  return calendarKeys.range(start.toISOString(), end.toISOString());
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: Error) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => {};
  let reject: (reason: Error) => void = () => {};
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/**
 * Ein Makrotask: Bis er läuft, sind alle Mikrotasks durch — auch das Laden,
 * das eine Mutation angestoßen hat und das ein Mock sofort beantwortet.
 */
function tick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

interface Mutations {
  create: ReturnType<typeof useCreateEvent>;
  update: ReturnType<typeof useUpdateEvent>;
  remove: ReturnType<typeof useDeleteEvent>;
}

/** Eine Monatsansicht als Titelliste; reicht auf Wunsch die drei Mutationen heraus. */
function MonthProbe({
  month,
  lastMonth,
  onMutations,
}: {
  month: Date;
  lastMonth?: Date;
  onMutations?: (mutations: Mutations) => void;
}) {
  const { data, hasData } = useFamilyEvents(month, lastMonth);
  const create = useCreateEvent();
  const update = useUpdateEvent();
  const remove = useDeleteEvent();
  useEffect(() => {
    onMutations?.({ create, update, remove });
  });
  return (
    <>
      <Text testID={`hasdata-${month.getMonth() + 1}`}>{String(hasData)}</Text>
      <View testID={`monat-${month.getMonth() + 1}`}>
        {data.map((occurrence) => (
          <Text key={`${occurrence.eventId}|${occurrence.occurrenceKey}`}>{occurrence.title}</Text>
        ))}
      </View>
    </>
  );
}

/** Rendert eine Probe pro Monat; jeder Monat startet mit `rows` im Cache. */
async function renderMonths(rows: EventWithRelations[], months: readonly Date[] = [OCTOBER]) {
  const queryClient = createTestQueryClient();
  // Ohne `gcTime: Infinity` startet jede Mutation einen 5-Minuten-GC-Timer,
  // der einen Einzellauf von jest so lange offen hält.
  const defaults = queryClient.getDefaultOptions();
  queryClient.setDefaultOptions({
    ...defaults,
    mutations: { ...defaults.mutations, gcTime: Infinity },
  });
  queryClient.setQueryData(calendarKeys.types, [familyType]);
  for (const month of months) queryClient.setQueryData(rangeKey(month), rows);
  const handed: Mutations[] = [];
  await renderScreen(
    <>
      {months.map((month, index) => (
        <MonthProbe
          key={month.toISOString()}
          month={month}
          onMutations={index === 0 ? (mutations) => handed.push(mutations) : undefined}
        />
      ))}
    </>,
    { queryClient },
  );
  const mutations = handed.at(-1);
  if (!mutations) throw new Error("Die Probe hat keine Mutationen herausgereicht");
  return { queryClient, mutations };
}

/** Die angezeigten Zeilen mit genau dem Titel „Elternabend" in einem Monat. */
function elternabende(month: Date) {
  return within(screen.getByTestId(`monat-${month.getMonth() + 1}`)).queryAllByText("Elternabend");
}

/**
 * Die drei Mutationen bestätigen ihren Overlay-Eintrag, statt auf das Neuladen
 * zu warten ([ADR-051](../../docs/decision-log.md) Decision 1, 5 und 4).
 * Scheitert das Neuladen, bleibt die gespeicherte Änderung sichtbar.
 */
describe("Kalender-Mutationen: Overlay bis zur bestätigten Serverprojektion", () => {
  beforeEach(() => {
    jest.mocked(fetchEventsInRange).mockReset();
    jest.mocked(fetchEventById).mockReset();
    mockUpsert.mockReset();
    mockApplyChange.mockReset();
    mockUpsert.mockResolvedValue({ data: [{ id: SERVER_ID }], error: null });
    mockApplyChange.mockResolvedValue("applied");
  });

  afterEach(async () => {
    // Der Store lebt auf Modulebene und überdauerte sonst den Test. In `act`,
    // weil die Proben noch gemountet sind und auf das Leeren neu rendern.
    await act(() => useOptimisticEventsStore.getState().clear());
  });

  it("Anlegen, Neuladen scheitert: Termin bleibt", async () => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    const { queryClient, mutations } = await renderMonths([]);
    jest.mocked(fetchEventsInRange).mockRejectedValue(offline);

    await act(async () => {
      await mutations.create.mutateAsync(createVars());
      await tick();
    });

    expect(fetchEventsInRange).toHaveBeenCalledTimes(1);
    expect(queryClient.isFetching()).toBe(0);
    expect(errors.mock.calls).toEqual([["Query fehlgeschlagen:", offline]]);
    expect(elternabende(OCTOBER)).toHaveLength(1);
  });

  it("Bearbeiten, Neuladen scheitert: Änderung bleibt", async () => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    const event = single();
    const { queryClient, mutations } = await renderMonths([event]);
    jest.mocked(fetchEventById).mockResolvedValue(event);
    jest.mocked(fetchEventsInRange).mockRejectedValue(offline);

    await act(async () => {
      await mutations.update.mutateAsync(updateVars(event));
      await tick();
    });

    expect(mockApplyChange).toHaveBeenCalledTimes(1);
    expect(fetchEventsInRange).toHaveBeenCalledTimes(1);
    expect(queryClient.isFetching()).toBe(0);
    expect(errors.mock.calls).toEqual([["Query fehlgeschlagen:", offline]]);
    const october = within(screen.getByTestId("monat-10"));
    expect(october.queryAllByText("Elternabend neu")).toHaveLength(1);
    expect(october.queryAllByText("Elternabend")).toHaveLength(0);
  });

  describe("Serie: Vorausrechnung (Spec 2026-11-30 §1)", () => {
    const KEY = "2026-10-08";
    const biweekly = {
      rrule_freq: "weekly",
      rrule_interval: 2,
      rrule_byweekday: null,
      rrule_count: null,
      rrule_until: null,
    } as const;

    function seriesVars(
      master: EventWithRelations,
      overrides: Partial<UpdateEventVars> = {},
    ): UpdateEventVars {
      return {
        ...updateVars(master),
        occurrenceKey: KEY,
        isRecurring: true,
        baseVersion: occurrenceVersion(master, KEY),
        changes: {
          ...updateVars(master).changes,
          title: master.title,
          start_at: "2026-10-08T17:00:00.000Z",
        },
        ...overrides,
      };
    }

    /** Startet das Speichern und lässt es offen, bis der Test `finish` ruft. */
    async function startSave(mutations: Mutations, vars: UpdateEventVars) {
      const answer = deferred<"applied">();
      mockApplyChange.mockReturnValue(answer.promise);
      let saving: Promise<void> = Promise.resolve();
      await act(async () => {
        saving = mutations.update.mutateAsync(vars);
        await tick();
      });
      return {
        finish: async () => {
          answer.resolve("applied");
          await act(async () => {
            await saving;
            await tick();
          });
        },
      };
    }

    const entries = () => useOptimisticEventsStore.getState().entries;

    it("wöchentlich zu zweiwöchentlich: nur noch der neue Satz, ein series-Eintrag", async () => {
      const master = row();
      const { queryClient, mutations } = await renderMonths([master]);
      queryClient.setQueryData(calendarKeys.one("e1"), master);
      jest.mocked(fetchEventById).mockResolvedValue(master);
      jest.mocked(fetchEventsInRange).mockResolvedValue([master]);
      expect(elternabende(OCTOBER)).toHaveLength(6);

      const save = await startSave(mutations, seriesVars(master, { recurrence: biweekly }));

      expect(entries().map((entry) => entry.kind)).toEqual(["series"]);
      expect(elternabende(OCTOBER)).toHaveLength(3);
      await save.finish();
    });

    it.each([
      ["Fall 6a: Master fehlt im Cache", true],
      ["Fall 6b: baseVersion weicht vom Master im Cache ab", false],
    ])(
      "%s: Regeländerung bekommt keinen Eintrag, Alle mit Titel ein update",
      async (_n, missing) => {
        const master = row();
        const { queryClient, mutations } = await renderMonths([master]);
        if (!missing) queryClient.setQueryData(calendarKeys.one("e1"), master);
        const stale = missing ? undefined : "1999-01-01T00:00:00.000Z|1999-01-01T00:00:00.000Z";
        const overrides = stale === undefined ? {} : { baseVersion: stale };
        jest.mocked(fetchEventById).mockResolvedValue(master);
        jest.mocked(fetchEventsInRange).mockResolvedValue([master]);

        const rule = await startSave(
          mutations,
          seriesVars(master, { recurrence: biweekly, ...overrides }),
        );
        expect(entries()).toEqual([]);
        await rule.finish();
        await act(() => useOptimisticEventsStore.getState().clear());

        const title = await startSave(mutations, seriesVars(master, overrides));
        expect(entries().map((entry) => entry.kind)).toEqual(["update"]);
        await title.finish();
      },
    );

    it("Alle mit tailChanges: der update-Eintrag trägt sie nicht", async () => {
      // `tailChanges` gilt nur unter „dieser und folgende“; ein Eintrag mit ihnen
      // ließe das Overlay Folgetermine mit den Serienwerten malen.
      const master = row();
      const { mutations } = await renderMonths([master]);
      jest.mocked(fetchEventById).mockResolvedValue(master);
      jest.mocked(fetchEventsInRange).mockResolvedValue([master]);

      const save = await startSave(
        mutations,
        seriesVars(master, { tailChanges: seriesVars(master).changes }),
      );

      const [entry] = entries();
      expect(entry!.kind).toBe("update");
      expect(entry).not.toHaveProperty("tailChanges");
      await save.finish();
    });

    it("Fall 9: Server lehnt ab, Eintrag weg, der Monat zeigt den alten Satz", async () => {
      const master = row();
      const { queryClient, mutations } = await renderMonths([master]);
      queryClient.setQueryData(calendarKeys.one("e1"), master);
      jest.mocked(fetchEventById).mockResolvedValue(master);
      const errors = jest.spyOn(console, "error").mockImplementation(() => {});
      mockApplyChange.mockRejectedValue(offline);

      await act(async () => {
        await expect(
          mutations.update.mutateAsync(seriesVars(master, { recurrence: biweekly })),
        ).rejects.toBe(offline);
        await tick();
      });

      expect(entries()).toEqual([]);
      expect(elternabende(OCTOBER)).toHaveLength(6);
      errors.mockRestore();
    });

    it("forward auf einem Override: während des Speicherns Override-Titel an der Occurrence, Serientitel danach", async () => {
      // Spec 2026-12-08, Nr. 7. „Klavier": montags 16:00 Berlin, zehnmal ab
      // 01.06.; der 22.06. ist auf Di 23.06. 18:00 verschoben.
      const JUNE = new Date(2026, 5, 1);
      const klavier = row({
        title: "Musikschule",
        start_at: "2026-06-01T14:00:00.000Z",
        end_at: "2026-06-01T15:00:00.000Z",
        rrule_count: 10,
        event_exceptions: [
          {
            id: "ex-2026-06-22",
            event_id: "e1",
            occurrence_date: "2026-06-22",
            action: "modified",
            override: {
              title: "Musikschule Raum 2",
              start_at: "2026-06-23T16:00:00.000Z",
              end_at: "2026-06-23T17:00:00.000Z",
            },
            created_at: "2026-06-01T00:00:00.000Z",
            updated_at: "2026-06-02T00:00:00.000Z",
          },
        ],
      });
      const { mutations } = await renderMonths([klavier], [JUNE]);
      jest.mocked(fetchEventById).mockResolvedValue(klavier);
      jest.mocked(fetchEventsInRange).mockResolvedValue([klavier]);

      const save = await startSave(
        mutations,
        seriesVars(klavier, {
          scope: "forward",
          occurrenceKey: "2026-06-22",
          baseVersion: occurrenceVersion(klavier, "2026-06-22"),
          changes: {
            title: "Musikschule Raum 2",
            start_at: "2026-06-23T16:00:00.000Z",
            end_at: "2026-06-23T17:00:00.000Z",
            location: "Raum 5",
            description: null,
            all_day: false,
          },
          tailChanges: {
            title: "Musikschule",
            start_at: "2026-06-22T14:00:00.000Z",
            end_at: "2026-06-22T15:00:00.000Z",
            location: "Raum 5",
            description: null,
            all_day: false,
          },
        }),
      );

      expect(entries().map((entry) => entry.kind)).toEqual(["update"]);
      const june = within(screen.getByTestId("monat-6"));
      expect(june.queryAllByText("Musikschule Raum 2")).toHaveLength(1);
      // 01., 08., 15.06. vor dem Schnitt; 29.06. und 06.07. aus der neuen Serie.
      expect(june.queryAllByText("Musikschule")).toHaveLength(5);
      await save.finish();
    });
  });

  it("Löschen, Neuladen scheitert: Termin bleibt weg", async () => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    const event = single();
    const { queryClient, mutations } = await renderMonths([event]);
    jest.mocked(fetchEventById).mockResolvedValue(event);
    const refetch = deferred<EventWithRelations[]>();
    jest.mocked(fetchEventsInRange).mockReturnValue(refetch.promise);
    const vars = deleteVars(event);
    const store = usePendingDeleteStore.getState();

    // Derselbe Weg wie `useUndoableDelete`: vormerken, dann ausführen.
    const pendingId = await act(() =>
      store.schedule(
        "event",
        { eventId: vars.eventId, occurrenceKey: vars.occurrenceKey, scope: vars.scope },
        () => mutations.remove.mutateAsync(vars),
      ),
    );
    const commit = { done: false };
    await act(async () => {
      void store.commit(pendingId).then(() => {
        commit.done = true;
      });
      await tick();
    });

    // Das DELETE ist durch, das Neuladen hängt noch.
    expect(mockApplyChange).toHaveBeenCalledTimes(1);
    expect(fetchEventsInRange).toHaveBeenCalledTimes(1);
    expect(elternabende(OCTOBER)).toHaveLength(0);
    const releasedBeforeRefetch = usePendingDeleteStore.getState().entries.length === 0;

    await act(async () => {
      refetch.reject(offline);
      await tick();
    });
    await waitFor(() => expect(commit.done).toBe(true));

    expect(queryClient.isFetching()).toBe(0);
    expect(errors.mock.calls).toEqual([["Query fehlgeschlagen:", offline]]);
    expect(elternabende(OCTOBER)).toHaveLength(0);
    // Der Pending-Delete-Store hatte schon vor dem gescheiterten Neuladen
    // freigegeben: Die Lücke dazwischen ist oben geprüft, nicht übersprungen.
    expect(releasedBeforeRefetch).toBe(true);
  });

  it("Zwei Monate, Antworten zu verschiedenen Zeiten", async () => {
    const { queryClient, mutations } = await renderMonths([], [OCTOBER, NOVEMBER]);
    const fetches = new Map<string, Deferred<EventWithRelations[]>>();
    jest.mocked(fetchEventsInRange).mockImplementation((rangeStart) => {
      const answer = deferred<EventWithRelations[]>();
      fetches.set(rangeStart.toISOString(), answer);
      return answer.promise;
    });
    const answer = (month: Date, rows: EventWithRelations[]) => {
      const pending = fetches.get(rangeOf(month).start.toISOString());
      if (!pending) throw new Error(`Kein Laden für ${month.toISOString()}`);
      pending.resolve(rows);
    };

    const save = { done: false };
    await act(async () => {
      void mutations.create.mutateAsync(createVars()).then(() => {
        save.done = true;
      });
      await tick();
    });
    expect(fetches.size).toBe(2);

    await act(async () => {
      answer(NOVEMBER, [created()]);
      await tick();
    });
    expect(elternabende(OCTOBER)).toHaveLength(1);
    expect(elternabende(NOVEMBER)).toHaveLength(1);
    // Oktober hat noch nicht geantwortet, das Speichern ist trotzdem durch:
    // Keine Mutation wartet auf das Neuladen (ADR-051, Consequences zum Warten).
    expect(save.done).toBe(true);

    await act(async () => {
      answer(OCTOBER, [created()]);
      await tick();
    });
    expect(queryClient.isFetching()).toBe(0);
    expect(elternabende(OCTOBER)).toHaveLength(1);
    expect(elternabende(NOVEMBER)).toHaveLength(1);
    expect(useOptimisticEventsStore.getState().entries).toEqual([]);
  });

  it("Fehler beim Anlegen: Eintrag weg, kein Neuladen", async () => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    const { mutations } = await renderMonths([]);
    const failure = { message: "permission denied", code: "42501" };
    const upsert = deferred<UpsertAnswer>();
    mockUpsert.mockReturnValue(upsert.promise);

    const save: { error?: unknown } = {};
    await act(async () => {
      void mutations.create.mutateAsync(createVars()).catch((error: unknown) => {
        save.error = error;
      });
      await tick();
    });
    // Unterwegs steht der Termin schon im Kalender.
    expect(elternabende(OCTOBER)).toHaveLength(1);

    await act(async () => {
      upsert.resolve({ data: null, error: failure });
      await tick();
    });

    expect(save.error).toBe(failure);
    expect(errors.mock.calls).toEqual([["Mutation fehlgeschlagen:", failure]]);
    expect(elternabende(OCTOBER)).toHaveLength(0);
    expect(fetchEventsInRange).not.toHaveBeenCalled();
    expect(useOptimisticEventsStore.getState().entries).toEqual([]);
  });

  it("Abmelden während des Anlegens: Termin kommt nicht zurück", async () => {
    const { queryClient, mutations } = await renderMonths([]);
    const upsert = deferred<UpsertAnswer>();
    mockUpsert.mockReturnValue(upsert.promise);
    // Das Neuladen des nächsten Kontos hängt: Bis es antwortet, zeigt der
    // Monat dessen älteren Datenstand, und genau dort gälte ein neu angelegter
    // gespeicherter Eintrag.
    const refetch = deferred<EventWithRelations[]>();
    jest.mocked(fetchEventsInRange).mockReturnValue(refetch.promise);

    const save = { done: false };
    await act(async () => {
      void mutations.create.mutateAsync(createVars()).then(() => {
        save.done = true;
      });
      await tick();
    });
    expect(elternabende(OCTOBER)).toHaveLength(1);

    // Dieselben zwei Schritte wie `useClearOnAccountChange`, ohne auf die
    // Mutation zu warten; danach lädt das nächste Konto denselben Range-Key.
    await act(() => {
      queryClient.clear();
      useOptimisticEventsStore.getState().clear();
      queryClient.setQueryData(rangeKey(OCTOBER), []);
    });
    expect(elternabende(OCTOBER)).toHaveLength(0);

    await act(async () => {
      upsert.resolve({ data: [{ id: SERVER_ID }], error: null });
      await tick();
    });

    expect(save.done).toBe(true);
    expect(fetchEventsInRange).toHaveBeenCalledTimes(1);
    expect(elternabende(OCTOBER)).toHaveLength(0);
    expect(useOptimisticEventsStore.getState().entries).toEqual([]);

    await act(async () => {
      refetch.resolve([]);
      await tick();
    });
  });

  it("Abmelden während des Löschens: kein Eintrag kommt zurück", async () => {
    const event = single();
    const { queryClient, mutations } = await renderMonths([event]);
    jest.mocked(fetchEventById).mockResolvedValue(event);
    const applied = deferred<Awaited<ReturnType<ApplyEventChange>>>();
    mockApplyChange.mockReturnValue(applied.promise);
    const refetch = deferred<EventWithRelations[]>();
    jest.mocked(fetchEventsInRange).mockReturnValue(refetch.promise);

    const remove = { done: false };
    await act(async () => {
      void mutations.remove.mutateAsync(deleteVars(event)).then(() => {
        remove.done = true;
      });
      await tick();
    });
    expect(mockApplyChange).toHaveBeenCalledTimes(1);

    // Dieselben zwei Schritte wie `useClearOnAccountChange`, ohne auf die
    // Mutation zu warten; danach lädt das nächste Konto denselben Range-Key.
    await act(() => {
      queryClient.clear();
      useOptimisticEventsStore.getState().clear();
      queryClient.setQueryData(rangeKey(OCTOBER), []);
    });

    await act(async () => {
      applied.resolve("applied");
      await tick();
    });

    expect(remove.done).toBe(true);
    expect(fetchEventsInRange).not.toHaveBeenCalled();
    expect(useOptimisticEventsStore.getState().entries).toEqual([]);

    await act(async () => {
      refetch.resolve([]);
      await tick();
    });
  });
});

/**
 * `hasData` trennt „der Server hat nie geantwortet“ von „das Neuladen ist
 * gescheitert“ ([ADR-051](../../docs/decision-log.md) Decision 7).
 */
describe("useFamilyEvents: hasData", () => {
  beforeEach(() => {
    jest.mocked(fetchEventsInRange).mockReset();
  });

  it("hasData bleibt nach gescheitertem Refetch", async () => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    const { queryClient } = await renderMonths([single()]);
    jest.mocked(fetchEventsInRange).mockRejectedValue(offline);

    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: rangeKey(OCTOBER) });
    });
    await waitFor(() => expect(queryClient.getQueryState(rangeKey(OCTOBER))?.status).toBe("error"));

    expect(fetchEventsInRange).toHaveBeenCalledTimes(1);
    expect(errors.mock.calls).toEqual([["Query fehlgeschlagen:", offline]]);
    expect(screen.getByTestId("hasdata-10").props.children).toBe("true");
    expect(elternabende(OCTOBER)).toHaveLength(1);
  });

  it("hasData ohne Daten: false", async () => {
    jest.mocked(fetchEventsInRange).mockReturnValue(new Promise(() => {}));
    await renderScreen(<MonthProbe month={OCTOBER} />);

    expect(screen.getByTestId("hasdata-10").props.children).toBe("false");
  });
});

/**
 * Die Kollisionsprüfung beim Anlegen lädt bis zum Monat des Terminendes. Endet
 * die Spanne im Monat ihres Starts, bleibt es der Key des Kalender-Tabs.
 */
describe("useFamilyEvents: Fenster über mehrere Monate", () => {
  beforeEach(() => {
    jest.mocked(fetchEventsInRange).mockReset();
  });

  it("zwei Monate laden vom Anfang des ersten bis zum Ende des zweiten", async () => {
    jest.mocked(fetchEventsInRange).mockResolvedValue([]);
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.types, [familyType]);

    await renderScreen(<MonthProbe month={OCTOBER} lastMonth={DECEMBER} />, { queryClient });

    const { start, end } = rangeOf(OCTOBER, DECEMBER);
    expect(fetchEventsInRange).toHaveBeenCalledWith(start, end);
  });

  it("ein Ende im selben Monat trifft den Cache des Ein-Monats-Aufrufs", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.types, [familyType]);
    queryClient.setQueryData(rangeKey(OCTOBER), []);

    await renderScreen(<MonthProbe month={OCTOBER} lastMonth={new Date(2026, 9, 31)} />, {
      queryClient,
    });

    expect(fetchEventsInRange).not.toHaveBeenCalled();
    expect(queryClient.getQueryCache().findAll({ queryKey: calendarKeys.eventsRoot })).toHaveLength(
      1,
    );
  });
});

/**
 * `loadFailed` hängt nicht am `error`: Den setzt React Query beim Neustart einer
 * Query ohne Daten zurück.
 */
describe("useFamilyEvents: loadFailed", () => {
  beforeEach(() => {
    jest.mocked(fetchEventsInRange).mockReset();
  });

  async function renderState() {
    const handed: ReturnType<typeof useFamilyEvents>[] = [];
    function StateProbe() {
      const result = useFamilyEvents(OCTOBER);
      useEffect(() => {
        handed.push(result);
      });
      return null;
    }
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(calendarKeys.types, [familyType]);
    await renderScreen(<StateProbe />, { queryClient });
    return { queryClient, state: () => handed.at(-1)! };
  }

  it("erster Abruf scheitert: bleibt beim erneuten Versuch wahr, nach Erfolg falsch", async () => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    jest.mocked(fetchEventsInRange).mockRejectedValue(offline);
    const { state } = await renderState();
    await waitFor(() => expect(state().loadFailed).toBe(true));

    const answer = deferred<EventWithRelations[]>();
    jest.mocked(fetchEventsInRange).mockReturnValue(answer.promise);
    await act(async () => {
      state().refetch();
      await tick();
    });
    expect(state()).toMatchObject({ loadFailed: true, isLoading: true });

    await act(async () => {
      answer.resolve([]);
      await tick();
    });
    expect(state()).toMatchObject({ loadFailed: false, isLoading: false, hasData: true });
    expect(errors.mock.calls).toEqual([["Query fehlgeschlagen:", offline]]);
  });

  it("scheitert nur das Nachladen: falsch", async () => {
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    jest.mocked(fetchEventsInRange).mockResolvedValue([]);
    const { queryClient, state } = await renderState();
    await waitFor(() => expect(state().hasData).toBe(true));

    jest.mocked(fetchEventsInRange).mockRejectedValue(offline);
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: rangeKey(OCTOBER) });
      await tick();
    });

    expect(queryClient.getQueryState(rangeKey(OCTOBER))?.status).toBe("error");
    expect(state().loadFailed).toBe(false);
    expect(errors.mock.calls).toEqual([["Query fehlgeschlagen:", offline]]);
  });
});
