import { format, parseISO } from "date-fns";
import { de as deLocale, enUS as enLocale } from "date-fns/locale";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import {
  ChildAvatar,
  confirmDestructive,
  DecorativeSwitch,
  Icon,
  newRequestId,
  SelectionPressable,
  showAlert,
  useScreenLock,
  useToast,
  useUndoableDelete,
} from "@/app-sections/shared";
import { touchTarget } from "@/design-system";
import { useTheme } from "@/design-system/ThemeProvider";
import { Button, Text } from "@/design-system/ui";
import { useCurrentParent, useFamilyChildren, useFamilyParents } from "@/features/auth";
import {
  differsFromHome,
  EventConflictError,
  isMultiDay,
  mapEventError,
  occurrenceVersion,
  REMINDER_OFFSET_1H,
  REMINDER_OFFSET_24H,
  undoDeleteMessage,
  useDeleteEvent,
  useEvent,
  useEventReminders,
  useToggleReminder,
  type EditScope,
} from "@/features/calendar";

import { homeTimeText } from "./homeTimeText";
import { pickScope } from "./scopeDialog";

function ReminderRow({
  label,
  value,
  disabled,
  onValueChange,
}: {
  label: string;
  value: boolean;
  disabled: boolean;
  onValueChange: (b: boolean) => void;
}) {
  const { theme } = useTheme();
  return (
    // Die Zeile ist der Schalter (eine Bedienstelle, Name aus dem Text); der
    // RN-Schalter darin ist nur Anzeige.
    <SelectionPressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      aria-checked={value}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      className="flex-row items-center justify-between border-b border-line py-3.5 active:opacity-70"
    >
      <View className="flex-row items-center gap-2.5">
        <View
          className="h-8 w-8 items-center justify-center rounded-xl"
          style={{ backgroundColor: theme.primarySoft }}
        >
          <Icon name="bell" size={14} color={theme.primaryStrong} />
        </View>
        <Text variant="listTitle">{label}</Text>
      </View>
      {/* Gesperrt (lädt, Fehler, speichert) gedimmt wie ein gesperrter `Button`;
          `DecorativeSwitch` nimmt kein `disabled`, das den Schalter dimmte. */}
      <DecorativeSwitch
        value={value}
        trackColor={{ false: theme.line, true: theme.primary }}
        thumbColor={theme.card}
        style={disabled ? { opacity: 0.5 } : undefined}
      />
    </SelectionPressable>
  );
}

