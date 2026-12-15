import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { Alert, Keyboard, Platform, type AlertButton } from "react-native";

import type {
  TaskTypeRow,
  TaskWithType,
  TaskConflictError,
  taskKeys,
  type differingTaskFields,
} from "@/features/tasks";

import { useConflictStore, useToastStore } from "@/app-sections/shared";
import i18n from "@/features/i18n";
import { usePendingDeleteStore } from "@/features/shared";
import { refocus } from "@/testing/focusEffect";
import { createTestQueryClient, renderScreen } from "@/testing/renderScreen";
import { tapTwice } from "@/testing/tapTwice";

import { TaskEditScreen } from "./TaskEditScreen";

// Standard: der echte Dialog (die bestehenden Fälle spionieren `Alert.alert` aus);
// die Sperr-Fälle setzen eine eigene Antwort.
const mockConfirm = jest.fn<Promise<boolean>, [unknown]>();

jest.mock("@/app-sections/shared", () => {
  const actual =
    jest.requireActual<typeof import("@/app-sections/shared")>("@/app-sections/shared");
  return {
    ...actual,
    confirmDestructive: (labels: Parameters<typeof actual.confirmDestructive>[0]) =>
      mockConfirm.getMockImplementation() ? mockConfirm(labels) : actual.confirmDestructive(labels),
  };
});

jest.mock("@/features/auth", () => ({
  ...jest.requireActual<typeof import("@/features/auth")>("@/features/auth"),
  useCurrentParent: () => ({ data: { id: "p1", family_id: "f1" } }),
  useFamilyChildren: () => ({ data: [] }),
}));

const mockUpdateTask = jest.fn();
const mockDeleteTask = jest.fn();
let mockPending = false;
let mockDiffThrows = false;

jest.mock("@/features/tasks", () => ({
  ...jest.requireActual<typeof import("@/features/tasks")>("@/features/tasks"),
  differingTaskFields: (...args: unknown[]) => {
    if (mockDiffThrows) throw new Error("diff kaputt");
    return jest
      .requireActual<typeof import("@/features/tasks")>("@/features/tasks")
      .differingTaskFields(...(args as Parameters<typeof differingTaskFields>));
  },
  useUpdateTask: () => ({ mutateAsync: mockUpdateTask, isPending: mockPending, error: null }),
  useDeleteTask: () => ({ mutateAsync: mockDeleteTask }),
}));

let mockPrevent: boolean | undefined;
let mockPreventCallback:
  ((options: { data: { action: unknown }; repeat: () => void }) => void) | undefined;
const mockDisable = jest.fn();

jest.mock("expo-router", () => ({
  useFocusEffect:
    jest.requireActual<typeof import("@/testing/focusEffect")>("@/testing/focusEffect")
      .useFocusEffectMock,
  useLocalSearchParams: () => ({ id: "t1" }),
  router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn(), push: jest.fn() },
  Stack: { Screen: () => null },
  useRoute: () => ({ key: "own-key" }),
  usePreventRemove: (prevent: boolean, cb: typeof mockPreventCallback) => {
    mockPrevent = prevent;
    mockPreventCallback = cb;
    return mockDisable;
  },
}));

/** Aufgabe "Mathe Übungsblatt" in der Fassung, aus der das Formular entsteht. */
const taskA: TaskWithType = {
  id: "t1",
  family_id: "f1",
  type_id: "type-1",
  child_id: null,
  title: "Mathe Übungsblatt",
  description: null,
  subject: null,
  due_date: "2026-10-14",
  due_time: null,
  is_done: false,
  completed_at: null,
  completed_by: null,
  created_by: null,
  created_at: "2026-09-01T00:00:00.000Z",
  updated_at: "2026-10-01T08:00:00.000Z",
  task_types: null,
};

/** Die Fassung, die ein fremder Refetch nachschiebt. */
const taskB: TaskWithType = {
  ...taskA,
  title: "Mathe Übungsblatt (neu)",
  updated_at: "2026-10-01T09:00:00.000Z",
};

const taskType: TaskTypeRow = {
  id: "type-1",
  family_id: null,
  slug: "homework",
  label: { de: "Hausaufgabe", en: "Homework" },
  icon: "book",
  color: "mint",
  created_at: "2026-09-01T00:00:00.000Z",
};

