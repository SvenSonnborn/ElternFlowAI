import type { Theme as RNCalendarTheme } from "react-native-calendars/src/types";

import type { Theme } from "@/design-system/themes";

import { fontFamily } from "@/design-system";

export function buildCalendarTheme(t: Theme): RNCalendarTheme {
  return {
    calendarBackground: t.card,
    backgroundColor: t.card,
    dayTextColor: t.ink,
    textDisabledColor: t.inkTertiary,
    todayTextColor: t.onMint,
    todayBackgroundColor: t.primary,
    selectedDayBackgroundColor: t.primarySoft,
    selectedDayTextColor: t.primaryStrong,
    // Die Zelle bringt ihre Höhe selbst mit; die 7 der Bibliothek kosteten
    // Platz für die Tagesliste.
    weekVerticalMargin: 1,
    textDayFontFamily: fontFamily.sans,
    textDayFontWeight: "500",
    textDayFontSize: 14,
  };
}
