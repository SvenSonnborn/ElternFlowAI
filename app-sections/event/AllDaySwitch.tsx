import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { DecorativeSwitch, Icon, SelectionPressable } from "@/app-sections/shared";
import { useTheme } from "@/design-system/ThemeProvider";
import { Text } from "@/design-system/ui";

interface AllDaySwitchProps {
  value: boolean;
  onChange: (value: boolean) => void;
}

/**
 * Die Zeile „Ganztägig" für Anlegen und Bearbeiten. Die ganze Zeile ist der
 * Schalter, der sichtbare Schalter darin nur Anzeige (`DecorativeSwitch`).
 *
 * Sie meldet nur den neuen Wert. Was mit den Uhrzeiten geschieht, entscheidet
 * das Formular: Nur das Bearbeiten kennt Termine, die schon ganztägig geladen
 * wurden und beim Ausschalten erst Uhrzeiten brauchen.
 */
export function AllDaySwitch({ value, onChange }: AllDaySwitchProps) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <SelectionPressable
      accessibilityRole="switch"
      aria-checked={value}
      accessibilityLabel={t("cal.create.fieldAllDay")}
      onPress={() => onChange(!value)}
      className="flex-row items-center justify-between rounded-xl border px-3.5 active:opacity-70"
      style={{
        minHeight: 52,
        borderColor: value ? theme.primary : theme.line,
        backgroundColor: value ? theme.primarySoft : theme.card,
      }}
    >
      <View className="flex-row items-center gap-2.5">
        <Icon name="clock" size={18} color={value ? theme.primaryStrong : theme.inkTertiary} />
        <Text variant="body" tone={value ? "primaryStrong" : "ink"}>
          {t("cal.create.fieldAllDay")}
        </Text>
      </View>
      <DecorativeSwitch
        value={value}
        trackColor={{ false: theme.line, true: theme.primary }}
        ios_backgroundColor={theme.line}
        style={{ alignSelf: "center" }}
      />
    </SelectionPressable>
  );
}
