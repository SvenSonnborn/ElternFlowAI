import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { MutationObserver, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";

import { calendarKeys } from "@/features/calendar/queries";
import { mealKeys } from "@/features/meals/queries";
import { taskKeys } from "@/features/tasks/keys";
import { createTestQueryClient } from "@/testing/renderScreen";

import type { FamilyChange } from "./normalize";
import type { RealtimeStatus } from "./status";
import type { SubscribeToFamilyChangesArgs } from "./subscribe";

import { COALESCE_WINDOW_MS } from "./coalesce";
import { reconnectInvalidationKeys } from "./dispatch";
import { DEGRADED_AFTER_MS } from "./reconnect";
import { useRealtimeStatusStore } from "./status";
import { subscribeToFamilyChanges } from "./subscribe";
import { useFamilyRealtime } from "./useFamilyRealtime";

// Der Test spielt den Kanal: Jeder Aufruf von `subscribeToFamilyChanges` legt
// einen `FakeChannel` an, über den der Test Status und Änderungen meldet und
// den Aufbau abschließt oder scheitern lässt. Die Regeln darunter (`coalesce`,
// `reconnect`, `dispatch`) laufen echt; geprüft wird ihr Zusammenspiel im Hook.
jest.mock("./subscribe", () => ({ subscribeToFamilyChanges: jest.fn() }));

let mockFamilyId: string | null = "f1";
jest.mock("@/features/auth", () => ({
  useCurrentParent: () => ({ data: mockFamilyId ? { family_id: mockFamilyId } : undefined }),
}));

interface FakeChannel {
  args: SubscribeToFamilyChangesArgs;
  cleanup: jest.Mock;
  resolve: () => void;
  reject: (error: unknown) => void;
}

let channels: FakeChannel[] = [];

beforeEach(() => {
  jest.useFakeTimers();
  mockFamilyId = "f1";
  channels = [];
  useRealtimeStatusStore.setState({ status: "idle", degraded: false, recentChanges: [] });
  jest.mocked(subscribeToFamilyChanges).mockImplementation(
    (args) =>
      new Promise((resolve, reject) => {
        const cleanup = jest.fn();
        channels.push({ args, cleanup, resolve: () => resolve(cleanup), reject });
      }),
  );
});

afterEach(() => {
  jest.useRealTimers();
});

async function mount() {
  const queryClient = createTestQueryClient();
  const invalidate = jest.spyOn(queryClient, "invalidateQueries");
  const view = await renderHook(() => useFamilyRealtime(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
  const invalidatedKeys = () => invalidate.mock.calls.map(([filters]) => filters?.queryKey);
  return { ...view, queryClient, invalidatedKeys };
}

/** Schließt den Aufbau des Kanals ab und meldet ihn als abonniert. */
async function connect(channel: FakeChannel | undefined) {
  await act(() => channel?.resolve());
  await report(channel, "subscribed");
}

async function report(channel: FakeChannel | undefined, status: RealtimeStatus) {
  await act(() => channel?.args.onStatus?.(status));
}

async function send(channel: FakeChannel | undefined, rowId: string) {
  await deliver(channel, eventChange(rowId));
}

async function deliver(channel: FakeChannel | undefined, change: FamilyChange) {
  await act(() => channel?.args.onChange(change));
}

async function advance(ms: number) {
  await act(() => jest.advanceTimersByTime(ms));
}

function eventChange(rowId: string): FamilyChange {
  return { table: "events", type: "UPDATE", rowId, record: null, oldRecord: null, receivedAt: 0 };
}

function mealChange(): FamilyChange {
  return {
    table: "meal_plan_entries",
    type: "UPDATE",
    rowId: "m1",
    record: null,
    oldRecord: null,
    receivedAt: 0,
  };
}

function taskChange(): FamilyChange {
  return {
    table: "tasks",
    type: "UPDATE",
    rowId: "t1",
    record: null,
    oldRecord: null,
    receivedAt: 0,
  };
}

/**
 * Startet eine Mutation, die läuft, bis der Test sie abschließt — so, wie ein
 * Schreib-Hook mit `mutationKey` sie stellt. Der Hook sieht sie nur über
 * `isMutating`, also braucht es keinen Hook, nur den Cache. `pending` ist sie
 * gleich nach `mutate()`: TanStack setzt den Status synchron.
 */
function startMutation(queryClient: QueryClient, mutationKey: QueryKey) {
  let resolve: () => void = () => {};
  let reject: (error: Error) => void = () => {};
  const outcome = new Promise<void>((res, rej) => {
    resolve = () => res();
    reject = rej;
  });
  const observer = new MutationObserver(queryClient, { mutationKey, mutationFn: () => outcome });
  // `mutate()` lehnt nach `reject()` ab. Der Test wartet darauf nur, bis die
  // Mutation sich gesetzt hat; ohne `catch` wäre das eine unbehandelte Ablehnung.
  const settled = observer.mutate().catch(() => {});
  return {
    resolve: () =>
      act(async () => {
        resolve();
        await settled;
      }),
    reject: () =>
      act(async () => {
        reject(new Error("Schreiben gescheitert"));
        await settled;
      }),
  };
}

const store = () => useRealtimeStatusStore.getState();

describe("useFamilyRealtime", () => {
  describe("Sammelfenster", () => {
    it("invalidiert erst nach dem Fenster, jeden Schlüssel einmal", async () => {
      const { invalidatedKeys } = await mount();
      await connect(channels[0]);

      await send(channels[0], "e1");
      await advance(100);
      await send(channels[0], "e2");
      await advance(100);
      await send(channels[0], "e1");

      // Das Fenster läuft ab der ersten Änderung: 1 ms vor seinem Ende.
      await advance(COALESCE_WINDOW_MS - 200 - 1);
      expect(invalidatedKeys()).toEqual([]);

      await advance(1);
      expect(invalidatedKeys()).toEqual([
        calendarKeys.eventsRoot,
        calendarKeys.one("e1"),
        calendarKeys.one("e2"),
      ]);
    });
  });

  describe("Offline-Hinweis", () => {
    it("erscheint, wenn der Kanal zehn Sekunden nicht steht", async () => {
      await mount();
      await report(channels[0], "subscribing");

      await advance(DEGRADED_AFTER_MS - 1);
      expect(store().degraded).toBe(false);

      await advance(1);
      expect(store().degraded).toBe(true);
    });

    it("bleibt aus, wenn der Kanal vorher steht", async () => {
      await mount();
      await report(channels[0], "subscribing");
      await advance(DEGRADED_AFTER_MS - 1);
      await connect(channels[0]);

      await advance(DEGRADED_AFTER_MS);
      expect(store().degraded).toBe(false);
    });

    // Phoenix' Rejoin-Backoff meldet einen Fehler nach den ersten Versuchen
    // alle zehn Sekunden erneut. Stellte jede Meldung die Frist neu, erschiene
    // der Hinweis bei einem dauerhaft toten Kanal nie.
    it("verlängert die Frist nicht, wenn derselbe Status erneut kommt", async () => {
      await mount();
      await connect(channels[0]);
      await report(channels[0], "error");

      await advance(DEGRADED_AFTER_MS - 1);
      await report(channels[0], "error");
      await advance(1);

      expect(store().degraded).toBe(true);
    });
  });

  describe("Nachladen nach einer Unterbrechung", () => {
    it("lädt nach dem Wiederverbinden, nicht beim ersten Abonnieren", async () => {
      const { invalidatedKeys } = await mount();
      await connect(channels[0]);
      expect(invalidatedKeys()).toEqual([]);

      await report(channels[0], "closed");
      await report(channels[0], "subscribed");

      expect(invalidatedKeys()).toEqual(reconnectInvalidationKeys());
    });
  });

  describe("Zurückstellen während eines eigenen Schreibvorgangs", () => {
    it("eine Essen-Änderung wartet auf die laufende Essen-Mutation und invalidiert danach genau einmal", async () => {
      const { queryClient, invalidatedKeys } = await mount();
      await connect(channels[0]);
      const mutation = startMutation(queryClient, mealKeys.plansRoot);

      await deliver(channels[0], mealChange());
      await advance(COALESCE_WINDOW_MS);
      await deliver(channels[0], mealChange());
      await advance(COALESCE_WINDOW_MS);
      await deliver(channels[0], mealChange());
      await advance(5 * COALESCE_WINDOW_MS);
      expect(invalidatedKeys()).toEqual([]);

      await mutation.resolve();
      await advance(COALESCE_WINDOW_MS);
      expect(invalidatedKeys()).toEqual([mealKeys.plansRoot]);
    });

    it("eine Kalender-Änderung im selben Fenster geht sofort durch", async () => {
      const { queryClient, invalidatedKeys } = await mount();
      await connect(channels[0]);
      const mutation = startMutation(queryClient, mealKeys.plansRoot);

      await send(channels[0], "e1");
      await deliver(channels[0], mealChange());
      await advance(COALESCE_WINDOW_MS);
      expect(invalidatedKeys()).toEqual([calendarKeys.eventsRoot, calendarKeys.one("e1")]);

      await mutation.resolve();
      await advance(COALESCE_WINDOW_MS);
      expect(invalidatedKeys()).toEqual([
        calendarKeys.eventsRoot,
        calendarKeys.one("e1"),
        mealKeys.plansRoot,
      ]);
    });

    it("eine Essen-Mutation hält eine Aufgaben-Änderung nicht zurück", async () => {
      const { queryClient, invalidatedKeys } = await mount();
      await connect(channels[0]);
      startMutation(queryClient, mealKeys.plansRoot);

      await deliver(channels[0], taskChange());
      await advance(COALESCE_WINDOW_MS);
      expect(invalidatedKeys()).toEqual([taskKeys.familyRoot]);
    });

    it("nach dem Wiederverbinden wartet nur die Aufgaben-Wurzel", async () => {
      const { queryClient, invalidatedKeys } = await mount();
      await connect(channels[0]);
      const mutation = startMutation(queryClient, taskKeys.familyRoot);

      await report(channels[0], "closed");
      await report(channels[0], "subscribed");
      expect(invalidatedKeys()).toEqual([
        calendarKeys.eventsRoot,
        calendarKeys.oneRoot,
        mealKeys.plansRoot,
      ]);

      await mutation.resolve();
      await advance(COALESCE_WINDOW_MS);
      expect(invalidatedKeys()).toEqual(reconnectInvalidationKeys());
    });

    it("eine gescheiterte Mutation gibt die Schlüssel ebenso frei", async () => {
      // Der Test-Client meldet jede gescheiterte Mutation in die Konsole.
      jest.spyOn(console, "error").mockImplementation(() => {});
      const { queryClient, invalidatedKeys } = await mount();
      await connect(channels[0]);
      const mutation = startMutation(queryClient, mealKeys.plansRoot);

      await deliver(channels[0], mealChange());
      await advance(COALESCE_WINDOW_MS);
      await deliver(channels[0], mealChange());
      await advance(COALESCE_WINDOW_MS);
      await deliver(channels[0], mealChange());
      await advance(5 * COALESCE_WINDOW_MS);
      expect(invalidatedKeys()).toEqual([]);

      await mutation.reject();
      await advance(COALESCE_WINDOW_MS);
      expect(invalidatedKeys()).toEqual([mealKeys.plansRoot]);
    });

    // Kein Blick auf `jest.getTimerCount()`: Eine beendete Mutation stellt
    // TanStacks eigenen Aufräum-Timer.
    it("nach dem Unmount invalidiert nichts mehr", async () => {
      const { queryClient, invalidatedKeys, unmount } = await mount();
      await connect(channels[0]);
      const mutation = startMutation(queryClient, mealKeys.plansRoot);

      await deliver(channels[0], mealChange());
      await advance(COALESCE_WINDOW_MS);
      await unmount();
      await mutation.resolve();
      await advance(5 * COALESCE_WINDOW_MS);

      expect(invalidatedKeys()).toEqual([]);
    });
  });

  describe("Familienwechsel und Unmount", () => {
    it("ignoriert, was der alte Kanal nach dem Wechsel noch meldet", async () => {
      const { rerender, invalidatedKeys } = await mount();
      await connect(channels[0]);

      mockFamilyId = "f2";
      await rerender({});
      expect(channels[0]?.cleanup).toHaveBeenCalledTimes(1);
      expect(channels[1]?.args.familyId).toBe("f2");
      await connect(channels[1]);

      // `removeChannel` liefert `CLOSED` erst nach dem Leave-Ack aus, also
      // nach dem Cleanup des Effekts.
      await report(channels[0], "closed");
      await send(channels[0], "e1");
      await advance(DEGRADED_AFTER_MS);

      expect(store().status).toBe("subscribed");
      expect(store().degraded).toBe(false);
      expect(invalidatedKeys()).toEqual([]);
    });

    it("verwirft beim Wechsel zurückgestellte Schlüssel der alten Familie", async () => {
      const { queryClient, rerender, invalidatedKeys } = await mount();
      await connect(channels[0]);
      const mutation = startMutation(queryClient, mealKeys.plansRoot);
      await deliver(channels[0], mealChange());
      await advance(COALESCE_WINDOW_MS);
      expect(invalidatedKeys()).toEqual([]);

      mockFamilyId = "f2";
      await rerender({});
      await connect(channels[1]);
      await mutation.resolve();

      await send(channels[1], "e1");
      await advance(COALESCE_WINDOW_MS);

      expect(invalidatedKeys().length).toBeGreaterThan(0);
      expect(invalidatedKeys()).not.toContainEqual(mealKeys.plansRoot);
    });

    it("stellt die Frist für den neuen Kanal, auch bei gleichem Status wie zuletzt", async () => {
      const { rerender } = await mount();
      await report(channels[0], "subscribing");

      mockFamilyId = "f2";
      await rerender({});
      await report(channels[1], "subscribing");
      await advance(DEGRADED_AFTER_MS);

      expect(store().degraded).toBe(true);
    });

    it("räumt einen Kanal ab, dessen Aufbau erst nach dem Unmount fertig wird", async () => {
      const { unmount } = await mount();
      await report(channels[0], "subscribing");

      await unmount();
      await act(() => channels[0]?.resolve());

      expect(channels[0]?.cleanup).toHaveBeenCalledTimes(1);
      await advance(DEGRADED_AFTER_MS);
      expect(store().degraded).toBe(false);
    });
  });

  it("setzt nach dem Abmelden auf idle zurück und nimmt den Hinweis weg", async () => {
    const { rerender } = await mount();
    await connect(channels[0]);
    await report(channels[0], "error");
    await advance(DEGRADED_AFTER_MS);
    expect(store().degraded).toBe(true);

    mockFamilyId = null;
    await rerender({});

    expect(store().status).toBe("idle");
    expect(store().degraded).toBe(false);
    expect(channels).toHaveLength(1);
  });

  it("meldet einen gescheiterten Aufbau als Fehler und zeigt nach der Frist den Hinweis", async () => {
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    await mount();

    await act(() => channels[0]?.reject(new Error("offline")));
    expect(store().status).toBe("error");
    expect(consoleError).toHaveBeenCalledTimes(1);

    await advance(DEGRADED_AFTER_MS);
    expect(store().degraded).toBe(true);
  });
});