type SaveVars = { taskId: string; baseVersion: string; changes: { title: string } };
type DeleteVars = { taskId: string; baseVersion: string };

/**
 * Cache wie im Betrieb nach dem ersten Laden. Der Listen-Key enthält ein Datum
 * aus `useToday()`; ihn nachzurechnen hieße, `DONE_WINDOW_DAYS` zu duplizieren,
 * und um Mitternacht entstünde ein Rennen. Deshalb kommt A über Query-Defaults
 * in die Liste, wie auch immer der Key am Ende lautet.
 */
function seededClient() {
  const queryClient = createTestQueryClient();
  queryClient.setQueryDefaults(taskKeys.familyRoot, { initialData: [taskA] });
  queryClient.setQueryData(taskKeys.types, [taskType]);
  return queryClient;
}

/** Schiebt B in die Liste und prüft, dass der Screen sie wirklich beobachtet. */
async function foreignRefetch(queryClient: ReturnType<typeof seededClient>) {
  let updated: ReturnType<typeof queryClient.setQueriesData> = [];
  await act(() => {
    updated = queryClient.setQueriesData({ queryKey: taskKeys.familyRoot }, [taskB]);
  });
  expect(updated).toHaveLength(1);
  // Gegen einen leeren Test: B muss unter dem Key liegen, den der Screen beobachtet.
  const lists = queryClient.getQueryCache().findAll({ queryKey: taskKeys.familyRoot });
  expect(lists).toHaveLength(1);
  expect(lists[0]!.getObserversCount()).toBeGreaterThan(0);
}

/** Entfernt die Zeile aus der beobachteten Liste, wie ein Live-Update nach fremdem Löschen. */
async function foreignDelete(queryClient: ReturnType<typeof seededClient>) {
  let updated: ReturnType<typeof queryClient.setQueriesData> = [];
  await act(() => {
    updated = queryClient.setQueriesData({ queryKey: taskKeys.familyRoot }, []);
  });
  expect(updated).toHaveLength(1);
  const lists = queryClient.getQueryCache().findAll({ queryKey: taskKeys.familyRoot });
  expect(lists).toHaveLength(1);
  expect(lists[0]!.getObserversCount()).toBeGreaterThan(0);
}

function savedVars(): SaveVars {
  expect(mockUpdateTask).toHaveBeenCalledTimes(1);
  return mockUpdateTask.mock.calls[0][0] as SaveVars;
}

/** Bestätigt den Löschdialog und führt die geplante Löschung sofort aus. */
async function confirmDeleteAndRun() {
  const alertSpy = jest.spyOn(Alert, "alert");
  await fireEvent.press(screen.getByRole("button", { name: i18n.t("hw.delete.confirmOk") }));
  expect(alertSpy).toHaveBeenCalledTimes(1);
  const buttons = alertSpy.mock.calls[0]![2] as AlertButton[];
  const destructive = buttons.find((button) => button.style === "destructive");
  await act(() => {
    destructive?.onPress?.();
  });
  // Der Produktionspfad des Abmeldens: führt `run` sofort aus, ohne Fake-Timer.
  await act(() => usePendingDeleteStore.getState().flush());
}

function deletedVars(): DeleteVars {
  expect(mockDeleteTask).toHaveBeenCalledTimes(1);
  return mockDeleteTask.mock.calls[0][0] as DeleteVars;
}

