import { format, parseISO } from "date-fns";
import { de as deLocale, enUS as enLocale } from "date-fns/locale";
import { useRouter } from "expo-router";
import { type TFunction } from "i18next";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { Calendar } from "react-native-calendars";

import {
  ChildAvatar,
  Icon,
  SectionHeader,
  showAlert,
  SyncNotice,
  TopBar,
} from "@/app-sections/shared";
import { palette } from "@/design-system";
import { useTheme } from "@/design-system/ThemeProvider";
import { Button, Card, Screen, Text } from "@/design-system/ui";
import {
  useCurrentParent,
  useFamilyChildren,
  useFamilyParents,
  useSessionStore,
} from "@/features/auth";
import {
  buildCalendarTheme,
  isOptimisticEventId,
  segmentsForDay,
  segmentTimeLabel,
  setCalendarLocale,
  useFamilyEvents,
  useMarkedDates,
} from "@/features/calendar";

import { CalendarDay } from "./CalendarDay";

const LEGEND: { slug: "arzt" | "schule" | "sport" | "ha" | "family" | "meal"; color: string }[] = [
  { slug: "arzt", color: palette.event.arzt },
  { slug: "schule", color: palette.event.schule },
  { slug: "sport", color: palette.event.sport },
  { slug: "ha", color: palette.event.ha },
  { slug: "family", color: palette.event.family },
  { slug: "meal", color: palette.event.meal },
];

function formatDurationLabel(durationMin: number, t: TFunction): string {
  if (durationMin >= 60) {
    const h = Math.round(durationMin / 60);
    return `${h} ${t("cal.duration.hourShort")}`;
  }
  return `${durationMin} ${t("cal.duration.minuteShort")}`;
}

