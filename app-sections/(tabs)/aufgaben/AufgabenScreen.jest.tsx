import { screen, within } from "@testing-library/react-native";
import { subDays } from "date-fns";
import { StyleSheet } from "react-native";

import { useSessionStore } from "@/features/auth";
import { useRealtimeStatusStore } from "@/features/realtime";
import { taskKeys, type TaskWithType } from "@/features/tasks";
import { createTestQueryClient, renderScreen } from "@/testing/renderScreen";

import { AufgabenScreen } from "./AufgabenScreen";

jest.mock("expo-router", () => ({
  useFocusEffect:
    jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
      .useFocusEffectMock,
  router: { push: jest.fn() },
}));

describe("AufgabenScreen: Verbindungshinweis", () => {
  // Ohne Sitzung ruhen alle Familien-Queries, der Hinweis hängt nur am Store.
  beforeEach(() => {
    useSessionStore.setState({ session: null });
    useRealtimeStatusStore.setState({ degraded: false });
  });

  it.each([
    [true, 1],
    [false, 0],
  ])("degraded %s", async (degraded, anzahl) => {
    useRealtimeStatusStore.setState({ degraded });
    await renderScreen(<AufgabenScreen />);
    expect(screen.queryAllByText("Keine Verbindung")).toHaveLength(anzahl);
  });
});

describe("AufgabenScreen: Stat-Kacheln und Zeilen", () => {
  beforeEach(() => {
    // Fr 30.10.2026 mittags.
    jest.useFakeTimers({ now: new Date(2026, 9, 30, 12), advanceTimers: true });
    useSessionStore.setState({ session: null });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  const task = (id: string, due_date: string): TaskWithType => ({
    id,
    family_id: "fam-1",
    type_id: "type-1",
    child_id: null,
    title: id,
    description: null,
    subject: null,
    due_date,
    due_time: null,
    is_done: false,
    completed_at: null,
    completed_by: null,
    created_by: null,
    created_at: "2026-10-01T08:00:00.000Z",
    updated_at: "2026-10-01T08:00:00.000Z",
    task_types: null,
  });

  it("zählt Überfälliges und heute Fälliges unter „Fällig“", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(taskKeys.family(subDays(new Date(2026, 9, 30), 7).toISOString()), [
      task("überfällig", "2026-10-28"),
      task("heute", "2026-10-30"),
    ]);
    await renderScreen(<AufgabenScreen />, { queryClient });

    const tile = screen.getByText("Fällig").parent!;
    expect(within(tile).getByText("2")).toBeTruthy();
    // Darunter bleiben Sektionstitel und Pille „Heute fällig“.
    expect(screen.getAllByText("Heute fällig")).toHaveLength(2);
  });

  it("schreibt das Fach in der Textfarbe, die Typfarbe bleibt Fläche", async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(taskKeys.family(subDays(new Date(2026, 9, 30), 7).toISOString()), [
      { ...task("Blatt", "2026-10-30"), subject: "Mathe" },
    ]);
    await renderScreen(<AufgabenScreen />, { queryClient });

    const subject = screen.getByText("Mathe");
    expect(subject.props.className).toBe("text-ink");
    expect(StyleSheet.flatten(subject.props.style)).not.toHaveProperty("color");
  });
});