describe("TaskEditScreen: baseVersion bleibt die der Hydration", () => {
  beforeEach(() => {
    mockUpdateTask.mockReset();
    mockUpdateTask.mockResolvedValue(undefined);
    mockDeleteTask.mockReset();
    mockDeleteTask.mockResolvedValue(undefined);
  });

  afterEach(async () => {
    // Kein 5-Sekunden-Timer offen lassen, keinen Eintrag in den nächsten Test tragen.
    await act(() => usePendingDeleteStore.getState().flush());
  });

  it("Speichern, Kontrolle: baseVersion ist updated_at von A", async () => {
    const queryClient = seededClient();
    await renderScreen(<TaskEditScreen />, { queryClient });

    await fireEvent.press(screen.getByRole("button", { name: i18n.t("hw.edit.save") }));

    const vars = savedVars();
    expect(vars.taskId).toBe("t1");
    expect(vars.baseVersion).toBe(taskA.updated_at);
    expect(vars.changes.title).toBe(taskA.title);
  });

  it("Speichern nach Fremd-Refetch: baseVersion bleibt updated_at von A", async () => {
    const queryClient = seededClient();
    await renderScreen(<TaskEditScreen />, { queryClient });
    await foreignRefetch(queryClient);

    await fireEvent.press(screen.getByRole("button", { name: i18n.t("hw.edit.save") }));

    const vars = savedVars();
    expect(vars.taskId).toBe("t1");
    expect(vars.baseVersion).toBe(taskA.updated_at);
    expect(vars.baseVersion).not.toBe(taskB.updated_at);
    expect(vars.changes.title).toBe(taskA.title);
  });

  it("trägt die testID am Löschen-Button für den E2E-Lauf", async () => {
    await renderScreen(<TaskEditScreen />, { queryClient: seededClient() });

    expect(screen.getByTestId("task-delete")).toBeTruthy();
  });

  it("Löschen, Kontrolle: baseVersion ist updated_at von A", async () => {
    const queryClient = seededClient();
    await renderScreen(<TaskEditScreen />, { queryClient });

    await confirmDeleteAndRun();

    expect(deletedVars()).toEqual({ taskId: "t1", baseVersion: taskA.updated_at });
  });

  it("Löschen nach Fremd-Refetch: baseVersion bleibt updated_at von A", async () => {
    const queryClient = seededClient();
    await renderScreen(<TaskEditScreen />, { queryClient });
    await foreignRefetch(queryClient);

    await confirmDeleteAndRun();

    const vars = deletedVars();
    expect(vars).toEqual({ taskId: "t1", baseVersion: taskA.updated_at });
    expect(vars.baseVersion).not.toBe(taskB.updated_at);
  });

  it("Speichern, nachdem die Aufgabe fremd gelöscht wurde: geht trotzdem zum Server", async () => {
    const queryClient = seededClient();
    await renderScreen(<TaskEditScreen />, { queryClient });
    await foreignDelete(queryClient);

    await fireEvent.press(screen.getByRole("button", { name: i18n.t("hw.edit.save") }));

    const vars = savedVars();
    expect(vars.taskId).toBe("t1");
    expect(vars.baseVersion).toBe(taskA.updated_at);
  });

  it("Löschen, nachdem die Aufgabe fremd gelöscht wurde: geht trotzdem zum Server", async () => {
    const queryClient = seededClient();
    await renderScreen(<TaskEditScreen />, { queryClient });
    await foreignDelete(queryClient);

    await confirmDeleteAndRun();

    expect(deletedVars()).toEqual({ taskId: "t1", baseVersion: taskA.updated_at });
  });
});

describe("TaskEditScreen: Verwerfen-Rückfrage", () => {
  beforeEach(() => {
    mockUpdateTask.mockReset();
    mockUpdateTask.mockResolvedValue(undefined);
    mockDisable.mockReset();
    jest.mocked(router.back).mockClear();
    mockPrevent = undefined;
  });

  it("hydriertes Formular sperrt nicht", async () => {
    await renderScreen(<TaskEditScreen />, { queryClient: seededClient() });
    expect(screen.getByDisplayValue("Mathe Übungsblatt")).toBeTruthy();
    expect(mockPrevent).toBe(false);
  });

  it("Titeländerung sperrt", async () => {
    await renderScreen(<TaskEditScreen />, { queryClient: seededClient() });
    await fireEvent.changeText(screen.getByDisplayValue("Mathe Übungsblatt"), "Mathe 2");
    expect(mockPrevent).toBe(true);
  });

  it("Speichern schließt die Tastatur", async () => {
    const dismiss = jest.spyOn(Keyboard, "dismiss");
    await renderScreen(<TaskEditScreen />, { queryClient: seededClient() });
    await fireEvent.changeText(screen.getByDisplayValue("Mathe Übungsblatt"), "Mathe 2");
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("hw.edit.save") }));

    expect(dismiss).toHaveBeenCalled();
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    dismiss.mockRestore();
  });

  it("Speichern hebt die Sperre vor dem Schließen auf", async () => {
    await renderScreen(<TaskEditScreen />, { queryClient: seededClient() });
    await fireEvent.changeText(screen.getByDisplayValue("Mathe Übungsblatt"), "Mathe 2");
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("hw.edit.save") }));
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));

    expect(mockDisable).toHaveBeenCalledTimes(1);
    expect(mockDisable.mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(router.back).mock.invocationCallOrder[0]!,
    );
    expect(mockPrevent).toBe(false);
  });
});