export function EventDetailScreen() {
  const { id, occ } = useLocalSearchParams<{ id?: string; occ?: string }>();
  const { t, i18n } = useTranslation();
  const { theme, nativeVars } = useTheme();
  const insets = useSafeAreaInsets();
  const lang = i18n.language.startsWith("de") ? "de" : "en";
  const dateLocale = lang === "de" ? deLocale : enLocale;
  // Das Muster hängt an der Sprache: der Punkt nach dem Tag ist deutsche Konvention.
  const multiDayPattern = lang === "de" ? "E, d. MMM" : "E, MMM d";
  const singleDayPattern = lang === "de" ? "EEEE, d. MMMM" : "EEEE, MMMM d";

  const { data, isLoading, error } = useEvent(id ?? "", occ);
  const parent = useCurrentParent();
  const familyChildren = useFamilyChildren(parent.data?.family_id);
  const familyParents = useFamilyParents(parent.data?.family_id);

  const deleteMutation = useDeleteEvent();
  const undoableDelete = useUndoableDelete();
  const { show } = useToast();
  const lock = useScreenLock();
  const reminders = useEventReminders(id ?? "");
  const toggleReminder = useToggleReminder();
  const familyId = parent.data?.family_id ?? null;
  const reminderOffsets = reminders.data ?? [];
  // Until the row list has loaded there is nothing truthful to render, so the
  // switches stay off and locked rather than guessing a default. A failed read
  // is locked too: `isPending` is already false by then and the empty fallback
  // would otherwise claim every reminder is off.
  const remindersLocked =
    !familyId || !id || reminders.isPending || reminders.isError || toggleReminder.isPending;

  const onReminderToggle = (offsetMinutes: number) => (enabled: boolean) => {
    if (!familyId || !id) return;
    toggleReminder.mutate(
      { eventId: id, familyId, offsetMinutes, enabled },
      {
        onError: (err) => {
          showAlert({
            title: t("cal.detail.reminderError"),
            // Nicht `err.message`: PostgREST antwortet englisch, wie beim
            // Lösch-Pfad klassifiziert `mapEventError` die Ursache.
            body: t(mapEventError(err)),
          });
        },
      },
    );
  };

  const onEditPress = () => {
    if (!data) return;
    // Frei wird erst beim Fokus, wenn man aus dem Formular zurückkommt.
    if (!lock.tryLock()) return;
    router.push({
      pathname: "/event/edit/[id]",
      params: { id: data.eventId, occ: data.occurrenceKey },
    });
  };

  const onDeletePress = async () => {
    if (!data) return;
    // Vor dem Dialog sperren: Ein zweiter Tipp öffnete sonst einen zweiten Dialog.
    if (!lock.tryLock()) return;
    const ok = await confirmDestructive({
      title: t("cal.delete.confirmTitle"),
      body: t("cal.delete.confirmBody"),
      confirm: t("cal.delete.confirmOk"),
      cancel: t("action.cancel"),
    });
    if (!ok) {
      lock.unlock();
      return;
    }
    const isRecurring = data.isRecurring;
    let scope: EditScope = "all";
    if (isRecurring) {
      const labels = {
        title: t("cal.scope.title"),
        this: t("cal.scope.this"),
        forward: t("cal.scope.forward"),
        all: t("cal.scope.all"),
        cancel: t("action.cancel"),
      };
      const chosen = await pickScope(labels);
      if (!chosen) {
        lock.unlock();
        return;
      }
      scope = chosen;
    }
    const message = undoDeleteMessage({
      title: data.title,
      scope,
      occurrenceDate: data.occurrenceDate,
      isRecurring,
      t,
      // Das Muster hängt an der Sprache, nicht nur am Monatsnamen: der
      // Punkt nach dem Tag ist deutsche Konvention, Englisch will den
      // Monat davor. `docs/COPY.md` schreibt beide Formen fest
      // (DE „Mi, 14. Mai", EN „Wed, May 14"); dieselbe Verzweigung wie
      // in `TaskForm`s `dueDatePattern`.
      formatDate: (occurrenceDate) =>
        format(parseISO(occurrenceDate), lang === "de" ? "E, d. MMM" : "E, MMM d", {
          locale: dateLocale,
        }),
    });

    // Eine Kennung pro Löschabsicht, vergeben, sobald Bestätigung und Scope
    // feststehen. Sie reist im `run`-Closure mit dem Pending-Eintrag: Den
    // Commit nach dem Undo-Fenster — ob vom Timer, von `flush()` beim Abmelden
    // oder beim Wechsel in den Hintergrund — führt der Store genau einmal aus,
    // mit genau dieser Kennung. Ein „Rückgängig" verwirft den Eintrag samt
    // Kennung, verbraucht wird sie dann nie. Die Einträge leben nur im
    // Speicher, persistiert werden muss sie also nicht.
    const requestId = newRequestId();
    undoableDelete({
      kind: "event",
      target: {
        eventId: data.eventId,
        occurrenceKey: data.occurrenceKey,
        scope,
      },
      title: t("cal.delete.undoTitle"),
      message,
      run: () =>
        deleteMutation.mutateAsync({
          scope,
          eventId: data.eventId,
          occurrenceKey: data.occurrenceKey,
          isRecurring,
          baseVersion: data.version,
          requestId,
        }),
      errorTitle: t("cal.delete.error"),
      // Nicht `err.message`: der Fehler-Toast läuft nie ab, eine rohe
      // PostgREST-Meldung stünde also unbegrenzt englisch in einer
      // deutschen Oberfläche. `mapEventError` klassifiziert wie
      // `mapTaskError` bei den Aufgaben.
      formatError: (err) => t(mapEventError(err)),
      // „Trotzdem löschen" statt eines Dialogs: Seit ADR-026 läuft das
      // Löschen fünf Sekunden verzögert, der Nutzer ist längst auf
      // einem anderen Screen und hat den Termin nicht mehr vor sich —
      // ein Feldvergleich hätte dort nichts zu vergleichen (ADR-031).
      // Die frische Basis-Version kommt aus der Fassung, die der
      // Fehler mitträgt; ein Bypass ist damit nicht nötig. Der Retry
      // läuft ohne eigenes Undo-Fenster: Der Nutzer hat gerade
      // ausdrücklich entschieden, ein zweites „bist du sicher?" wäre
      // eine Rückfrage auf eine Antwort, die schon gegeben ist.
      errorAction: (err) => {
        if (!(err instanceof EventConflictError)) return undefined;
        const fresh = occurrenceVersion(err.row, data.occurrenceKey);
        // „Trotzdem löschen" ist eine neue Absicht gegen einen neuen Stand —
        // eine eigene Kennung, vergeben zusammen mit der frischen
        // Basis-Version, aus der sie entsteht.
        const anywayRequestId = newRequestId();
        return {
          label: t("conflict.deleteAnyway"),
          onPress: () => {
            // `useDeleteEvent` kennt nur `onSuccess`, kein `onError` —
            // ohne dieses `.catch()` verschwindet ein zweiter
            // Kollisions- oder Netzwerkfehler lautlos: kein
            // `unhandledrejection`-Handler und keine ErrorBoundary im
            // Repo fangen ihn auf, siehe `showConflict` in
            // `EventEditScreen.tsx`. Bewusst ohne eine zweite
            // „Trotzdem löschen"-Aktion: Eine Aktion, die sich selbst
            // nachreicht, baute eine Kette, die nur wächst. Der Termin
            // steht ja noch — der Nutzer kann ihn regulär erneut
            // löschen, dann mit vollem Undo-Fenster. Ein Toast, der
            // den Fehlschlag benennt, ist hier die ehrliche Auskunft.
            deleteMutation
              .mutateAsync({
                scope,
                eventId: data.eventId,
                occurrenceKey: data.occurrenceKey,
                isRecurring,
                baseVersion: fresh,
                requestId: anywayRequestId,
              })
              .catch((retryErr: unknown) => {
                show({
                  title: t("cal.delete.error"),
                  message: t(mapEventError(retryErr)),
                  variant: "error",
                  position: "bottom",
                });
              });
          },
        };
      },
    });
    router.back();
  };

  return (
    <SafeAreaView
      edges={["bottom"]}
      style={[{ flex: 1, backgroundColor: theme.card }, nativeVars]}
      className="flex-1 bg-card"
    >
      <Stack.Screen
        options={{
          contentStyle: { flex: 1, backgroundColor: theme.card },
        }}
      />

      {isLoading ? (
        <View className="flex-1 items-center justify-center px-6">
          <View className="h-24 w-full rounded-2xl" style={{ backgroundColor: theme.cardSubtle }} />
        </View>
      ) : !data ? (
        <View className="flex-1 items-center justify-center px-6">
          <Text variant="listTitle" tone="danger" className="mb-2">
            {t("cal.detail.title")}
          </Text>
          <Text variant="caption" tone="inkSecondary">
            {/* Nie die rohe Meldung: PostgREST antwortet englisch („invalid
                input syntax for type uuid") und stünde so in einer deutschen
                Oberfläche. `mapEventError` klassifiziert die Ursache, der
                Screen wählt den Titel darüber — wie in den Toasts seit ADR-026.
                Ohne Fehler ist die Zeile schlicht nicht da: das ist der
                „nicht gefunden"-Zweig. */}
            {t(error ? mapEventError(error) : "cal.error.eventGone")}
          </Text>
          <View className="mt-4">
            <Button label={t("cal.detail.close")} variant="soft" onPress={() => router.back()} />
          </View>
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1, backgroundColor: theme.card }}
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingTop: 4,
            paddingBottom: 48 + insets.bottom,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="flex-row items-center justify-between pb-3 pt-4">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("cal.detail.close")}
              onPress={() => router.back()}
              className="items-center justify-center px-2 py-1 active:opacity-70"
              // 44er-Box um den Text; -9 oben und unten lässt sie nur 26 hoch
              // zählen (Text 18 + py-1), so wächst der Kopf nicht.
              style={{ minWidth: touchTarget.min, minHeight: touchTarget.min, marginVertical: -9 }}
            >
              <Text variant="bodyEmph" tone="inkSecondary">
                {t("cal.detail.close")}
              </Text>
            </Pressable>
            <Text variant="caption" tone="inkTertiary">
              {t("cal.detail.title")}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("cal.detail.edit")}
              onPress={onEditPress}
              className="items-center justify-center px-2 py-1 active:opacity-70"
              style={{ minWidth: touchTarget.min, minHeight: touchTarget.min, marginVertical: -9 }}
            >
              <Text variant="bodyEmph" tone="primaryStrong">
                {t("cal.detail.edit")}
              </Text>
            </Pressable>
          </View>

          <View
            className="flex-row items-center gap-1.5 self-start rounded-pill px-2.5 py-1"
            style={{ backgroundColor: `${data.type.color}26` }}
          >
            <Icon name={data.type.iconName} size={11} color={data.type.color} />
            <Text variant="pill">{lang === "de" ? data.type.labelDe : data.type.labelEn}</Text>
          </View>
          <Text variant="h2" className="mt-2" numberOfLines={3}>
            {data.title}
          </Text>

          <View className="mt-3 gap-2">
            <View>
              <View className="flex-row items-center gap-2">
                <Icon name="clock" size={14} color={theme.inkSecondary} />
                <Text variant="caption" tone="inkSecondary">
                  {isMultiDay(data)
                    ? `${format(data.startAt, multiDayPattern, { locale: dateLocale })} – ${format(data.endAt, multiDayPattern, { locale: dateLocale })}`
                    : format(data.startAt, singleDayPattern, { locale: dateLocale })}
                  {" · "}
                  {data.allDay
                    ? "—"
                    : `${format(data.startAt, "HH:mm")} – ${format(data.endAt, "HH:mm")}`}
                </Text>
              </View>
              {!data.allDay && (differsFromHome(data.startAt) || differsFromHome(data.endAt)) ? (
                // 22 = Uhr-Icon (14) plus `gap-2`: bündig mit der Zeit darüber.
                <Text variant="caption" tone="primaryStrong" className="pl-[22px]">
                  {t("cal.zone.detail", {
                    from: homeTimeText(data.startAt, lang),
                    to: homeTimeText(data.endAt, lang),
                  })}
                </Text>
              ) : null}
            </View>
            {data.location ? (
              <View className="flex-row items-center gap-2">
                <Icon name="map-pin" size={14} color={theme.inkSecondary} />
                <Text variant="caption" tone="inkSecondary" numberOfLines={2}>
                  {data.location}
                </Text>
              </View>
            ) : null}
            {(() => {
              const person = data.childId
                ? (familyChildren.data ?? []).find((c) => c.id === data.childId)
                : data.parentId
                  ? (familyParents.data ?? []).find((p) => p.id === data.parentId)
                  : null;
              if (!person) return null;
              return (
                <View className="mt-1 flex-row items-center gap-2">
                  <ChildAvatar name={person.name} color={person.color} size="sm" decorative />
                  <Text variant="caption" tone="inkSecondary">
                    {person.name}
                  </Text>
                </View>
              );
            })()}
          </View>

          <View className="mt-5">
            <Text variant="eyebrow" tone="inkSecondary" className="mb-1">
              {t("cal.detail.notes")}
            </Text>
            <Text variant="body" tone={data.description ? "ink" : "inkTertiary"}>
              {data.description ?? "—"}
            </Text>
          </View>

          <View className="mt-6">
            <ReminderRow
              label={t("cal.detail.reminder24h")}
              value={reminderOffsets.includes(REMINDER_OFFSET_24H)}
              disabled={remindersLocked}
              onValueChange={onReminderToggle(REMINDER_OFFSET_24H)}
            />
            <ReminderRow
              label={t("cal.detail.reminder1h")}
              value={reminderOffsets.includes(REMINDER_OFFSET_1H)}
              disabled={remindersLocked}
              onValueChange={onReminderToggle(REMINDER_OFFSET_1H)}
            />
            {reminders.isError ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("action.retry")}
                onPress={() => void reminders.refetch()}
                className="flex-row items-center justify-between py-3 active:opacity-70"
                style={{ minHeight: touchTarget.min }}
              >
                <Text variant="caption" tone="danger" className="flex-1">
                  {t("cal.detail.reminderError")}
                </Text>
                <Text variant="bodyEmph" tone="primaryStrong">
                  {t("action.retry")}
                </Text>
              </Pressable>
            ) : null}
          </View>

          <View className="mt-6">
            <Button
              label={t("cal.detail.delete")}
              variant="soft"
              tone="danger"
              block
              onPress={() => void onDeletePress()}
            />
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
