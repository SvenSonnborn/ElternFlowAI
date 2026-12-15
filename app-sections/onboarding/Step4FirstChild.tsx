import { format } from "date-fns";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import {
  DateTimePickerSheet,
  Field,
  Icon,
  RadioGroup,
  SelectionPressable,
  useScreenLock,
} from "@/app-sections/shared";
import { touchTarget } from "@/design-system";
import { useTheme } from "@/design-system/ThemeProvider";
import { Button, Text } from "@/design-system/ui";
import {
  AVATAR_COLOR_NAMES,
  AVATAR_COLORS,
  mapAuthError,
  NAME_MAX_LENGTH,
  useCreateChild,
  useCurrentParent,
  useUpdateChild,
  type ChildRow,
} from "@/features/auth";
import { ALLERGY_KEYS, type AllergyKey } from "@/features/children";

import { childFieldsChanged } from "./childFieldsChanged";
import { OnboardingShell } from "./OnboardingShell";

export function Step4FirstChild() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const parent = useCurrentParent();
  const createChild = useCreateChild();
  const updateChild = useUpdateChild();
  const lock = useScreenLock();

  const [name, setName] = useState("");
  const [birthday, setBirthday] = useState<Date | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [color, setColor] = useState<string>(AVATAR_COLORS[0]);
  const [school, setSchool] = useState("");
  const [allergies, setAllergies] = useState<Set<AllergyKey>>(new Set());
  // Die Zeile, die dieser Schritt angelegt hat: Zurück aus Schritt 5 und erneut
  // „Weiter“ bearbeitet sie, statt ein zweites Kind anzulegen. Eine frische
  // Instanz (neuer Onboarding-Lauf) startet ohne.
  const [created, setCreated] = useState<ChildRow | null>(null);

  const familyId = parent.data?.family_id;
  const saveError = createChild.error ?? updateChild.error;
  const errorKey = saveError ? mapAuthError(saveError) : null;
  const isPending = createChild.isPending || updateChild.isPending;
  const canSubmit = Boolean(familyId) && name.trim().length >= 1 && birthday !== null && !isPending;

  function toggleAllergy(a: AllergyKey) {
    setAllergies((prev) => {
      const next = new Set(prev);
      if (next.has(a)) next.delete(a);
      else next.add(a);
      return next;
    });
  }

  async function onSave() {
    if (!familyId || !canSubmit) return;
    if (!lock.tryLock()) return;
    const fields = {
      name: name.trim(),
      birthday: format(birthday, "yyyy-MM-dd"),
      color,
      school: school.trim() || null,
      // Persist stable allergy KEYS, not localized labels — switching language
      // must not strand stored allergies in the old locale. Rendered via t().
      allergies: Array.from(allergies),
    };
    createChild.reset();
    updateChild.reset();
    try {
      if (!created) {
        setCreated(await createChild.mutateAsync({ familyId, ...fields }));
      } else if (childFieldsChanged(created, fields)) {
        setCreated(
          await updateChild.mutateAsync({
            id: created.id,
            familyId,
            ...fields,
            grade: created.grade,
            likes: created.likes,
            dislikes: created.dislikes,
          }),
        );
      }
      router.push("/(onboarding)/5");
    } catch {
      /* error rendered below */
      lock.unlock();
    }
  }

  function onSkip() {
    if (!lock.tryLock()) return;
    router.push("/(onboarding)/5");
  }

  const initial = name.charAt(0).toUpperCase() || t("onb.s4.avatarFallback");

  return (
    <OnboardingShell
      step={4}
      showSkip
      onSkip={onSkip}
      footer={
        <View style={{ gap: 8 }}>
          <Button
            label={t("onb.s4.save")}
            tone="primary"
            variant="solid"
            size="lg"
            block
            loading={isPending}
            onPress={() => {
              void onSave();
            }}
            disabled={!canSubmit}
          />
          <Button
            label={`${t("onb.s4.voice")} · ${t("auth.soon")}`}
            tone="neutral"
            variant="soft"
            size="lg"
            block
            disabled
          />
        </View>
      }
    >
      <Text variant="h2" tone="ink" style={{ marginTop: 12 }}>
        {t("onb.s4.title")}
      </Text>
      <Text variant="body" tone="inkSecondary" style={{ marginTop: 8 }}>
        {t("onb.s4.sub")}
      </Text>

      {errorKey ? (
        <View
          className="mt-4 rounded-xl border border-danger bg-danger-soft p-3"
          accessibilityRole="alert"
        >
          <Text variant="body" tone="danger">
            {t(errorKey)}
          </Text>
        </View>
      ) : null}

      <View style={{ gap: 16, marginTop: 24 }}>
        <View style={{ alignItems: "center" }}>
          <View
            style={{
              width: 80,
              height: 80,
              borderRadius: 40,
              backgroundColor: color,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text variant="h2" tone="white">
              {initial}
            </Text>
          </View>
          <RadioGroup
            accessibilityLabel={t("child.colorOption")}
            // 44er-Boxen Kante an Kante; die Reihe bricht im 44er-Raster um.
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              justifyContent: "center",
              marginTop: 4,
            }}
          >
            {AVATAR_COLORS.map((c) => (
              <SelectionPressable
                key={c}
                onPress={() => setColor(c)}
                accessibilityRole="radio"
                accessibilityLabel={t(AVATAR_COLOR_NAMES[c])}
                accessibilityHint={t("child.colorOption")}
                aria-checked={color === c}
                className="items-center justify-center"
                style={{ width: touchTarget.min, height: touchTarget.min }}
              >
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    backgroundColor: c,
                    borderWidth: 2,
                    borderColor: color === c ? theme.ink : "transparent",
                  }}
                />
              </SelectionPressable>
            ))}
          </RadioGroup>
        </View>

        <Field
          label={t("onb.s4.nameField")}
          value={name}
          onChangeText={setName}
          placeholder={t("onb.s4.namePlaceholder")}
          maxLength={NAME_MAX_LENGTH}
        />

        <Field
          label={t("onb.s4.birthdayField")}
          iconName="calendar"
          value={birthday ? format(birthday, "dd.MM.yyyy") : ""}
          onPress={() => setPickerOpen(true)}
          placeholder={t("onb.s4.birthdayPlaceholder")}
        />

        <DateTimePickerSheet
          mode={pickerOpen ? "date" : null}
          value={birthday ?? new Date(2018, 0, 1)}
          maximumDate={new Date()}
          accessibilityLabel={t("onb.s4.birthdayField")}
          onPick={setBirthday}
          onClose={() => setPickerOpen(false)}
        />

        <Field
          label={t("onb.s4.schoolField")}
          iconName="book-open"
          value={school}
          onChangeText={setSchool}
          placeholder={t("onb.s4.schoolPlaceholder")}
        />

        <View>
          <Text
            variant="caption"
            tone="inkSecondary"
            style={{ textTransform: "uppercase", fontWeight: "700", letterSpacing: 1.2 }}
          >
            {t("onb.s4.allergiesLabel")}
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
            {ALLERGY_KEYS.map((a) => {
              const selected = allergies.has(a);
              return (
                <SelectionPressable
                  key={a}
                  onPress={() => toggleAllergy(a)}
                  style={{
                    minHeight: touchTarget.min,
                    minWidth: touchTarget.min,
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: 999,
                    backgroundColor: selected ? theme.primarySoft : theme.card,
                    borderWidth: 1,
                    borderColor: selected ? theme.primary : theme.line,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                  }}
                  accessibilityRole="checkbox"
                  aria-checked={selected}
                >
                  {selected ? <Icon name="check" size={14} color={theme.primaryStrong} /> : null}
                  <Text variant="caption" tone={selected ? "primaryStrong" : "inkSecondary"}>
                    {t(`onb.s4.allergies.${a}`)}
                  </Text>
                </SelectionPressable>
              );
            })}
          </View>
        </View>
      </View>
    </OnboardingShell>
  );
}
