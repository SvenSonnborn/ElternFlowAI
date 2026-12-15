import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Keyboard, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  confirmDestructive,
  MAX_CONFLICT_AUTO_RETRIES,
  useConflict,
  useDiscardGuard,
  useScreenLock,
  useToast,
  useUndoableDelete,
  type ConflictRow,
} from "@/app-sections/shared";
import { touchTarget } from "@/design-system";
import { useTheme } from "@/design-system/ThemeProvider";
import { Button, Card, Text } from "@/design-system/ui";
import { useCurrentParent, useFamilyChildren } from "@/features/auth";
import {
  differingTaskFields,
  emptyTaskForm,
  hasTaskFormErrors,
  mapTaskError,
  TaskConflictError,
  taskFormChanged,
  taskToForm,
  toTaskChanges,
  useDeleteTask,
  useTask,
  useTaskTypes,
  useUpdateTask,
  validateTaskForm,
  type TaskChanges,
  type TaskConflictField,
  type TaskFormState,
  type TaskWithType,
} from "@/features/tasks";

import { TaskForm } from "./TaskForm";
import { useTaskFormOptions } from "./useTaskFormOptions";

/**
 * Welcher Copy-Key welches Feld benennt — die Beschriftungen, die `TaskForm`
 * ohnehin über den Feldern zeigt. Bewusst keine eigene Copy für den Dialog:
 * ein zweiter Name für dasselbe Feld wäre eine Divergenz, die niemand pflegt.
 */
const FIELD_LABEL_KEY: Record<TaskConflictField, string> = {
  title: "hw.form.fieldTitle",
  subject: "hw.form.fieldSubject",
  description: "hw.form.fieldNotes",
  due_date: "hw.form.fieldDue",
  due_time: "hw.form.fieldDueTime",
  child_id: "hw.form.fieldChild",
  type_id: "hw.form.fieldType",
};

/**
 * Beide Seiten des Vergleichs unter einem Dach: `TaskWithType` (die fremde
 * Fassung) ist auf diese Form zuweisbar, `TaskChanges` ebenfalls — dessen
 * Felder sind optional, die der Zeile nullable.
 */
type TaskFieldSource = Pick<TaskChanges, TaskConflictField>;

