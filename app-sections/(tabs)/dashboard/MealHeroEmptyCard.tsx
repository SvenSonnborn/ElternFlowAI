import { useTranslation } from "react-i18next";
import { View } from "react-native";

import type { MealSlot } from "@/features/meals";

import { Icon } from "@/app-sections/shared";
import { useTheme } from "@/design-system/ThemeProvider";
import { Button, Card, Text } from "@/design-system/ui";

interface MealHeroEmptyCardProps {
  /** Der Slot, den `useTodaysMeal` für die aktuelle Uhrzeit gewählt hat. */
  slot: Exclude<MealSlot, "snack">;
  /** Es gibt einen Eintrag, aber sein Rezept ist nicht sichtbar (RLS). */
  recipeUnavailable?: boolean;
  onPressPlan: () => void;
}

/**
 * Der Hero ohne Gericht: für den aktuellen Slot steht nichts im Wochenplan,
 * oder der Eintrag hat kein sichtbares Rezept (`recipeUnavailable`) — dann
 * ersetzt der Knopf den Eintrag, statt einen neuen zu planen.
 *
 * Bewusst ohne Gradient und ohne Badge: Der Mint-Verlauf ist die Auszeichnung
 * für ein Gericht, das es hier nicht gibt. Ein Verlauf ohne Inhalt sähe aus
 * wie ein Ladefehler.
 */
export function MealHeroEmptyCard({
  slot,
  recipeUnavailable = false,
  onPressPlan,
}: MealHeroEmptyCardProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <Card className="gap-3">
      <View className="flex-row items-center gap-3">
        <View className="h-10 w-10 items-center justify-center rounded-xl bg-primary-soft">
          <Icon name="utensils" size={18} color={theme.primaryStrong} />
        </View>
        <View className="flex-1">
          <Text variant="listTitle" tone="ink">
            {recipeUnavailable ? t("meals.plan.recipeUnavailable") : t("dash.meal.empty.title")}
          </Text>
          <Text variant="caption" tone="inkSecondary">
            {recipeUnavailable
              ? t(`meals.tabs.${slot}`)
              : t("dash.meal.empty.sub", { slotPhrase: t(`meals.slotPhrase.${slot}`) })}
          </Text>
        </View>
      </View>
      {/* Default-Größe (md, h-11) mit Absicht — `sm` ist h-9 und fiele unter
          das 44×44-Ziel. */}
      <Button
        label={recipeUnavailable ? t("meals.row.change") : t("dash.meal.empty.cta")}
        variant="soft"
        block
        onPress={onPressPlan}
      />
    </Card>
  );
}
