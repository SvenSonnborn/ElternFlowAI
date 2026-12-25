import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { Field, RadioGroup, SelectionPressable } from "@/app-sections/shared";
import { touchTarget } from "@/design-system";
import { useTheme } from "@/design-system/ThemeProvider";
import { Text } from "@/design-system/ui";
import {
  AVATAR_COLOR_NAMES,
  AVATAR_COLORS,
  NAME_MAX_LENGTH,
  type AuthErrorKey,
} from "@/features/auth";

/**
 * Die Ansicht von Onboarding-Schritt 2 ohne eigenen Zustand, geteilt vom
 * Gründen- und vom Bearbeiten-Formular (`Step2FamilyAndName`), damit beide
 * gleich aussehen (`patterns/onboarding.md`, Step 2).
 *
 * `family: null` blendet das Familienfeld aus: beim Beitritt per Einladung und
 * im Bearbeiten-Modus für jeden, der nicht das einzige Elternteil ist.
 */
export function Step2Fields({
  errorKey,
  family,
  parentName,
  onParentName,
  color,
  onColor,
}: {
  errorKey: AuthErrorKey | null;
  family: { value: string; onChange: (v: string) => void } | null;
  parentName: string;
  onParentName: (v: string) => void;
  color: string;
  onColor: (c: string) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <>
      <Text variant="h2" tone="ink" style={{ marginTop: 12 }}>
        {t("onb.s2.title")}
      </Text>
      <Text variant="body" tone="inkSecondary" style={{ marginTop: 8 }}>
        {t("onb.s2.sub")}
      </Text>

      {errorKey ? (
        <View
          className="mt-4 rounded-xl border border-danger bg-danger-soft p-3"
          accessibilityRole="alert"
        >
          <Text variant="body" tone="danger">
            {t(errorKey)}
          </Text>
          {/* 22023 kommt hier nur von `accept_invitation`, der Key meint also die Einladung. */}
          {errorKey === "auth.error.linkExpired" ? (
            <Text variant="body" tone="danger">
              {t("onb.s2.linkExpiredHint")}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View style={{ gap: 16, marginTop: 24 }}>
        {family ? (
          <Field
            label={t("onb.s2.familyField")}
            iconName="users"
            value={family.value}
            onChangeText={family.onChange}
            placeholder={t("onb.s2.familyPlaceholder")}
            maxLength={NAME_MAX_LENGTH}
          />
        ) : null}
        <Field
          label={t("onb.s2.parentName.label")}
          iconName="user"
          value={parentName}
          onChangeText={onParentName}
          placeholder={t("onb.s2.parentName.placeholder")}
          maxLength={NAME_MAX_LENGTH}
        />
        <View>
          <Text
            variant="caption"
            tone="inkSecondary"
            style={{ textTransform: "uppercase", fontWeight: "700", letterSpacing: 1.2 }}
          >
            {t("onb.s2.color.label")}
          </Text>
          <RadioGroup
            accessibilityLabel={t("onb.s2.color.label")}
            // 44er-Boxen Kante an Kante; die Reihe bricht im 44er-Raster um.
            style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 4 }}
          >
            {AVATAR_COLORS.map((c) => (
              <SelectionPressable
                key={c}
                onPress={() => onColor(c)}
                accessibilityRole="radio"
                accessibilityLabel={t(AVATAR_COLOR_NAMES[c])}
                accessibilityHint={t("parent.colorOption")}
                aria-checked={color === c}
                className="items-center justify-center"
                style={{ width: touchTarget.min, height: touchTarget.min }}
              >
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    backgroundColor: c,
                    borderWidth: 3,
                    borderColor: color === c ? theme.ink : "transparent",
                  }}
                />
              </SelectionPressable>
            ))}
          </RadioGroup>
        </View>
      </View>

      <View className="mt-6 rounded-2xl border border-line bg-card-subtle p-4">
        <Text variant="bodyEmph" tone="ink">
          {t("onb.s2.privacy.title")}
        </Text>
        <Text variant="caption" tone="inkSecondary" style={{ marginTop: 4 }}>
          {t("onb.s2.privacy.sub")}
        </Text>
      </View>
    </>
  );
}
