import { router, Stack } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Keyboard, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type { TaskFormState } from "@/features/tasks";

import { useDiscardGuard, useScreenLock, useToast } from "@/app-sections/shared";
import { touchTarget } from "@/design-system";
import { useTheme } from "@/design-system/ThemeProvider";
import { Button, Card, Text } from "@/design-system/ui";
import { useCurrentParent, useFamilyChildren } from "@/features/auth";
import {
  emptyTaskForm,
  hasTaskFormErrors,
  mapTaskError,
  taskFormChanged,
  toCreateVars,
  useCreateTask,
  useTaskTypes,
  validateTaskForm,
} from "@/features/tasks";

import { TaskForm } from "./TaskForm";
import { useTaskFormOptions } from "./useTaskFormOptions";

export function TaskCreateScreen() {
  const { t } = useTranslation();
  const { theme, nativeVars } = useTheme();

  const types = useTaskTypes();
  const { data: parent } = useCurrentParent();
  const { data: children } = useFamilyChildren(parent?.family_id);
  const createMutation = useCreateTask();
  const { show } = useToast();
  const lock = useScreenLock();
  const saving = createMutation.isPending;
  // Gesetzt, sobald der Screen weg ist: Wer ihn während des Speicherns
  // verlässt — per Android-Wischen, das die Sperre bewusst durchlässt
  // (`useDiscardGuard`) —, soll weder ein zweites Mal navigieren noch den
  // Fehler verlieren, denn die Inline-Zeile ist dann mit dem Screen weg.
  // `useRef` statt `useState`: steuert keinen Render und muss synchron
  // gelten. Der Effekt setzt beim Mount `false` zurück, damit der
  // StrictMode-Probelauf (Mount, Cleanup, Mount) das Ref nicht auf `true`
  // stehen lässt. Das Wischen setzt es zusätzlich über `onNativeDismiss` des
  // Guards von Hand, weil der Cleanup erst nach dem Abbau läuft.
  const hasLeft = useRef(false);
  useEffect(() => {
    hasLeft.current = false;
    return () => {
      hasLeft.current = true;
    };
  }, []);

  const [state, setState] = useState<TaskFormState>(() => emptyTaskForm(new Date()));
  // Ausgangsstand für „geändert?" (`taskFormChanged`): erst mit dem
  // automatisch gesetzten Standardtyp, damit ein frisch geöffnetes Formular
  // ohne Rückfrage schließt.
  const [pristine, setPristine] = useState<TaskFormState>(state);
  const [typeHydrated, setTypeHydrated] = useState(false);
  // „Titel fehlt" erst nach der ersten Titeländerung; `canSave` sperrt
  // trotzdem von Anfang an.
  const [titleTouched, setTitleTouched] = useState(false);

  // Render-phase hydration, same as EventCreateScreen: the default type is
  // only knowable once the lookup has loaded, and an effect would render one
  // frame with nothing selected.
  if (types.data && !typeHydrated) {
    const preferred = types.data.find((type) => type.slug === "hausaufgaben") ?? types.data[0];
    setState((prev) => ({ ...prev, typeId: preferred?.id ?? null }));
    setPristine((prev) => ({ ...prev, typeId: preferred?.id ?? null }));
    setTypeHydrated(true);
  }

  // Written as a copy-then-assign rather than `{ ...prev, [key]: value }`:
  // a computed key with a generic type widens the spread's inferred type and
  // TypeScript stops seeing it as a TaskFormState.
  function handleChange<K extends keyof TaskFormState>(key: K, value: TaskFormState[K]) {
    if (key === "title") setTitleTouched(true);
    setState((prev) => {
      const next: TaskFormState = { ...prev };
      next[key] = value;
      return next;
    });
  }

  const { typeItems, childOptions } = useTaskFormOptions(types.data, children);

  const errors = validateTaskForm(state);
  const canSave = !hasTaskFormErrors(errors) && !saving;
  const allowLeave = useDiscardGuard(taskFormChanged(state, pristine), saving, () => {
    hasLeft.current = true;
  });

  // No history to fall back to on a cold-start deep link straight to
  // `/task/new` — `router.back()` alone would strand the sheet with no way
  // out.
  function goBackOrToTasks() {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/aufgaben");
  }

  function onSave() {
    const vars = toCreateVars(state);
    if (!vars || saving) return;
    if (!lock.tryLock()) return;
    Keyboard.dismiss();
    // `mutateAsync` mit eigenem Fehlerzweig statt `mutate` mit Per-Call-
    // Callbacks: Nach dem Unmount feuern die nicht mehr (festgehalten in
    // `features/tasks/mutateAsyncSurvivesUnmount.test.ts`), der Fehler bliebe
    // stumm. Die Closure hier überlebt das Verlassen des Screens, sei es per
    // Android-Wischen oder sonst.
    createMutation.mutateAsync(vars).then(
      () => {
        // Nach dem Verlassen wäre ein zweites `goBackOrToTasks()` ein Pop
        // eines fremden Screens.
        if (!hasLeft.current) {
          allowLeave();
          goBackOrToTasks();
        }
      },
      (err: unknown) => {
        if (!hasLeft.current) lock.unlock();
        // Steht der Screen noch, trägt die Inline-Zeile (`createMutation.error`)
        // den Fehler; ein Toast wäre ein zweiter Kanal. Ist er verlassen, ist
        // der Toast der einzige.
        if (hasLeft.current) {
          show({
            title: t("hw.create.error.saveFailed"),
            message: t(mapTaskError(err)),
            variant: "error",
            position: "bottom",
          });
        }
      },
    );
  }

  return (
    <SafeAreaView
      edges={["bottom"]}
      style={[{ flex: 1, backgroundColor: theme.card }, nativeVars]}
      className="flex-1 bg-card"
    >
      <Stack.Screen options={{ contentStyle: { flex: 1, backgroundColor: theme.card } }} />

      {types.isLoading ? (
        // Renders in place of the form rather than alongside it: with
        // `typeItems` still empty, `typeId` reads as null the same as
        // "loaded, nothing picked" — showing the form here would let
        // `TaskForm` flag "please pick a type" before the picker has any
        // options to pick from.
        <View className="flex-1 items-center justify-center px-6">
          <View className="h-24 w-full rounded-2xl" style={{ backgroundColor: theme.cardSubtle }} />
        </View>
      ) : types.isLoadingError ? (
        // Without this branch a failed type lookup leaves `typeItems` empty
        // and `typeId` null forever — `canSave` stays false with no
        // explanation and no way for the user to recover but a hard reload.
        <View className="flex-1 items-center justify-center px-6">
          <Card className="w-full items-start gap-2">
            <Text variant="bodyEmph">{t("hw.loadError")}</Text>
            <Text variant="caption" tone="inkSecondary">
              {t(mapTaskError(types.error))}
            </Text>
            {/* Default size (md, h-11) on purpose — `sm` is h-9 and would fall
                below the 44×44 touch target. */}
            <Button label={t("action.retry")} variant="soft" onPress={() => void types.refetch()} />
          </Card>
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
            <Text variant="h2">{t("hw.create.title")}</Text>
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
              title: titleTouched && errors.title ? t(errors.title) : undefined,
              typeId: errors.typeId ? t(errors.typeId) : undefined,
              dueDate: errors.dueDate ? t(errors.dueDate) : undefined,
            }}
          />

          {createMutation.error ? (
            <Text variant="caption" tone="danger">
              {t(mapTaskError(createMutation.error))}
            </Text>
          ) : null}

          <View
            style={{ marginTop: 12, paddingTop: 18, borderTopWidth: 1, borderTopColor: theme.line }}
          >
            <Button
              block
              label={saving ? t("hw.create.saving") : t("hw.create.save")}
              tone="primary"
              disabled={!canSave}
              onPress={onSave}
            />
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
