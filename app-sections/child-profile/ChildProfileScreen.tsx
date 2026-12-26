import { format, parseISO } from "date-fns";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, TextInput, View } from "react-native";

import {
  ChildAvatar,
  confirmDestructive,
  DateTimePickerSheet,
  Field,
  Icon,
  Pill,
  RadioGroup,
  SelectionPressable,
  TopBar,
  useScreenLock,
  useToast,
} from "@/app-sections/shared";
import { fontFamily, touchTarget } from "@/design-system";
import { useTheme } from "@/design-system/ThemeProvider";
import { Button, Card, Screen, Text } from "@/design-system/ui";
import {
  AVATAR_COLOR_NAMES,
  AVATAR_COLORS,
  mapAuthError,
  NAME_MAX_LENGTH,
  useChild,
  useCreateChild,
  useCurrentParent,
  useDeleteChild,
  useUpdateChild,
} from "@/features/auth";
import { ageFromBirthday, ALLERGY_KEYS } from "@/features/children";

const LABEL_STYLE = {
  textTransform: "uppercase" as const,
  fontWeight: "700" as const,
  letterSpacing: 1.2,
};

/** Tippfläche einer Pille oder eines Symbols: 44er-Box, die Optik sitzt darin (ADR-041). */
const TAP_BOX = { minWidth: touchTarget.min, minHeight: touchTarget.min };

function TagEditor({
  label,
  tags,
  placeholder,
  tone,
  onAdd,
  onRemove,
}: {
  label: string;
  tags: string[];
  placeholder: string;
  tone: "success" | "ink";
  onAdd: (value: string) => void;
  onRemove: (value: string) => void;
}) {
  const { theme } = useTheme();
  const [draft, setDraft] = useState("");

  function commit() {
    const value = draft.trim();
    if (!value || tags.includes(value)) {
      setDraft("");
      return;
    }
    onAdd(value);
    setDraft("");
  }

  return (
    <View>
      <Text aria-hidden variant="caption" tone="inkSecondary" className="mb-2" style={LABEL_STYLE}>
        {label}
      </Text>
      {tags.length > 0 ? (
        // Zeilen liegen im 44er-Raster (Box je Pille), darum nur horizontaler gap.
        <View className="mb-2 flex-row flex-wrap gap-x-1.5">
          {tags.map((tag) => (
            <Pressable
              key={tag}
              onPress={() => onRemove(tag)}
              accessibilityRole="button"
              accessibilityLabel={tag}
              className="items-center justify-center active:opacity-70"
              style={TAP_BOX}
            >
              <Pill
                label={tag}
                tone={tone === "success" ? "success" : "ink"}
                leading={
                  tone === "success" ? (
                    <Icon name="heart" size={11} color={theme.success} />
                  ) : undefined
                }
                trailing={
                  // A 45°-rotated "plus" reads as a remove (✕) affordance without a literal glyph.
                  <View style={{ transform: [{ rotate: "45deg" }] }}>
                    <Icon name="plus" size={12} color={theme.inkTertiary} />
                  </View>
                }
              />
            </Pressable>
          ))}
        </View>
      ) : null}
      <View
        className="h-12 flex-row items-center gap-2 rounded-xl border bg-card px-3.5"
        style={{ borderColor: theme.line }}
      >
        <TextInput
          accessibilityLabel={label}
          value={draft}
          onChangeText={setDraft}
          placeholder={placeholder}
          placeholderTextColor={theme.inkTertiary}
          onSubmitEditing={commit}
          returnKeyType="done"
          // Wie in `Field`: Das Feld füllt die h-12-Zeile, damit sie ganz
          // antippbar ist, und lässt `text-base` weg, dessen Zeilenhöhe 24 den
          // Text auf iOS im gestreckten Feld nach unten schöbe.
          className="flex-1"
          style={{
            fontFamily: fontFamily.sans,
            fontSize: 14,
            color: theme.ink,
            alignSelf: "stretch",
          }}
        />
        <Pressable
          onPress={commit}
          accessibilityRole="button"
          accessibilityLabel={placeholder}
          className="items-center justify-center active:opacity-70"
          // Das Plus bleibt 18 groß und an seinem Platz: die Box ragt über den
          // Innenrand der Zeile (px-3.5 = 14, Box-Rand 13 neben dem Icon).
          style={{ ...TAP_BOX, marginRight: -13 }}
        >
          <Icon name="plus" size={18} color={theme.primary} />
        </Pressable>
      </View>
    </View>
  );
}

