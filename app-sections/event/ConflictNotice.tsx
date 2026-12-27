import { format, min } from "date-fns";
import { de, enUS } from "date-fns/locale";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { Text } from "@/design-system/ui";
import { isMultiDay, type CalendarOccurrence } from "@/features/calendar";

interface ConflictNoticeProps {
  /** Womit der erste bzw. bearbeitete Termin kollidiert (`findConflicts`). */
  conflicts: readonly CalendarOccurrence[];
  /** Beginne der kollidierenden Termine der Serie (`seriesClashStarts`), leer ohne Serientext. */
  seriesClashes: readonly Date[];
}

/**
 * Die Kollisionswarnung für Anlegen und Bearbeiten; ohne Kollision nichts.
 *
 * Titel und Zeit des anderen Termins nennt sie nur für einen einzelnen Termin:
 * bei mehreren Tagen die Tage, auch mit Uhrzeit, sonst „Ganztägig“ oder die Uhrzeiten.
 * Trifft es die Serie, zählt sie deren Termine und nennt den frühesten. Der wird
 * gesucht, nicht als erster genommen: Ein einzeln verschobener Folgetermin kann
 * vor den anderen liegen.
 */
export function ConflictNotice({ conflicts, seriesClashes }: ConflictNoticeProps) {
  const { t, i18n } = useTranslation();
  const isGerman = i18n.language.startsWith("de");
  const first = conflicts[0];
  if (!first && seriesClashes.length === 0) return null;

  // Mehrtägig zuerst: Uhrzeiten ohne Tage wären dort irreführend.
  const when = (other: CalendarOccurrence) => {
    if (isMultiDay(other)) {
      const day = (date: Date) =>
        format(date, isGerman ? "E, d. MMM" : "E, MMM d", { locale: isGerman ? de : enUS });
      return `${day(other.startAt)} – ${day(other.endAt)}`;
    }
    if (other.allDay) return t("cal.span.allDay");
    return `${format(other.startAt, "HH:mm")}–${format(other.endAt, "HH:mm")}`;
  };

  return (
    <View className="rounded-xl bg-warning-soft px-3 py-2">
      <Text variant="caption" tone="accentStrong">
        {first && seriesClashes.length === 0
          ? t("cal.create.conflict", {
              count: conflicts.length,
              title: first.title,
              when: when(first),
            })
          : t("cal.create.seriesConflict", {
              count: seriesClashes.length,
              date: format(min([...seriesClashes]), isGerman ? "d. MMMM" : "MMMM d", {
                locale: isGerman ? de : enUS,
              }),
            })}
      </Text>
    </View>
  );
}