describe("TaskEditScreen: Sperre beim Speichern", () => {
  beforeEach(() => {
    mockUpdateTask.mockReset();
    mockDisable.mockReset();
    mockPrevent = undefined;
    mockPending = false;
    useToastStore.getState().clear();
    jest.mocked(router.back).mockReset();
    jest.mocked(router.replace).mockReset();
  });

  /** Ändert den Titel, speichert und liefert die zurückgehaltene Antwort. */
  async function saveWithHeldResult() {
    let resolve!: () => void;
    let reject!: (err: unknown) => void;
    mockUpdateTask.mockReturnValue(
      new Promise<void>((res, rej) => {
        resolve = res;
        reject = rej;
      }),
    );
    await renderScreen(<TaskEditScreen />, { queryClient: seededClient() });
    await fireEvent.changeText(screen.getByDisplayValue("Mathe Übungsblatt"), "Mathe 2");
    await fireEvent.press(screen.getByRole("button", { name: i18n.t("hw.edit.save") }));
    expect(mockUpdateTask).toHaveBeenCalledTimes(1);
    return { resolve, reject };
  }

  it("während des Speicherns sind Felder, „Abbrechen“ und „Löschen“ gesperrt", async () => {
    mockPending = true;
    await renderScreen(<TaskEditScreen />, { queryClient: seededClient() });

    expect(screen.getByRole("button", { name: i18n.t("action.cancel") })).toBeDisabled();
    expect(screen.getByRole("button", { name: i18n.t("hw.delete.confirmOk") })).toBeDisabled();
    expect(screen.getByDisplayValue("Mathe Übungsblatt").props.editable).toBe(false);
    expect(mockPrevent).toBe(true);
  });

  it("Erfolg nach dem Verlassen navigiert nicht", async () => {
    const { resolve } = await saveWithHeldResult();
    await screen.unmount();
    await act(() => resolve());

    expect(router.back).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("Fehler nach dem Verlassen ohne Konflikt kommt als Toast", async () => {
    const { reject } = await saveWithHeldResult();
    await screen.unmount();
    await act(() => reject(new Error("Failed to fetch")));

    const { toasts } = useToastStore.getState();
    expect(toasts).toHaveLength(1);
    expect(toasts[0]!.title).toBe(i18n.t("hw.edit.error.saveFailed"));
    expect(toasts[0]!.message).toBe(i18n.t("hw.error.network"));
  });

  it("Konflikt nach dem Verlassen öffnet den Dialog, navigiert aber nicht", async () => {
    const { reject } = await saveWithHeldResult();
    await screen.unmount();
    await act(() => reject(new TaskConflictError(taskB)));

    expect(useConflictStore.getState().queue).toHaveLength(1);
    expect(router.back).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
    useConflictStore.setState({ queue: [] });
  });

  describe("Android-Wischen, bevor der Screen abgebaut ist", () => {
    const originalOS = Platform.OS;
    afterEach(() => {
      Platform.OS = originalOS;
    });

    /** Wischt das Sheet weg, ohne dass der Cleanup schon gelaufen ist. */
    async function swipeAway() {
      Platform.OS = "android";
      await act(() => {
        mockPreventCallback?.({
          data: { action: { type: "POP", payload: { count: 1 }, source: "own-key" } },
          repeat: jest.fn(),
        });
      });
    }

    it("Erfolg navigiert nicht ein zweites Mal", async () => {
      const { resolve } = await saveWithHeldResult();
      await swipeAway();
      await act(() => resolve());

      expect(router.back).not.toHaveBeenCalled();
      expect(router.replace).not.toHaveBeenCalled();
    });

    it("Fehler kommt als Toast", async () => {
      const { reject } = await saveWithHeldResult();
      await swipeAway();
      await act(() => reject(new Error("Failed to fetch")));

      expect(useToastStore.getState().toasts).toHaveLength(1);
    });
  });
});

describe("TaskEditScreen: synchrone Sperre gegen Doppeltipp", () => {
  beforeEach(() => {
    mockUpdateTask.mockReset();
    mockUpdateTask.mockResolvedValue(undefined);
    mockDeleteTask.mockReset();
    mockDeleteTask.mockResolvedValue(undefined);
    mockConfirm.mockReset();
    mockPending = false;
    jest.mocked(router.back).mockReset();
    jest.mocked(router.replace).mockReset();
  });

  afterEach(async () => {
    mockConfirm.mockReset();
    await act(() => usePendingDeleteStore.getState().flush());
  });

  const saveButton = () => screen.getByRole("button", { name: i18n.t("hw.edit.save") });
  const deleteButton = () => screen.getByRole("button", { name: i18n.t("hw.delete.confirmOk") });

  it("Doppeltipp auf Speichern: ein Update, ein Zurück", async () => {
    await renderScreen(<TaskEditScreen />, { queryClient: seededClient() });
    await tapTwice(saveButton());

    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    expect(mockUpdateTask).toHaveBeenCalledTimes(1);
  });

  it("nach dem Speichern wirkt Speichern erst nach refocus", async () => {
    await renderScreen(<TaskEditScreen />, { queryClient: seededClient() });
    await fireEvent.press(saveButton());
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    await fireEvent.press(saveButton());
    expect(mockUpdateTask).toHaveBeenCalledTimes(1);

    await refocus();
    await fireEvent.press(saveButton());
    expect(mockUpdateTask).toHaveBeenCalledTimes(2);
  });

  it("Fehler ohne Konflikt: erneuter Tipp speichert", async () => {
    mockUpdateTask.mockRejectedValueOnce(new Error("Failed to fetch"));
    await renderScreen(<TaskEditScreen />, { queryClient: seededClient() });
    await fireEvent.press(saveButton());
    await fireEvent.press(saveButton());

    expect(mockUpdateTask).toHaveBeenCalledTimes(2);
  });

  it("Doppeltipp auf Löschen: ein Dialog", async () => {
    mockConfirm.mockResolvedValue(false);
    await renderScreen(<TaskEditScreen />, { queryClient: seededClient() });
    await tapTwice(deleteButton());

    expect(mockConfirm).toHaveBeenCalledTimes(1);
  });

  it("Löschen abgebrochen: Speichern wirkt", async () => {
    mockConfirm.mockResolvedValue(false);
    await renderScreen(<TaskEditScreen />, { queryClient: seededClient() });
    await fireEvent.press(deleteButton());
    await fireEvent.press(saveButton());

    expect(mockConfirm).toHaveBeenCalledTimes(1);
    expect(mockUpdateTask).toHaveBeenCalledTimes(1);
  });

  it("Konflikt, „Meine behalten“: die Wiederholung schreibt", async () => {
    mockUpdateTask.mockRejectedValueOnce(new TaskConflictError(taskB));
    await renderScreen(<TaskEditScreen />, { queryClient: seededClient() });
    await fireEvent.changeText(screen.getByDisplayValue("Mathe Übungsblatt"), "Mathe 2");
    await fireEvent.press(saveButton());
    await waitFor(() => expect(useConflictStore.getState().queue).toHaveLength(1));
    expect(router.back).toHaveBeenCalledTimes(1);

    await act(() => useConflictStore.getState().queue[0]!.onKeepMine());

    expect(mockUpdateTask).toHaveBeenCalledTimes(2);
    expect((mockUpdateTask.mock.calls[1]![0] as SaveVars).baseVersion).toBe(taskB.updated_at);
    useConflictStore.setState({ queue: [] });
  });

  it("Vergleich scheitert nach Konflikt: erneuter Tipp speichert", async () => {
    const logSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    mockDiffThrows = true;
    try {
      mockUpdateTask.mockRejectedValueOnce(new TaskConflictError(taskB));
      await renderScreen(<TaskEditScreen />, { queryClient: seededClient() });
      await fireEvent.changeText(screen.getByDisplayValue("Mathe Übungsblatt"), "Mathe 2");
      await fireEvent.press(saveButton());
      await waitFor(() => expect(logSpy).toHaveBeenCalledTimes(1));
      await fireEvent.press(saveButton());

      expect(mockUpdateTask).toHaveBeenCalledTimes(2);
    } finally {
      mockDiffThrows = false;
      logSpy.mockRestore();
    }
  });
});