export function KalenderScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { theme, themeName } = useTheme();
  const lang = i18n.language.startsWith("de") ? "de" : "en";
  const dateLocale = lang === "de" ? deLocale : enLocale;

  const [selectedDate, setSelectedDate] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [visibleMonth, setVisibleMonth] = useState(() => new Date());

  // Synchron im Render, nicht im Effekt: `LocaleConfig` ist global, und der
  // `key` des `Calendar` ändert sich beim ersten Öffnen nicht — ein später
  // gesetztes `en` erreichte den schon gezeichneten Kalender nie.
  setCalendarLocale(lang);

  const { segments } = useFamilyEvents(visibleMonth);
  const markedDates = useMarkedDates(segments, selectedDate, theme.primarySoft);
  const parent = useCurrentParent();
  const familyChildren = useFamilyChildren(parent.data?.family_id);
  const familyParents = useFamilyParents(parent.data?.family_id);
  const session = useSessionStore((s) => s.session);

  const openAdd = (date?: string) => {
    if (!session) {
      showAlert({ title: t("cal.add.requiresAuth") });
      return;
    }
    router.push({ pathname: "/event/new", params: date ? { date } : {} });
  };

  const dayEvents = useMemo(() => segmentsForDay(segments, selectedDate), [segments, selectedDate]);

  const monthName = format(visibleMonth, "LLLL", { locale: dateLocale });
  const year = format(visibleMonth, "yyyy");
  const monthLabel = t("cal.title.month", { monthName, year });
  const selectedDayLabel = format(
    parseISO(selectedDate),
    lang === "de" ? "EEEE, d. MMMM" : "EEEE, MMMM d",
    { locale: dateLocale },
  );

  const calendarTheme = useMemo(() => buildCalendarTheme(theme), [theme]);

  return (
    <Screen scroll>
      <TopBar
        title={monthLabel}
        sub={t("cal.sub")}
        onAdd={() => openAdd()}
        addLabel={t("cal.add.new")}
      />
      <SyncNotice />

      <Card className="p-2">
        <Calendar
          key={`${themeName}-${lang}`}
          current={format(visibleMonth, "yyyy-MM-dd")}
          markingType="multi-dot"
          markedDates={markedDates}
          dayComponent={CalendarDay}
          onDayPress={(d) => setSelectedDate(d.dateString)}
          onMonthChange={(m) => setVisibleMonth(parseISO(m.dateString))}
          theme={calendarTheme}
          firstDay={1}
          enableSwipeMonths
          hideExtraDays={false}
        />
        <View className="mt-2 flex-row flex-wrap items-center justify-around gap-y-2 border-t border-line pt-3">
          {LEGEND.map((item) => (
            <View key={item.slug} className="flex-row items-center gap-1.5">
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: item.color }} />
              <Text variant="caption" tone="inkSecondary">
                {t(`cal.legend.${item.slug}`)}
              </Text>
            </View>
          ))}
        </View>
      </Card>

      <SectionHeader
        title={selectedDayLabel}
        onPressAdd={() => openAdd(selectedDate)}
        addLabel={t("cal.add.new")}
      />
      {dayEvents.length === 0 ? (
        <View className="items-center rounded-2xl border border-line bg-card px-4 py-6">
          <Text variant="caption" tone="inkSecondary">
            {t("cal.empty")}
          </Text>
        </View>
      ) : (
        <View className="gap-2">
          {dayEvents.map((seg) => {
            const occ = seg.occurrence;
            const person = occ.childId
              ? (familyChildren.data ?? []).find((c) => c.id === occ.childId)
              : occ.parentId
                ? (familyParents.data ?? []).find((p) => p.id === occ.parentId)
                : null;
            const isSpan = seg.total > 1;
            const durationMin = Math.max(
              0,
              Math.round((occ.endAt.getTime() - occ.startAt.getTime()) / 60_000),
            );
            const timeLabel = segmentTimeLabel(seg, t);
            // Empty string rather than null: the label doubles as an
            // interpolation value for the row's accessibility label below, where
            // a null would be read out verbatim.
            const subLabel = isSpan
              ? t("cal.span.dayOf", { index: seg.index + 1, total: seg.total })
              : occ.allDay
                ? // A 00:00–23:59 all-day range would report "24 Std." — a number
                  // nobody entered. Better to show nothing.
                  ""
                : formatDurationLabel(durationMin, t);
            const typeLabel = lang === "de" ? occ.type.labelDe : occ.type.labelEn;
            // Ein optimistischer Termin trägt eine synthetische Id, die es
            // serverseitig nicht gibt: `fetchEventById` schickte sie gegen eine
            // `uuid`-Spalte und der Detail-Screen zeigte einen rohen
            // PostgREST-Fehler. Lieber tut der Tap für die ein, zwei Sekunden
            // bis zum Refetch nichts.
            const isOptimistic = isOptimisticEventId(occ.eventId);
            return (
              <Pressable
                key={`${occ.eventId}-${occ.occurrenceKey}-${seg.date}`}
                onPress={() => {
                  if (isOptimistic) return;
                  router.push({
                    pathname: "/event/[id]",
                    params: { id: occ.eventId, occ: occ.occurrenceKey },
                  });
                }}
                disabled={isOptimistic}
                accessibilityRole="button"
                // Kein visuelles Ausgrauen (Decision 6 der Optimistic-UI-Spec:
                // die Occurrence soll echt aussehen) — die `disabled`-Prop
                // oben lässt assistive Technik die Zeile für die kurze Zeit
                // bis zum Refetch als deaktiviert ankündigen, statt einen
                // bedienbaren Knopf zu versprechen, der nichts tut.
                accessibilityLabel={
                  isSpan
                    ? t("cal.a11y.eventSpan", {
                        title: occ.title,
                        day: subLabel,
                        time: timeLabel,
                      })
                    : t("cal.a11y.event", { title: occ.title, time: timeLabel })
                }
                className="flex-row items-center gap-3 overflow-hidden rounded-2xl border border-line bg-card p-3 pl-4 active:opacity-70"
              >
                <View
                  className="absolute left-1.5 w-1"
                  style={{
                    backgroundColor: occ.type.color,
                    // Flush to the card edge where the span continues — same
                    // language as the bars in the month grid.
                    top: seg.isStart ? 8 : 0,
                    bottom: seg.isEnd ? 8 : 0,
                    borderTopLeftRadius: seg.isStart ? 2 : 0,
                    borderTopRightRadius: seg.isStart ? 2 : 0,
                    borderBottomLeftRadius: seg.isEnd ? 2 : 0,
                    borderBottomRightRadius: seg.isEnd ? 2 : 0,
                  }}
                />
                <View className="w-[72px]">
                  <Text
                    // A bare time is the scannable datum and stays prominent;
                    // "ab 09:00" / "durchgehend" are descriptive phrases that
                    // would truncate at body size — DE "durchgehend" and EN
                    // "until 14:00" are both 11 characters.
                    variant={isSpan && !occ.allDay ? "caption" : "bodyEmph"}
                    style={{ fontVariant: ["tabular-nums"] }}
                    numberOfLines={1}
                  >
                    {timeLabel}
                  </Text>
                  {subLabel ? (
                    <Text variant="caption" tone="inkSecondary" numberOfLines={1}>
                      {subLabel}
                    </Text>
                  ) : null}
                </View>
                <View className="flex-1">
                  <Text variant="listTitle" numberOfLines={1}>
                    {occ.title}
                  </Text>
                  <View className="mt-0.5 flex-row items-center gap-1.5">
                    {person ? (
                      <ChildAvatar name={person.name} color={person.color} size="sm" decorative />
                    ) : null}
                    <Text variant="caption" tone="inkSecondary" numberOfLines={1}>
                      {person ? `${person.name} · ${typeLabel}` : typeLabel}
                    </Text>
                  </View>
                </View>
                <Icon name={occ.type.iconName} size={16} color={occ.type.color} />
              </Pressable>
            );
          })}
        </View>
      )}

      <Button label={t("cal.add.voice")} variant="soft" tone="accent" block className="mt-4" />
    </Screen>
  );
}
