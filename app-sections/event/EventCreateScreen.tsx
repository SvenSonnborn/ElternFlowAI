import { addMinutes, format, parseISO, set } from "date-fns";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  DateTimePickerSheet,
  Field,
  FilterChipRow,
  MemberPicker,
  createSubmitLock,
  newRequestId,
  TypePicker,
  useDiscardGuard,
  useToast,
  type MemberOption,
  type SelectedMember,
  type TypePickerItem,
} from "@/app-sections/shared";
import { touchTarget } from "@/design-system";
import { useTheme } from "@/design-system/ThemeProvider";
import { Button, Text } from "@/design-system/ui";
import { useCurrentParent, useFamilyChildren, useFamilyParents } from "@/features/auth";
import {
  applyRangePick,
  deviceTimeZone,
  eventColorFor,
  eventRowOf,
  expandEvents,
  HOME_TIME_ZONE,
  isAwayFromHome,
  isDateRangeInvalid,
  isTimeRangeInvalid,
  mapEventError,
  parseRecurrenceCount,
  rangeFieldLabelKey,
  seriesCheckEnd,
  toAllDayRange,
  toHomeTime,
  typeLabelsForSlug,
  useCreateEvent,
  useEventTypes,
  useFamilyEvents,
  type CreateEventVars,
  type DateRange,
  type RangeField,
  type RecurrenceOption,
} from "@/features/calendar";
import { zonedDateKey } from "@/features/calendar/timezone";
import { useToday } from "@/features/shared";

import { AllDaySwitch } from "./AllDaySwitch";
import { ConflictNotice } from "./ConflictNotice";
import { findConflicts, findSeriesConflicts, seriesClashStarts } from "./eventConflicts";
import { eventFormChanged } from "./eventFormChanged";
import { formatFieldDate } from "./formatFieldDate";
import { HomeTimeNotice } from "./HomeTimeNotice";
import { RecurrenceCountField } from "./RecurrenceCountField";
import { RecurrenceRadio } from "./RecurrenceRadio";

function initialRange(paramDate: string | undefined): DateRange {
  const day = paramDate ? parseISO(paramDate) : new Date();
  const startAt = set(day, { hours: 9, minutes: 0, seconds: 0, milliseconds: 0 });
  return { startAt, endAt: addMinutes(startAt, 60) };
}

