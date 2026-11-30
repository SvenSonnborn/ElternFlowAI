import { View } from "react-native";

import { touchTarget } from "@/design-system";
import { useTheme } from "@/design-system/ThemeProvider";
import { Text } from "@/design-system/ui";

import { ChildAvatar } from "./ChildAvatar";
import { RadioGroup } from "./RadioGroup";
import { SelectionPressable } from "./SelectionPressable";

export type MemberKind = "parent" | "child";

export interface MemberOption {
  id: string;
  name: string;
  color: string;
  /** Nur Eltern setzen es; Kinder haben kein Kürzel. */
  short?: string;
  kind: MemberKind;
}

export interface SelectedMember {
  id: string;
  kind: MemberKind;
}

interface MemberPickerProps {
  label: string;
  noMemberLabel: string;
  options: MemberOption[];
  selected: SelectedMember | null;
  onSelect: (next: SelectedMember | null) => void;
  /** Keine Auswahl mehr, z. B. während des Speicherns. */
  disabled?: boolean;
}

function isSelected(member: MemberOption, sel: SelectedMember | null): boolean {
  return sel !== null && sel.kind === member.kind && sel.id === member.id;
}

export function MemberPicker({
  label,
  noMemberLabel,
  options,
  selected,
  onSelect,
  disabled = false,
}: MemberPickerProps) {
  const { theme } = useTheme();
  if (options.length === 0) return null;

  return (
    <View>
      <Text
        variant="caption"
        tone="inkSecondary"
        style={{ textTransform: "uppercase", fontWeight: "700", letterSpacing: 1.2 }}
      >
        {label}
      </Text>
      <RadioGroup
        accessibilityLabel={label}
        className="mt-1.5 flex-row flex-wrap items-center gap-3"
      >
        {options.map((member) => {
          const active = isSelected(member, selected);
          return (
            <SelectionPressable
              key={`${member.kind}-${member.id}`}
              accessibilityRole="radio"
              accessibilityLabel={member.name}
              aria-checked={active}
              disabled={disabled}
              onPress={() => onSelect({ kind: member.kind, id: member.id })}
              className="items-center active:opacity-70"
              style={{ minWidth: touchTarget.min }}
            >
              <View
                className="items-center justify-center rounded-pill"
                style={{
                  padding: 2,
                  borderWidth: 2,
                  borderColor: active ? theme.primaryStrong : "transparent",
                }}
              >
                <ChildAvatar
                  name={member.name}
                  short={member.short}
                  color={member.color}
                  size="md"
                  decorative
                />
              </View>
              <Text variant="caption" tone="inkSecondary" className="mt-1">
                {member.name}
              </Text>
            </SelectionPressable>
          );
        })}
        <SelectionPressable
          accessibilityRole="radio"
          accessibilityLabel={noMemberLabel}
          aria-checked={selected === null}
          disabled={disabled}
          onPress={() => onSelect(null)}
          // Die Pille ist per Design 36 px hoch, die Tippfläche darum 44;
          // `hitSlop` leistet das nicht, weil React Native es an den Grenzen
          // des Elternteils beschneidet und react-native-web es gar nicht kennt.
          // Das Maß ist eine Zahl statt `h-11`: eine Quelle für die 44; eine
          // rem-Klasse hängt an einer Metro-Einstellung, die niemand neben dem
          // Pressable sieht.
          className="justify-center active:opacity-70"
          style={{ height: touchTarget.min, minWidth: touchTarget.min }}
        >
          <View
            className="h-9 flex-row items-center justify-center rounded-pill border px-3"
            style={{
              backgroundColor: selected === null ? theme.primarySoft : theme.cardSubtle,
              borderColor: selected === null ? theme.primary : theme.line,
            }}
          >
            <Text
              variant="pill"
              style={{
                color: selected === null ? theme.primaryStrong : theme.inkSecondary,
              }}
            >
              {noMemberLabel}
            </Text>
          </View>
        </SelectionPressable>
      </RadioGroup>
    </View>
  );
}