export function ChildProfileScreen() {
  const { t } = useTranslation();
  const { show } = useToast();
  const { theme } = useTheme();
  const lock = useScreenLock();
  const params = useLocalSearchParams<{ id?: string }>();
  const isEdit = Boolean(params.id);

  const parent = useCurrentParent();
  const familyId = parent.data?.family_id;
  const childQ = useChild(params.id);
  const createChild = useCreateChild();
  const updateChild = useUpdateChild();
  const deleteChild = useDeleteChild();

  const [name, setName] = useState("");
  const [birthday, setBirthday] = useState<Date | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [color, setColor] = useState<string>(AVATAR_COLORS[0]);
  const [school, setSchool] = useState("");
  const [grade, setGrade] = useState("");
  const [allergies, setAllergies] = useState<Set<string>>(new Set());
  const [likes, setLikes] = useState<string[]>([]);
  const [dislikes, setDislikes] = useState<string[]>([]);

  // Hydrate the form once per loaded child (a refetch must not clobber edits).
  const hydratedId = useRef<string | null>(null);
  useEffect(() => {
    const child = childQ.data;
    if (!child || hydratedId.current === child.id) return;
    setName(child.name);
    setBirthday(parseISO(child.birthday));
    setColor(child.color);
    setSchool(child.school ?? "");
    setGrade(child.grade ?? "");
    setAllergies(new Set(child.allergies));
    setLikes(child.likes);
    setDislikes(child.dislikes);
    hydratedId.current = child.id;
  }, [childQ.data]);

  const age = birthday ? ageFromBirthday(format(birthday, "yyyy-MM-dd")) : null;
  const titleText = isEdit ? t("child.editTitle", { name: name || "…" }) : t("child.newTitle");
  const subText = isEdit ? t("child.editSub", { age: age ?? 0 }) : t("child.newSub");

  const mutationError = createChild.error ?? updateChild.error ?? deleteChild.error;
  const errorKey = mutationError ? mapAuthError(mutationError) : null;
  const isSaving = createChild.isPending || updateChild.isPending;
  const canSubmit = Boolean(familyId) && name.trim().length >= 1 && birthday !== null && !isSaving;

  function toggleAllergy(key: string) {
    setAllergies((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function onSave() {
    if (!canSubmit || !familyId) return;
    if (!lock.tryLock()) return;
    const payload = {
      name: name.trim(),
      birthday: format(birthday, "yyyy-MM-dd"),
      color,
      school: school.trim() || null,
      grade: grade.trim() || null,
      // Persist stable allergy KEYS, not localized labels (see features/children/allergies.ts).
      allergies: Array.from(allergies),
      likes,
      dislikes,
    };
    try {
      if (isEdit && params.id) {
        await updateChild.mutateAsync({ id: params.id, familyId, ...payload });
      } else {
        await createChild.mutateAsync({ familyId, ...payload });
      }
      show({ title: t("child.saved"), variant: "success" });
      router.back();
    } catch {
      /* error rendered below */
      lock.unlock();
    }
  }

  async function onDelete() {
    if (!params.id || !familyId) return;
    if (!lock.tryLock()) return;
    const ok = await confirmDestructive({
      title: t("child.deleteConfirmTitle"),
      body: t("child.deleteConfirmMsg"),
      confirm: t("child.delete"),
      cancel: t("action.cancel"),
    });
    if (!ok) {
      lock.unlock();
      return;
    }
    try {
      await deleteChild.mutateAsync({ id: params.id, familyId });
      router.back();
    } catch {
      /* error rendered on next render */
      lock.unlock();
    }
  }

  const allergySuggestions = ALLERGY_KEYS.filter((key) => !allergies.has(key));

  return (
    <Screen scroll>
      <TopBar
        title={titleText}
        sub={subText}
        leading={
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel={t("action.back")}
            className="justify-center active:opacity-70"
            // 44er-Box, die 36er-Optik bündig links. Der Überschuss rechts
            // reicht in die Lücke zum Titel; -8 hält den Titel an seinem Platz.
            style={{ width: touchTarget.min, height: touchTarget.min, marginRight: -8 }}
          >
            <View className="h-9 w-9 items-center justify-center rounded-xl border border-line bg-card">
              <Icon name="chevron-left" size={16} color={theme.inkSecondary} />
            </View>
          </Pressable>
        }
        hideSettings
      />

      {isEdit && childQ.isLoading ? (
        <View className="items-center py-10">
          <ActivityIndicator color={theme.primary} />
        </View>
      ) : isEdit && childQ.isLoadingError ? (
        <Card className="items-center py-6">
          <Text variant="body" tone="inkSecondary">
            {t("familie.loadError")}
          </Text>
        </Card>
      ) : isEdit && childQ.data === null ? (
        <Card className="items-center py-6">
          <Text variant="body" tone="inkSecondary">
            {t("child.notFound")}
          </Text>
        </Card>
      ) : (
        <>
          <View className="mb-5 items-center">
            <ChildAvatar name={name || "+"} color={color} size="xl" decorative />
            {/* Each swatch sits centred in its own 44x44 tap area, the areas
                abut without gaps. `hitSlop` on the 28 px swatch would reach 44
                too, but the overhang of neighbouring swatches would meet in the
                gap, and web ignores it entirely. The size is a number, not
                `h-11 w-11`: one source for the 44; a rem class hangs on a Metro
                setting nobody sees next to the Pressable. */}
            <RadioGroup accessibilityLabel={t("child.colorOption")} className="mt-3 flex-row">
              {AVATAR_COLORS.map((c) => (
                <SelectionPressable
                  key={c}
                  onPress={() => setColor(c)}
                  accessibilityRole="radio"
                  // Label says which control this is, hint says what tapping
                  // does. All six sharing "Farbe wählen" as the label left a
                  // screen reader with six identical buttons.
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

          {errorKey ? (
            <View
              className="mb-4 rounded-xl border border-danger bg-danger-soft p-3"
              accessibilityRole="alert"
            >
              <Text variant="body" tone="danger">
                {t(errorKey)}
              </Text>
            </View>
          ) : null}

          <View className="gap-3.5">
            <Field
              label={t("child.name")}
              value={name}
              onChangeText={setName}
              placeholder={t("child.namePlaceholder")}
              maxLength={NAME_MAX_LENGTH}
            />

            <Field
              label={t("child.birthday")}
              iconName="cake"
              value={birthday ? format(birthday, "dd.MM.yyyy") : ""}
              onPress={() => setPickerOpen(true)}
              placeholder={t("child.birthdayPlaceholder")}
            />

            <DateTimePickerSheet
              mode={pickerOpen ? "date" : null}
              value={birthday ?? new Date(2018, 0, 1)}
              maximumDate={new Date()}
              accessibilityLabel={t("child.birthday")}
              onPick={setBirthday}
              onClose={() => setPickerOpen(false)}
            />

            <Field
              label={t("child.school")}
              iconName="school"
              value={school}
              onChangeText={setSchool}
              placeholder={t("child.schoolPlaceholder")}
            />

            <Field
              label={t("child.grade")}
              iconName="book-open"
              value={grade}
              onChangeText={setGrade}
              placeholder={t("child.gradePlaceholder")}
            />

            <View className="mt-2">
              <View className="mb-2 flex-row items-center justify-between">
                <Text variant="caption" tone="inkSecondary" style={LABEL_STYLE}>
                  {t("child.allergies")}
                </Text>
                <Icon name="alert-triangle" size={14} color={theme.warning} />
              </View>
              <View className="flex-row flex-wrap gap-x-1.5">
                {Array.from(allergies).map((a) => {
                  const allergyLabel = ALLERGY_KEYS.includes(a as (typeof ALLERGY_KEYS)[number])
                    ? t(`onb.s4.allergies.${a}`)
                    : a;
                  return (
                    <SelectionPressable
                      key={a}
                      onPress={() => toggleAllergy(a)}
                      accessibilityRole="checkbox"
                      accessibilityLabel={allergyLabel}
                      aria-checked={true}
                      className="items-center justify-center active:opacity-70"
                      style={TAP_BOX}
                    >
                      <Pill
                        label={allergyLabel}
                        tone="warn"
                        leading={<Icon name="check" size={11} color={theme.accentStrong} />}
                      />
                    </SelectionPressable>
                  );
                })}
                {allergySuggestions.map((key) => (
                  <SelectionPressable
                    key={key}
                    onPress={() => toggleAllergy(key)}
                    accessibilityRole="checkbox"
                    accessibilityLabel={t(`onb.s4.allergies.${key}`)}
                    aria-checked={false}
                    className="items-center justify-center active:opacity-70"
                    style={TAP_BOX}
                  >
                    <Pill label={t(`onb.s4.allergies.${key}`)} tone="ink" />
                  </SelectionPressable>
                ))}
              </View>
            </View>

            <TagEditor
              label={t("child.likes")}
              tags={likes}
              tone="success"
              placeholder={t("child.likesAdd")}
              onAdd={(v) => setLikes((prev) => [...prev, v])}
              onRemove={(v) => setLikes((prev) => prev.filter((x) => x !== v))}
            />

            <TagEditor
              label={t("child.dislikes")}
              tags={dislikes}
              tone="ink"
              placeholder={t("child.dislikesAdd")}
              onAdd={(v) => setDislikes((prev) => [...prev, v])}
              onRemove={(v) => setDislikes((prev) => prev.filter((x) => x !== v))}
            />

            <Button
              label={`${t("child.voiceAdd")} · ${t("auth.soon")}`}
              variant="soft"
              tone="accent"
              block
              className="mt-2"
              disabled
            />
            <Button
              label={t("action.save")}
              tone="primary"
              block
              size="lg"
              loading={isSaving}
              disabled={!canSubmit}
              onPress={() => {
                void onSave();
              }}
            />
            {isEdit ? (
              <Button
                label={t("child.delete")}
                tone="danger"
                variant="soft"
                block
                loading={deleteChild.isPending}
                onPress={() => void onDelete()}
              />
            ) : null}
          </View>
        </>
      )}
    </Screen>
  );
}