export function EventCreateScreen() {
  const { date: paramDate } = useLocalSearchParams<{ date?: string }>();
  const { t, i18n } = useTranslation();
  const { theme, nativeVars } = useTheme();
  const lang = i18n.language.startsWith("de") ? "de" : "en";
  const today = useToday();

  const parent = useCurrentParent();
  const familyId = parent.data?.family_id ?? null;
  const familyChildren = useFamilyChildren(familyId ?? undefined);
  const familyParents = useFamilyParents(familyId ?? undefined);
  const eventTypes = useEventTypes();
  const { show } = useToast();
  const createMutation = useCreateEvent();
  // Siehe `submitLock.ts`: sperrt einen zweiten Tap auf „Speichern" während
  // der Schließanimation nach `router.back()`, in der der Button noch
  // bedienbar bleibt. `useRef` statt `useState`, damit die Sperre synchron
  // beim ersten Tap greift statt erst mit dem nächsten Render.
  const submitLock = useRef(createSubmitLock()).current;

  const [title, setTitle] = useState("");
  // „Titel fehlt“ erst nach der ersten Eingabe; Speichern bleibt trotzdem gesperrt.
  const [titleTouched, setTitleTouched] = useState(false);
  // Der Ausgangsstand für „geändert?“ (`eventFormChanged`): derselbe Wert, mit
  // dem `range` startet, einmal gemerkt, damit ein Re-Render keinen neuen
  // `new Date()` als Vergleich nimmt.
  const [pristineRange] = useState(() => initialRange(paramDate));
  const [range, setRange] = useState<DateRange>(pristineRange);
  const [allDay, setAllDay] = useState(false);
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [typeId, setTypeId] = useState<string | null>(null);
  const [member, setMember] = useState<SelectedMember | null>(null);
  const [recurrence, setRecurrence] = useState<RecurrenceOption>("none");
  const [countText, setCountText] = useState("");
  const [picker, setPicker] = useState<RangeField | null>(null);
  const [typeHydrated, setTypeHydrated] = useState(false);
  const [atHome, setAtHome] = useState(false);
  const [deviceZone] = useState(deviceTimeZone);
  const timezone = atHome ? HOME_TIME_ZONE : deviceZone;
  const { startAt, endAt } = range;
  // `range` ist die getippte Uhrzeit: Felder, Auswahl, „geändert?“. `resolved`
  // sind die Zeitpunkte, die sie meint: Laden, Kollision, Speichern. Memoisiert
  // und unter „Hier“ dieselben `Date`s, weil `useFamilyEvents` an ihnen hängt.
  const resolved = useMemo(() => (atHome ? toHomeTime(range) : range), [atHome, range]);

  // Der automatisch gesetzte Typ ist der Ausgangsstand, keine Eingabe: Ein
  // frisch geöffnetes Formular soll ohne Rückfrage schließen.
  const defaultTypeId = eventTypes.data
    ? ((eventTypes.data.find((tp) => tp.slug === "family") ?? eventTypes.data[0])?.id ?? null)
    : null;

  if (eventTypes.data && !typeHydrated) {
    setTypeId(defaultTypeId);
    setTypeHydrated(true);
  }

  // Bis zum Monat des Endes laden, damit die Prüfung die ganze Spanne sieht.
  // Liegt das Ende vor dem Start (ungültige Eingabe), bleibt es beim Monat des
  // Starts, statt das Fenster umzukehren. Eines der vorhandenen `Date`-Objekte,
  // kein neues: Das Memo in `useFamilyEvents` hängt an der Referenz.
  const loadUntil = resolved.endAt > resolved.startAt ? resolved.endAt : resolved.startAt;
  const occurrences = useFamilyEvents(resolved.startAt, loadUntil).data;
  const childId = member?.kind === "child" ? member.id : null;
  const parentId = member?.kind === "parent" ? member.id : null;
  const finalRange = useMemo(
    () => (allDay ? toAllDayRange(resolved, timezone) : resolved),
    [resolved, allDay, timezone],
  );
  const conflicts = useMemo(
    () => findConflicts(occurrences, finalRange, { childId, parentId }),
    [occurrences, finalRange, childId, parentId],
  );

  const titleMissing = !title.trim();
  const titleError = titleTouched && titleMissing ? t("cal.edit.error.titleRequired") : "";
  const dateError = isDateRangeInvalid(range) ? t("cal.edit.error.invalidDateRange") : "";
  // Beide: In der Sprunglücke zu Hause rückt der Start hinter ein Ende, das
  // getippt noch danach lag.
  const timeError =
    !dateError && (isTimeRangeInvalid(range, allDay) || isTimeRangeInvalid(resolved, allDay))
      ? t("cal.edit.error.invalidTimeRange")
      : "";
  const typeError = !typeId ? t("cal.create.error.typeRequired") : "";
  const parsedCount = recurrence === "none" ? null : parseRecurrenceCount(countText);
  const countError = parsedCount === "invalid" ? t("cal.create.error.invalidCount") : "";

  // Die Folgetermine einer Serie kommen aus einem eigenen, längeren Fenster statt
  // aus `occurrences`: Solange es lädt, bleibt die Warnung zum ersten Termin
  // stehen. Ohne Wiederholung ist es dasselbe Fenster und lädt nichts dazu.
  const seriesEnd = useMemo(
    () => seriesCheckEnd(resolved.startAt, timezone),
    [resolved.startAt, timezone],
  );
  const seriesOccurrences = useFamilyEvents(
    resolved.startAt,
    recurrence !== "none" ? seriesEnd : loadUntil,
  ).data;
  const eventType = eventTypes.data?.find((row) => row.id === typeId);
  const seriesClashes = useMemo(() => {
    if (recurrence === "none" || parsedCount === "invalid" || !familyId || !eventType) return [];
    // Ohne Titel, Ort und Notizen: Sie ändern keine Kollision, und so rechnet die
    // Prüfung nicht bei jedem Buchstaben neu.
    const row = eventRowOf(
      {
        id: "",
        familyId,
        typeId: eventType.id,
        childId,
        parentId,
        title: "",
        startAt: finalRange.startAt.toISOString(),
        endAt: finalRange.endAt.toISOString(),
        allDay,
        timezone,
        location: null,
        description: null,
        recurrence,
        recurrenceCount: parsedCount,
        createdBy: null,
      },
      eventType,
      "",
    );
    const series = expandEvents([row], finalRange.startAt, seriesEnd, theme);
    return seriesClashStarts({
      series,
      followers: findSeriesConflicts(
        series,
        seriesOccurrences,
        { childId, parentId },
        zonedDateKey(finalRange.startAt, timezone),
      ),
      conflicts,
      startAt: resolved.startAt,
      ruleKept: false,
      dayKept: false,
    });
  }, [
    conflicts,
    seriesOccurrences,
    resolved.startAt,
    finalRange,
    seriesEnd,
    timezone,
    allDay,
    childId,
    parentId,
    recurrence,
    parsedCount,
    familyId,
    eventType,
    theme,
  ]);

  const canSave =
    !titleMissing && !dateError && !timeError && !typeError && !countError && !!familyId;

  const allowLeave = useDiscardGuard(
    eventFormChanged(
      {
        title,
        startAt,
        endAt,
        allDay,
        location,
        notes,
        typeId,
        memberId: member?.id ?? null,
        recurrence,
        countText,
      },
      {
        title: "",
        startAt: pristineRange.startAt,
        endAt: pristineRange.endAt,
        allDay: false,
        location: "",
        notes: "",
        typeId: defaultTypeId,
        memberId: null,
        recurrence: "none",
        countText: "",
      },
    ) || atHome,
  );

  /**
   * Schickt die Mutation und meldet einen Fehlschlag selbst.
   *
   * Bewusst `mutateAsync` mit eigenem `catch` statt eines Per-Call-`onError`:
   * Das Sheet ist unmontiert, bevor der Server antwortet, und TanStack Query
   * ruft Per-Call-Callbacks dann nicht mehr — festgehalten in
   * `features/tasks/mutateAsyncSurvivesUnmount.test.ts`. Die Retry-Aktion
   * schickt dieselben `vars` erneut, damit der Rollback dem Nutzer nicht die
   * Eingaben nimmt.
   *
   * Eine Funktionsdeklaration statt `useCallback`, damit sie sich in der
   * Retry-Aktion selbst aufrufen kann — und weil der Screen seine übrigen
   * Handler (`onSave`) genauso deklariert.
   */
  function save(vars: CreateEventVars) {
    createMutation.mutateAsync(vars).catch((err: unknown) => {
      show({
        title: t("cal.create.error.saveFailed"),
        message: t(mapEventError(err)),
        variant: "error",
        position: "bottom",
        action: {
          label: t("action.retry"),
          onPress: () => {
            save(vars);
          },
        },
      });
    });
  }

  // Kein Verlauf bei einem Kaltstart-Deep-Link direkt auf `/event/new` —
  // `router.back()` allein täte dann nichts und das Sheet bliebe hängen.
  // Dasselbe Muster wie `goBackOrToTasks` in `TaskEditScreen.tsx`, mit dem
  // Kalender-Tab statt dem Aufgaben-Tab als Ziel.
  function goBackOrToKalender() {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/kalender");
  }

  function onSave() {
    if (!canSave || !familyId || !typeId || parsedCount === "invalid") return;
    // `createMutation.isPending` kommt hier zu spät (siehe `submitLock.ts`):
    // Ein zweiter Tap während der Schließanimation hat real einen zweiten,
    // identischen Termin angelegt. `tryLock()` prüft synchron, ob bereits ein
    // Speichern läuft, und bricht in diesem Fall folgenlos ab.
    if (!submitLock.tryLock()) return;
    const vars: CreateEventVars = {
      // Einmal pro Speichern vergeben und mit den `vars` eingefroren: Die
      // Retry-Aktion im Fehler-Toast schickt dieselben `vars` und damit
      // dieselbe id — kam der erste Versuch an, entsteht kein zweiter Termin.
      id: newRequestId(),
      familyId,
      typeId,
      childId,
      parentId,
      title: title.trim(),
      startAt: finalRange.startAt.toISOString(),
      endAt: finalRange.endAt.toISOString(),
      allDay,
      timezone,
      location: location.trim() || null,
      description: notes.trim() || null,
      recurrence,
      recurrenceCount: parsedCount,
      createdBy: parent.data?.id ?? null,
    };
    // Sofort schließen: Der Termin steht dank `onMutate` schon im Kalender.
    // Die Sperre fällt davor, sonst fragte das Schließen nach dem Speichern.
    allowLeave();
    goBackOrToKalender();
    void save(vars);
  }

  const memberOptions: MemberOption[] = [
    ...(familyParents.data ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      short: p.short,
      kind: "parent" as const,
    })),
    ...(familyChildren.data ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      color: c.color,
      kind: "child" as const,
    })),
  ];

  const typeItems: TypePickerItem[] = useMemo(
    () =>
      (eventTypes.data ?? []).map((type) => {
        const labels = typeLabelsForSlug(type.slug);
        return {
          id: type.id,
          label: lang === "de" ? labels.de : labels.en,
          color: eventColorFor(type.slug, type.color, theme),
        };
      }),
    [eventTypes.data, lang, theme],
  );

  // The sheet is range-agnostic now: which end of the range is being edited is
  // calendar knowledge and stays here.
  const pickerMode = picker === null ? null : picker.endsWith("Date") ? "date" : "time";
  const pickerValue = picker === "endDate" || picker === "endTime" ? endAt : startAt;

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
          <Text variant="h2">{t("cal.create.title")}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("action.cancel")}
            onPress={goBackOrToKalender}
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

        <TypePicker
          label={t("cal.create.fieldType")}
          items={typeItems}
          selectedId={typeId}
          onSelect={setTypeId}
          error={typeError}
        />

        <MemberPicker
          label={t("cal.create.fieldMember")}
          noMemberLabel={t("cal.create.noMember")}
          options={memberOptions}
          selected={member}
          onSelect={setMember}
        />

        <Field
          label={t("cal.edit.fieldTitle")}
          value={title}
          onChangeText={(v) => {
            setTitle(v);
            setTitleTouched(true);
          }}
          error={titleError}
        />

        <View className="flex-row gap-3">
          <View className="flex-1">
            <Field
              label={t("cal.edit.fieldStartDate")}
              iconName="calendar"
              value={formatFieldDate(startAt, today, lang)}
              onPress={() => setPicker("startDate")}
            />
          </View>
          <View className="flex-1">
            <Field
              label={t("cal.edit.fieldEndDate")}
              iconName="calendar"
              value={formatFieldDate(endAt, today, lang)}
              onPress={() => setPicker("endDate")}
              error={dateError}
            />
          </View>
        </View>

        <AllDaySwitch value={allDay} onChange={setAllDay} />

        <View
          className="flex-row gap-3"
          pointerEvents={allDay ? "none" : "auto"}
          style={{ opacity: allDay ? 0.4 : 1 }}
        >
          <View className="flex-1">
            <Field
              label={t("cal.edit.fieldStart")}
              iconName="clock"
              value={allDay ? "—" : format(startAt, "HH:mm")}
              onPress={allDay ? undefined : () => setPicker("startTime")}
            />
          </View>
          <View className="flex-1">
            <Field
              label={t("cal.edit.fieldEnd")}
              iconName="clock"
              value={allDay ? "—" : format(endAt, "HH:mm")}
              onPress={allDay ? undefined : () => setPicker("endTime")}
              error={allDay ? undefined : timeError}
            />
          </View>
        </View>

        {isAwayFromHome(today) ? (
          <View>
            <Text
              variant="caption"
              tone="inkSecondary"
              style={{ textTransform: "uppercase", fontWeight: "700", letterSpacing: 1.2 }}
            >
              {t("cal.zone.label")}
            </Text>
            <FilterChipRow
              accessibilityLabel={t("cal.zone.label")}
              options={[
                { id: "here", label: t("cal.zone.here") },
                { id: "home", label: t("cal.zone.home") },
              ]}
              selectedId={atHome ? "home" : "here"}
              onSelect={(id) => setAtHome(id === "home")}
            />
            {/* Ein ganzer Tag hat keine Uhrzeit zum Umrechnen. Die Wahl bleibt:
                Sie bestimmt, wessen Tag gemeint ist. */}
            {allDay ? null : (
              <HomeTimeNotice startAt={resolved.startAt} reading={atHome ? "home" : "here"} />
            )}
          </View>
        ) : null}

        <ConflictNotice conflicts={conflicts} seriesClashes={seriesClashes} />

        <Field
          label={t("cal.edit.fieldLocation")}
          iconName="map-pin"
          value={location}
          onChangeText={setLocation}
          placeholder="—"
        />

        <Field
          label={t("cal.edit.fieldNotes")}
          value={notes}
          onChangeText={setNotes}
          type="multiline"
          placeholder="—"
        />

        <RecurrenceRadio
          label={t("cal.create.fieldRecurrence")}
          value={recurrence}
          onChange={setRecurrence}
        />

        {recurrence !== "none" ? (
          <RecurrenceCountField value={countText} onChangeText={setCountText} error={countError} />
        ) : null}

        {!familyId ? (
          <Text variant="caption" tone="danger">
            {t("cal.create.error.noFamily")}
          </Text>
        ) : null}

        <View
          style={{
            marginTop: 12,
            paddingTop: 18,
            borderTopWidth: 1,
            borderTopColor: theme.line,
          }}
        >
          <Button
            block
            label={t("cal.create.save")}
            tone="primary"
            disabled={!canSave}
            onPress={onSave}
          />
        </View>
      </ScrollView>

      <DateTimePickerSheet
        mode={pickerMode}
        value={pickerValue}
        accessibilityLabel={picker ? t(rangeFieldLabelKey(picker)) : ""}
        onPick={(selected) => {
          if (picker) setRange((prev) => applyRangePick(prev, picker, selected));
        }}
        onClose={() => setPicker(null)}
      />
    </SafeAreaView>
  );
}