export function TaskEditScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const taskId = id ?? "";
  const { t } = useTranslation();
  const { theme, nativeVars } = useTheme();

  const { data: task, isLoading, error: loadError, refetch } = useTask(taskId);
  const types = useTaskTypes();
  const { data: parent } = useCurrentParent();
  const { data: children } = useFamilyChildren(parent?.family_id);
  const updateMutation = useUpdateTask();
  const deleteMutation = useDeleteTask();
  const undoableDelete = useUndoableDelete();
  const conflict = useConflict();
  const { show } = useToast();
  const lock = useScreenLock();
  const saving = updateMutation.isPending;
  // Gesetzt, sobald der Screen weg ist — auf zwei Wegen: `showConflict`
  // verlässt ihn bewusst, und unter Android lässt `useDiscardGuard` das
  // Wischen auch mitten im Speichern durch. Danach ist die Inline-Fehlerzeile
  // mit dem Screen weg, und ein erfolgreicher Retry darf nicht ein zweites Mal
  // navigieren — `submit` liest beides hieraus. `useRef` statt `useState`: Der
  // Wert steuert keinen Render, und er muss synchron gelten, nicht erst im
  // nächsten. Der Effekt setzt beim Mount `false` zurück, damit der
  // StrictMode-Probelauf (Mount, Cleanup, Mount) das Ref nicht auf `true`
  // stehen lässt. `showConflict` und das Wischen (`onNativeDismiss` des
  // Guards) setzen es zusätzlich von Hand, weil der Cleanup erst nach dem
  // Abbau läuft.
  const hasLeft = useRef(false);
  useEffect(() => {
    hasLeft.current = false;
    return () => {
      hasLeft.current = true;
    };
  }, []);

  const [state, setState] = useState<TaskFormState>(() => emptyTaskForm(new Date()));
  const [hydrated, setHydrated] = useState(false);
  // Invariante: `baseVersion` ist die Version, aus der `state` entstanden ist
  // — nicht die neueste, die `useTask` gerade führt. Nicht offensichtlich,
  // weil die Query weiterlebt (30s `staleTime`, Default-`refetchOnMount`),
  // das Formular aber nur einmal hydriert (`if (task && !hydrated)` unten):
  // Ein Refetch, der Millisekunden nach der Hydration landet — der übliche
  // Fall, nicht der seltene —, schiebt `task.updated_at` weiter, ohne dass
  // `state` mitzieht. Läse `onSave` die Version direkt aus der lebenden
  // Query statt aus diesem eingefrorenen Wert, träfe das CAS beim Speichern
  // anstandslos, obwohl das Formular noch die alten Eingaben trägt — der
  // Guard erkennte dann exakt die Fremdänderung nicht, gegen die er gebaut
  // ist. Der Wiederholungsversuch aus dem Dialog (`onKeepMine`) ist davon
  // ausgenommen: der übergibt bewusst `theirs.updated_at`, die frische
  // Version, die der Server gerade gemeldet hat.
  const [baseVersion, setBaseVersion] = useState<string | null>(null);
  // Dieselbe Invariante, derselbe Moment: `baseTask` ist die Zeile, aus der
  // `state` entstanden ist — nicht die, die `useTask` gerade führt. Sie
  // gehört neben `baseVersion`, weil beide denselben Stand beschreiben und
  // nicht auseinanderlaufen dürfen. `differingTaskFields` braucht sie als
  // `base`, um eigene Änderungen (mein Formular weicht von `theirs` ab, weil
  // *ich* etwas geändert habe) von echten Konflikten (`theirs` weicht von
  // *dieser* Basis ab) zu unterscheiden — siehe `conflict.ts`.
  const [baseTask, setBaseTask] = useState<TaskWithType | null>(null);
  // Ausgangsstand für „geändert?" (`taskFormChanged`): derselbe Moment und
  // dieselbe Quelle wie `baseTask`, daher eingefroren — ein Refetch nach der
  // Hydration zählt nicht als Änderung. `null` vor der Hydration.
  const [pristine, setPristine] = useState<TaskFormState | null>(null);

  if (task && !hydrated) {
    const initial = taskToForm(task);
    setState(initial);
    setPristine(initial);
    setBaseVersion(task.updated_at);
    setBaseTask(task);
    setHydrated(true);
  }

  // Written as a copy-then-assign rather than `{ ...prev, [key]: value }`:
  // a computed key with a generic type widens the spread's inferred type and
  // TypeScript stops seeing it as a TaskFormState.
  function handleChange<K extends keyof TaskFormState>(key: K, value: TaskFormState[K]) {
    setState((prev) => {
      const next: TaskFormState = { ...prev };
      next[key] = value;
      return next;
    });
  }

  const { typeItems, childOptions } = useTaskFormOptions(types.data, children);

  const errors = validateTaskForm(state);
  const canSave = hydrated && !hasTaskFormErrors(errors) && !saving;
  const allowLeave = useDiscardGuard(
    pristine !== null && taskFormChanged(state, pristine),
    saving,
    () => {
      hasLeft.current = true;
    },
  );

  // No history to fall back to on a cold-start deep link straight to
  // `/task/edit/[id]` — `router.back()` alone would strand the sheet with no
  // way out.
  function goBackOrToTasks() {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/aufgaben");
  }

  function onSave() {
    const changes = toTaskChanges(state);
    // `baseTask` statt der lebenden `task`: Live-Updates können die Zeile
    // entfernen, während das Formular offen ist. Der Server soll das melden
    // (`TaskGoneError` → `hw.notFound`), nicht ein stilles Zurückkehren.
    if (!changes || !taskId || !baseTask || saving || baseVersion == null) return;
    // Die Sperre sitzt hier und nicht in `submit`: `submit` ist auch der Weg
    // der Konflikt-Wiederholung („Meine behalten"), die nach dem Verlassen
    // läuft und die Sperre nicht noch einmal nehmen darf.
    if (!lock.tryLock()) return;
    Keyboard.dismiss();
    submit({ taskId, changes, baseVersion });
  }

  /**
   * Der eine Schreibpfad — auch der Wiederholungsversuch aus dem Dialog läuft
   * hierdurch, damit er dieselbe Behandlung bekommt und erneut kollidieren
   * kann.
   *
   * Der Meldekanal hängt daran, ob der Screen noch steht: Solange er montiert
   * ist, trägt die Inline-Zeile unter dem Formular (`updateMutation.error`)
   * jeden Nicht-Konflikt-Fehler, und ein Toast wäre ein zweiter Kanal für
   * dieselbe Sache. Ist er verlassen — nach einem Konflikt oder per
   * Android-Wischen mitten im Speichern —, ist der Toast der einzige. Ein
   * erneuter Konflikt geht in beiden Fällen in den Dialog, weil der im
   * Root-Layout lebt.
   */
  function submit(vars: Parameters<typeof updateMutation.mutateAsync>[0], autoRetries = 0) {
    // `mutateAsync` mit eigenem Fehlerzweig statt `mutate` mit
    // Per-Call-Callbacks: Der Wiederholungsversuch aus `onKeepMine` läuft nach
    // dem Unmount, und dort feuern Per-Call-Callbacks nicht mehr (festgehalten
    // in `features/tasks/mutateAsyncSurvivesUnmount.test.ts`). Mit `mutate`
    // blieb dort **jeder** Fehler stumm — eine erneute Kollision so gut wie ein
    // Netzwerkfehler, RLS oder eine inzwischen gelöschte Zeile. Die Closure
    // hier überlebt den Screenwechsel.
    updateMutation.mutateAsync(vars).then(
      () => {
        // Nach einem Konflikt (`showConflict`) oder einem Android-Wischen ist
        // der Screen schon verlassen — ein zweites `goBackOrToTasks()` poppte
        // sonst einen fremden Screen weg.
        if (!hasLeft.current) {
          allowLeave();
          goBackOrToTasks();
        }
      },
      (err: unknown) => {
        if (err instanceof TaskConflictError) {
          showConflict(err, vars, autoRetries);
          return;
        }
        if (!hasLeft.current) lock.unlock();
        // Solange der Screen steht, rendert `updateMutation.error` die
        // Inline-Zeile unter dem Formular — ein Toast wäre ein zweiter Kanal
        // für dieselbe Sache. Ist er verlassen (Konflikt oder Android-Wischen),
        // ist der Toast der einzige.
        if (hasLeft.current) {
          show({
            title: t("hw.edit.error.saveFailed"),
            message: t(mapTaskError(err)),
            variant: "error",
            position: "bottom",
          });
        }
      },
    );
  }

  /**
   * Öffnet den Vergleich — oder speichert stillschweigend durch.
   *
   * Weicht inhaltlich nichts ab, gibt es nichts zu entscheiden: Jemand hat
   * dasselbe geändert, oder ein Feld, das dieser Nutzer gar nicht angefasst
   * hat. Ein Dialog wäre dann nur im Weg (ADR-031).
   *
   * Der Wiederholungsversuch nimmt die **frische** Version der fremden Fassung
   * als Basis — kein `force`-Flag, kein Bypass.
   *
   * Umschließt nur den Rumpf **vor** `conflict.show(...)` mit `try`/`catch`
   * (Lehre aus Task 8, verengt in einer Fix-Runde): Ein Wurf beim Aufbau des
   * Vergleichs — etwa `differingTaskFields` an einer unerwarteten Zeile oder
   * `t()`/`formatTaskField` beim Bilden der `rows` — liefe sonst als
   * unbehandelte Ablehnung durch TanStacks eigenen `try`/`catch` um den
   * Per-Call-`onError`-Aufruf (`MutationObserver#notify`,
   * `Promise.reject(e)` ohne `.catch()`). `conflict.show(...)` und
   * `goBackOrToTasks()` selbst stehen bewusst **außerhalb** des `try`: Ein
   * Wurf dort in den `catch` zu ziehen würde ihn stumm schlucken und den
   * Dialog stehen lassen, während der Screen — mangels Navigation — mit dem
   * veralteten Formular montiert bliebe, genau das Loch, das die
   * `goBackOrToTasks()`-Zeile unten schließen soll. Anders als im
   * Kalender-Sheet zeigt der `catch`-Zweig hier keinen Toast (den gibt es in
   * diesem Screen nicht); er loggt und lässt den Screen stehen, womit
   * `updateMutation.error` die Inline-Zeile mit `hw.error.conflict` rendert —
   * eine Meldung über den Konflikt, obwohl fehlgeschlagen der Aufbau des
   * Vergleichs ist. Der Log trägt als einziger den echten Grund; siehe den
   * Kommentar im `catch` selbst.
   */
  function showConflict(
    err: TaskConflictError,
    vars: Parameters<typeof updateMutation.mutate>[0],
    autoRetries: number,
  ) {
    let theirs: TaskWithType;
    let fields: TaskConflictField[];
    let rows: ConflictRow[];
    try {
      theirs = err.row;
      // Fehlt `baseTask` (theoretisch: der Konflikt trifft vor der Hydration
      // ein), bleibt `fields` leer — aber der Guard darunter prüft `baseTask`
      // zusätzlich zu `fields.length === 0`, damit eine fehlende Basis nicht
      // denselben Weg nimmt wie ein echtes „niemand hat etwas geändert". Ohne
      // Basis lässt sich das gar nicht feststellen, also muss der Dialog
      // erscheinen — ohne Zeilen, aber sichtbar. Genau die Überlegung, die im
      // Kalender-Sheet den `theirs === null`-Fall (die Occurrence fehlt in der
      // fremden Fassung) weiterhin in den Dialog statt ins Durchspeichern
      // schickt.
      fields = baseTask ? differingTaskFields(theirs, vars.changes, baseTask) : [];
      // Der Zähler begrenzt **nur** diese stille Wiederholung, nicht den Tap
      // auf „Deine Fassung speichern": Ohne ihn liefe `speichern → Konflikt →
      // kein Feld weicht ab → speichern` beliebig oft, solange ein zweiter
      // Client die Zeile fortlaufend schreibt — jedes Mal ein voller
      // Roundtrip, ohne dass der Nutzer je etwas sähe. Nach dem Limit fällt
      // der Ablauf in den Dialog darunter, der dann ohne Vergleichszeilen
      // erscheint (es weicht ja nichts ab) — sichtbar statt endlos.
      if (baseTask && fields.length === 0 && autoRetries < MAX_CONFLICT_AUTO_RETRIES) {
        submit({ ...vars, baseVersion: theirs.updated_at }, autoRetries + 1);
        return;
      }
      rows = fields.map((field) => ({
        label: t(FIELD_LABEL_KEY[field]),
        theirs: `${t("conflict.theirs")}: ${formatTaskField(field, theirs)}`,
        mine: `${t("conflict.mine")}: ${formatTaskField(field, vars.changes)}`,
      }));
    } catch (renderErr) {
      // Kein Toast in diesem Screen, und dieser Zweig navigiert auch nicht —
      // der Screen bleibt montiert, `updateMutation.error` rendert also
      // weiterhin die Inline-Zeile unter dem Formular. Der Nutzer sieht damit
      // `hw.error.conflict`, also die Meldung über den *Konflikt*, während
      // fehlgeschlagen ist der *Aufbau des Vergleichs*. Das ist die bewusst in
      // Kauf genommene Ungenauigkeit: Eine eigene Meldung dafür bräuchte einen
      // neuen Copy-Key, und die Inline-Zeile ist inhaltlich näher an der Lage
      // (es liegt ein Konflikt vor) als gar nichts. Der Logeintrag ist der
      // einzige Kanal, der den *echten* Grund trägt. Nur sichere Primitive
      // (Name, ob eine Message vorlag), keine rohe Fehlermeldung: Die kann
      // Aufgabentitel enthalten (dieselbe Vorsicht wie in `mapTaskError`).
      console.error("[TaskEditScreen] showConflict: Aufbau des Vergleichs fehlgeschlagen", {
        name: renderErr instanceof Error ? renderErr.name : typeof renderErr,
        hasMessage: renderErr instanceof Error && renderErr.message.length > 0,
      });
      // Der Screen bleibt stehen, also gibt der Zweig die Sperre frei.
      if (!hasLeft.current) lock.unlock();
      return;
    }

    conflict.show({
      title: t("conflict.title"),
      body: t("conflict.body.task"),
      rows,
      keepMineLabel: t("conflict.keepMine"),
      keepTheirsLabel: t("conflict.keepTheirs"),
      onKeepMine: () => {
        submit({ ...vars, baseVersion: theirs.updated_at });
      },
    });

    // Verlässt den Screen bewusst schon hier, nicht erst wenn der Nutzer
    // eine Wahl trifft: `onSettled` hat `task.updated_at` längst auf den
    // neuen Serverstand gesetzt, das Formular hydriert aber nur einmal
    // (`if (task && !hydrated)`) und trägt weiterhin die veralteten
    // Eingaben. Bliebe der Screen offen, würde ein zweiter Tap auf
    // „Speichern" mit frischer `baseVersion` anstandslos durchgehen — das
    // CAS träfe, und `toTaskChanges`s voller Feldsatz überschriebe die
    // fremde Änderung vollständig und lautlos, genau das Überschreiben,
    // gegen das dieses Feature gebaut ist, nur einen Klick später. Der
    // Dialog lebt im Root-Layout (`ConflictDialogHost`) und überlebt den
    // Screenwechsel: „Deine Fassung speichern" schickt aus der Closure von
    // `onKeepMine` weiter, „Andere Fassung behalten" schließt nur noch den
    // Dialog (`ConflictDialogHost.onKeepTheirs` kennt diesen Screen gar
    // nicht mehr).
    //
    // Der Wiederholungsversuch aus `onKeepMine` läuft damit nach dem Unmount —
    // wie ein Speichern, das der Nutzer unter Android per Wischen verlässt.
    // `submit` benutzt deshalb `mutateAsync` mit eigenem Fehlerzweig: Ein
    // erneuter Konflikt öffnet wieder den Dialog (der lebt im Root-Layout),
    // jeder andere Fehler kommt als Toast — die Inline-Zeile ist mit dem
    // Screen weg. `hasLeft` hält beides auseinander und verhindert zugleich,
    // dass ein erfolgreicher Retry ein zweites Mal navigiert. Hier von Hand
    // gesetzt, weil der Cleanup erst nach dem Navigieren läuft.
    //
    // Nur navigieren, wenn der Screen noch steht: Ein Android-Wischen mitten
    // im Speichern hat ihn schon verlassen, und ein Konflikt danach — auch ein
    // erneuter nach `onKeepMine` — soll den Dialog öffnen, aber nicht einen
    // fremden Screen wegpoppen.
    if (!hasLeft.current) {
      hasLeft.current = true;
      allowLeave();
      goBackOrToTasks();
    }
  }

  /**
   * Ein Feldwert, wie er im Vergleich lesbar ist.
   *
   * Kind und Aufgabentyp sind Fremdschlüssel — verglichen wird auf der Id
   * (`differingTaskFields`), angezeigt der Name aus den Listen, die die
   * Formular-Picker ohnehin schon halten. `due_date` bleibt als `YYYY-MM-DD`
   * stehen: unmissverständlich, und dieser Screen zieht sonst kein date-fns
   * herein.
   */
  function formatTaskField(field: TaskConflictField, source: TaskFieldSource): string {
    switch (field) {
      case "child_id":
        return (
          childOptions.find((option) => option.id === source.child_id)?.name ?? t("hw.form.noChild")
        );
      case "type_id":
        return typeItems.find((item) => item.id === source.type_id)?.label ?? "—";
      case "due_time":
        return source.due_time?.slice(0, 5) || "—";
      case "due_date":
        return source.due_date || "—";
      case "title":
        return source.title?.trim() || "—";
      case "subject":
        return source.subject?.trim() || "—";
      case "description":
        return source.description?.trim() || "—";
    }
  }

  async function onDelete() {
    // `baseVersion` statt `task.updated_at`: dieselbe Invariante wie in
    // `onSave`. Ein Refetch, der Millisekunden nach der Hydration landet,
    // schiebt `task.updated_at` weiter, ohne dass der Nutzer etwas davon
    // sieht — das CAS träfe dann anstandslos und prüfte genau die
    // Fremdänderung nicht, gegen die es gebaut ist.
    // `baseTask` statt der lebenden `task`, wie in `onSave`: eine fremd
    // gelöschte Zeile meldet der Server, die Absicht „löschen" bleibt gültig.
    if (!taskId || !baseTask || baseVersion == null) return;
    if (!lock.tryLock()) return;
    const confirmed = await confirmDestructive({
      title: t("hw.delete.confirmTitle"),
      body: t("hw.delete.confirmBody"),
      confirm: t("hw.delete.confirmOk"),
      cancel: t("action.cancel"),
    });
    if (!confirmed) {
      lock.unlock();
      return;
    }
    // Erst planen, dann navigieren: der Toast überlebt den Screenwechsel, weil
    // der Store auf Modulebene liegt. Der Screen ist weg, bevor die Mutation
    // feuert — deshalb `mutateAsync` ohne Per-Call-Callbacks.
    undoableDelete({
      kind: "task",
      target: { taskId },
      title: t("hw.delete.undoTitle"),
      message: baseTask.title,
      run: () => deleteMutation.mutateAsync({ taskId, baseVersion }),
      errorTitle: t("hw.delete.error"),
      formatError: (err) => t(mapTaskError(err)),
      // „Trotzdem löschen" statt eines Dialogs: Das Löschen läuft seit ADR-026
      // fünf Sekunden verzögert, der Nutzer ist längst auf einem anderen
      // Screen und hat die Aufgabe nicht mehr vor sich — ein Feldvergleich
      // hätte dort nichts zu vergleichen (ADR-031). Wort für Wort dieselbe
      // Überlegung wie im Termin-Pfad (`EventDetailScreen.tsx`).
      //
      // Die frische Basis-Version kommt aus der Fassung, die der Fehler
      // mitträgt; ein `force`-Flag braucht es dafür nicht. Der Retry läuft
      // ohne eigenes Undo-Fenster — der Nutzer hat gerade ausdrücklich
      // entschieden, ein zweites „bist du sicher?" wäre eine Rückfrage auf
      // eine Antwort, die schon gegeben ist.
      errorAction: (err) => {
        if (!(err instanceof TaskConflictError)) return undefined;
        const fresh = err.row.updated_at;
        return {
          label: t("conflict.deleteAnyway"),
          onPress: () => {
            // `useDeleteTask`s `onError` restauriert nur den optimistischen
            // Cache-Stand (`restoreTaskCaches`) — die Ablehnung selbst fängt es
            // nicht ab, das `mutateAsync`-Promise lehnt trotzdem ab. Ohne dieses
            // `.catch()` verschwände ein zweiter Kollisions- oder Netzwerkfehler
            // deshalb lautlos: Es gibt weder einen `unhandledrejection`-Handler
            // noch eine ErrorBoundary im Repo. Bewusst ohne eine zweite
            // „Trotzdem löschen"-Aktion — eine Aktion, die sich selbst
            // nachreicht, baute eine Kette, die nur wächst. Die Aufgabe steht
            // ja noch; der Nutzer kann sie regulär erneut löschen, dann mit
            // vollem Undo-Fenster.
            deleteMutation
              .mutateAsync({ taskId, baseVersion: fresh })
              .catch((retryErr: unknown) => {
                show({
                  title: t("hw.delete.error"),
                  message: t(mapTaskError(retryErr)),
                  variant: "error",
                  position: "bottom",
                });
              });
          },
        };
      },
    });
    allowLeave();
    goBackOrToTasks();
  }

  return (
    <SafeAreaView
      edges={["bottom"]}
      style={[{ flex: 1, backgroundColor: theme.card }, nativeVars]}
      className="flex-1 bg-card"
    >
      <Stack.Screen options={{ contentStyle: { flex: 1, backgroundColor: theme.card } }} />

      {isLoading ? (
        <View className="flex-1 items-center justify-center px-6">
          <View className="h-24 w-full rounded-2xl" style={{ backgroundColor: theme.cardSubtle }} />
        </View>
      ) : loadError && !task && !hydrated ? (
        // A failed `useFamilyTasks` load and a genuinely-missing task both
        // resolve `task` to `undefined` here — without this branch a cold-start
        // deep link while offline would render "task not found" instead of
        // "couldn't load", with no way back in but a retry.
        <View className="flex-1 items-center justify-center px-6">
          <Card className="w-full items-start gap-2">
            <Text variant="bodyEmph">{t("hw.loadError")}</Text>
            <Text variant="caption" tone="inkSecondary">
              {t(mapTaskError(loadError))}
            </Text>
            {/* Default size (md, h-11) on purpose — `sm` is h-9 and would fall
                below the 44×44 touch target. */}
            <Button label={t("action.retry")} variant="soft" onPress={refetch} />
          </Card>
        </View>
      ) : !task && !hydrated ? (
        // `!task` alone would also fire mid-delete: the mutation's onMutate
        // optimistically removes the row from the same cache `useTask` reads,
        // well before `onSuccess` navigates away. `hydrated` (set once real
        // data has populated `state`) tells the two apart — a task that was
        // never there keeps `hydrated` false, one being deleted does not.
        <View className="flex-1 items-center justify-center px-6">
          <Text variant="listTitle" tone="danger">
            {t("hw.notFound")}
          </Text>
          <View className="mt-4">
            {/* The state this button appears in is reached by deep link more
                often than by navigation, and a cold start has no history —
                `router.back()` alone would leave the user stuck here. */}
            <Button label={t("action.back")} variant="soft" onPress={goBackOrToTasks} />
          </View>
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1, backgroundColor: theme.card }}
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingTop: 4,
            paddingBottom: 24,
            gap: 14,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="flex-row items-center justify-between pb-3 pt-4">
            <Text variant="h2">{t("hw.edit.title")}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("action.cancel")}
              onPress={goBackOrToTasks}
              disabled={saving}
              className="items-center justify-center px-2 py-1 active:opacity-70"
              // 44er-Box um den Text; -9 oben und unten lässt sie nur 26 hoch
              // zählen (Text 18 + py-1), so wächst der Kopf nicht.
              style={{ minWidth: touchTarget.min, minHeight: touchTarget.min, marginVertical: -9 }}
            >
              <Text variant="bodyEmph" tone="inkSecondary">
                {t("action.cancel")}
              </Text>
            </Pressable>
          </View>

          <TaskForm
            disabled={saving}
            state={state}
            onChange={handleChange}
            types={typeItems}
            childOptions={childOptions}
            errors={{
              title: errors.title ? t(errors.title) : undefined,
              typeId: errors.typeId ? t(errors.typeId) : undefined,
              dueDate: errors.dueDate ? t(errors.dueDate) : undefined,
            }}
          />

          {updateMutation.error ? (
            <Text variant="caption" tone="danger">
              {t(mapTaskError(updateMutation.error))}
            </Text>
          ) : null}

          <View
            style={{ marginTop: 12, paddingTop: 18, borderTopWidth: 1, borderTopColor: theme.line }}
          >
            <Button
              block
              label={saving ? t("hw.edit.saving") : t("hw.edit.save")}
              tone="primary"
              disabled={!canSave}
              onPress={onSave}
            />
            <View className="mt-3">
              <Button
                block
                variant="soft"
                tone="danger"
                testID="task-delete"
                label={t("hw.delete.confirmOk")}
                disabled={saving}
                onPress={() => void onDelete()}
              />
            </View>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
