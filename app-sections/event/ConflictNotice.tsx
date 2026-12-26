import { format, min } from "date-fns";
import { de, enUS } from "date-fns/locale";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import type { CalendarOccurrence } from "@/features/calendar";

import { Text } from "@/design-system/ui";

interface ConflictNoticeProps {
  /** Womit der erste bzw. bearbeitete Termin kollidiert (`findConflicts`). */
  conflicts: readonly CalendarOccurrence[];
  /** Welche Folgetermine der Serie kollidieren (`findSeriesConflicts`). */
  seriesConflicts: readonly CalendarOccurrence[];
  /** Beginn des ersten bzw. bearbeiteten Termins, wie das Formular ihn zeigt. */
  startAt: Date;
}

/**
 * Die Kollisionswarnung für Anlegen und Bearbeiten; ohne Kollision nichts.
 *
 * Titel und Uhrzeit des anderen Termins nennt sie nur, solange kein Folgetermin
 * betroffen ist. Danach zählt, wie viele Termine der Serie es trifft und wann
 * zum ersten Mal. Das früheste Datum wird gesucht, nicht das erste genommen: Ein
 * einzeln verschobener Folgetermin kann vor den anderen liegen.
 */
export function ConflictNotice({ conflicts, seriesConflicts, startAt }: ConflictNoticeProps) {
  const { t, i18n } = useTranslation();
  const isGerman = i18n.language.startsWith("de");
  const first = conflicts[0];
  if (!first && seriesConflicts.length === 0) return null;

  const clashes = [...(first ? [startAt] : []), ...seriesConflicts.map((o) => o.startAt)];
  return (
    <View className="rounded-xl bg-warning-soft px-3 py-2">
      <Text variant="caption" tone="accentStrong">
        {first && seriesConflicts.length === 0
          ? t("cal.create.conflict", {
              count: conflicts.length,
              title: first.title,
              from: format(first.startAt, "HH:mm"),
              to: format(first.endAt, "HH:mm"),
            })
          : t("cal.create.seriesConflict", {
              count: clashes.length,
              date: format(min(clashes), isGerman ? "d. MMMM" : "MMMM d", {
                locale: isGerman ? de : enUS,
              }),
            })}
      </Text>
    </View>
  );
}
