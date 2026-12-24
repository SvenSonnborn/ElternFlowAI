import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { allergenTone, Icon, levelTitles } from "@/app-sections/shared";
import { useTheme } from "@/design-system/ThemeProvider";
import { Text } from "@/design-system/ui";
import { groupByLevel, type RecipeAllergenVerdict } from "@/features/meals";

/**
 * Das Urteil als Karten, eine pro Stufe in der Rangfolge, dahinter bei
 * `alsoUnverified` die für das ungeprüfte Rezept. Anders als die Pille
 * im Rezept-Browser nennen sie auch die Belege. Die Karte „Enthalten" nicht:
 * dort ist der Beleg der rohe Deklarationscode (`egg`, `wheat`), für den es
 * keinen lokalisierten Katalog-Eintrag gibt — ihr Text hat deshalb keinen
 * Platzhalter.
 *
 * Steht über den Tabs, nicht in der Zutatenliste: eine Allergie-Warnung darf
 * nicht davon abhängen, welcher Tab gerade offen ist.
 */
export function AllergyNotice({ verdict }: { verdict: RecipeAllergenVerdict }) {
  const { t } = useTranslation();
  const { theme } = useTheme();

  if (verdict.status === "safe") return null;

  const unverifiedCard = {
    key: "unverified",
    headline: t("recipe.allergy.unverified"),
    body: t("recipe.allergy.unverifiedBody"),
    background: theme.bgRaised,
    iconName: "shield" as const,
    iconColor: theme.inkSecondary,
    tone: "ink" as const,
    bodyTone: "inkSecondary" as const,
  };

  const levelCards =
    verdict.status === "unverified"
      ? []
      : groupByLevel(verdict.findings).map(({ level, findings }) => {
          const tone = allergenTone[level];
          const evidence = [...new Set(findings.map((finding) => finding.evidence))].join(", ");
          return {
            key: level,
            // Eine Gruppe hat eine Stufe, also genau eine Zeile.
            headline: levelTitles(t, findings)[0]!,
            body: t(`recipe.allergy.${level}Body`, { evidence }),
            background: theme[`${tone}Soft`],
            iconName: "alert-triangle" as const,
            iconColor: theme[tone],
            tone,
            bodyTone: "ink" as const,
          };
        });

  const cards =
    verdict.status === "unverified" || verdict.alsoUnverified
      ? [...levelCards, unverifiedCard]
      : levelCards;

  return (
    <View className="mt-4 gap-2">
      {cards.map((card) => (
        <View
          key={card.key}
          accessible
          accessibilityLabel={`${card.headline}. ${card.body}`}
          className="rounded-2xl p-3.5"
          style={{ backgroundColor: card.background }}
        >
          <View className="mb-1 flex-row items-center gap-1.5">
            <Icon name={card.iconName} size={14} color={card.iconColor} />
            <Text variant="listTitle" tone={card.tone} className="flex-1">
              {card.headline}
            </Text>
          </View>
          <Text variant="caption" tone={card.bodyTone}>
            {card.body}
          </Text>
        </View>
      ))}
    </View>
  );
}
