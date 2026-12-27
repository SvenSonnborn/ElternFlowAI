import type { Session } from "@supabase/supabase-js";
import type { ReactNode } from "react";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react-native";

import { useConflictStore } from "@/app-sections/shared/conflictStore";
import { useToastStore } from "@/app-sections/shared/toastStore";
import { useSessionStore } from "@/features/auth/session";
import { useOptimisticEventsStore } from "@/features/calendar/optimisticEvents";
import { DEFAULT_TASK_FILTER } from "@/features/tasks/filter";
import { useTaskFilterStore } from "@/features/tasks/filterStore";

import { useClearOnAccountChange } from "./useClearOnAccountChange";

const sessionOf = (userId: string) => ({ user: { id: userId } }) as Session;
const setSession = (session: Session | null) => useSessionStore.setState({ session });

let queryClient: QueryClient;

async function mount() {
  return renderHook(() => useClearOnAccountChange(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
}

function showConflict() {
  useConflictStore.getState().show({
    title: "t",
    body: "b",
    rows: [],
    keepMineLabel: "mine",
    keepTheirsLabel: "theirs",
    onKeepMine: () => {},
  });
}

/** Legt in jeden der fünf Orte etwas vom laufenden Konto. */
function fill() {
  queryClient.setQueryData(["tasks"], ["Aufgabe"]);
  // `add` liest die Zeile nicht, ihr Inhalt zählt hier nicht.
  useOptimisticEventsStore.getState().add({ kind: "create", row: {} as never, serverId: "e1" });
  showConflict();
  useToastStore.getState().show({ title: "Hallo" });
  useTaskFilterStore.getState().setStatus("done");
  useTaskFilterStore.getState().setChild("c1");
}

const filter = () => {
  const { status, due, childId } = useTaskFilterStore.getState();
  return { status, due, childId };
};
const left = () => ({
  queries: queryClient.getQueryCache().getAll().length,
  entries: useOptimisticEventsStore.getState().entries.length,
  conflicts: useConflictStore.getState().queue.length,
  toasts: useToastStore.getState().toasts.length,
  filter: filter(),
});
const NOTHING = { queries: 0, entries: 0, conflicts: 0, toasts: 0, filter: DEFAULT_TASK_FILTER };
const EVERYTHING = {
  queries: 1,
  entries: 1,
  conflicts: 1,
  toasts: 1,
  filter: { ...DEFAULT_TASK_FILTER, status: "done", childId: "c1" },
};

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  setSession(sessionOf("u1"));
});

afterEach(() => {
  // `clear` beendet auch die Watchdog-Timer der Einträge.
  useOptimisticEventsStore.getState().clear();
  useConflictStore.setState({ queue: [] });
  useToastStore.getState().clear();
  useTaskFilterStore.getState().reset();
  queryClient.clear();
});

describe("useClearOnAccountChange", () => {
  it("leert alles, wenn die Sitzung endet", async () => {
    await mount();
    fill();
    setSession(null);
    expect(left()).toEqual(NOTHING);
  });

  it("leert alles beim direkten Wechsel des Kontos", async () => {
    await mount();
    fill();
    setSession(sessionOf("u2"));
    expect(left()).toEqual(NOTHING);
  });

  it("leert nichts, wenn dasselbe Konto eine neue Sitzung bekommt", async () => {
    await mount();
    fill();
    setSession(sessionOf("u1"));
    expect(left()).toEqual(EVERYTHING);
  });

  it("leert beim Anmelden, was ohne Sitzung eintraf", async () => {
    setSession(null);
    await mount();
    showConflict();
    setSession(sessionOf("u2"));
    expect(left().conflicts).toBe(0);
  });

  it("ist vor der Rückkehr des Wechsels fertig, ein späterer Toast bleibt", async () => {
    await mount();
    fill();
    setSession(null);
    useToastStore.getState().show({ title: "Passwort gespeichert" });
    expect(left()).toEqual({ ...NOTHING, toasts: 1 });
  });

  it("leert nach dem Unmount nichts mehr", async () => {
    const view = await mount();
    await view.unmount();
    fill();
    setSession(null);
    expect(left()).toEqual(EVERYTHING);
  });
});
