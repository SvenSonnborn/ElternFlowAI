import { addDays, addMonths, format, startOfMonth, startOfWeek } from "date-fns";
import { de as deLocale, enUS as enLocale } from "date-fns/locale";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { Icon } from "@/app-sections/shared";
import { touchTarget } from "@/design-system";
import { useTheme } from "@/design-system/ThemeProvider";
import { Text } from "@/design-system/ui";

interface MonthHeaderProps {
  /** Irgendein Tag des angezeigten Monats. */
  month: Date;
  /** Bekommt den Ersten des Zielmonats. */
  onChange: (month: Date) => void;
}

/**
 * Kopf des Monatsrasters: Monat, Pfeile und Wochentage.
 *
 * Ersetzt den Kopf von `react-native-calendars`, dessen Pfeile weder Rolle noch
 * Namen haben. Er steht über dem `Calendar` und nicht in dessen `customHeader`:
 * Das Wischen zwischen Monaten läuft über den Originalkopf und fiele damit still
 * aus. `KalenderScreen` blendet das Original deshalb nur aus.
 *
 * Die Wochentage sind für Screenreader versteckt, jede Tageszelle nennt ihren
 * Wochentag schon selbst.
 */
export function MonthHeader({ month, onChange }: MonthHeaderProps) {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const isGerman = i18n.language.startsWith("de");
  const locale = isGerman ? deLocale : enLocale;
  const first = startOfMonth(month);
  const monday = startOfWeek(first, { weekStartsOn: 1 });

  return (
    <View>
      <View className="flex-row items-center justify-between">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("cal.month.prev")}
          onPress={() => onChange(addMonths(first, -1))}
          className="items-center justify-center active:opacity-70"
          style={{ width: touchTarget.min, height: touchTarget.min }}
        >
          <Icon name="chevron-left" size={20} color={theme.ink} />
        </Pressable>
        <Text variant="cardTitle" accessibilityRole="header">
          {format(first, "LLLL yyyy", { locale })}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("cal.month.next")}
          onPress={() => onChange(addMonths(first, 1))}
          className="items-center justify-center active:opacity-70"
          style={{ width: touchTarget.min, height: touchTarget.min }}
        >
          <Icon name="chevron-right" size={20} color={theme.ink} />
        </Pressable>
      </View>
      {/* 5 Rand wie das Raster der Bibliothek, sonst stehen die Namen neben ihren Spalten. */}
      <View aria-hidden className="flex-row pb-1 pt-1" style={{ paddingHorizontal: 5 }}>
        {[0, 1, 2, 3, 4, 5, 6].map((offset) => (
          <Text
            key={offset}
            variant="caption"
            tone="inkSecondary"
            numberOfLines={1}
            className="flex-1 text-center"
          >
            {format(addDays(monday, offset), isGerman ? "EEEEEE" : "EEE", { locale })}
          </Text>
        ))}
      </View>
    </View>
  );
}
