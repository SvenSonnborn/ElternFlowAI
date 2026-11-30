import type { Ref } from "react";

import { Platform, Pressable, type PressableInstance, type PressableProps } from "react-native";

import { useRadioOption } from "./RadioGroup";

const SPACE_ROLES: readonly string[] = ["radio", "checkbox", "switch"];

export type SelectionPressableProps = Omit<PressableProps, "onPress"> & {
  onPress?: () => void;
  ref?: Ref<PressableInstance>;
};

/**
 * `Pressable` für Bedienelemente mit Rolle `radio`, `checkbox` oder `switch`.
 * react-native-web löst ein `Pressable` per Leertaste nur bei Rolle `button`
 * aus (`isValidKeyPress` im PressResponder), für diese Rollen nur per Enter —
 * dabei ist die Leertaste genau ihre Taste. Hier löst sie auf Web `onPress`
 * aus; gehaltene Wiederholungen nicht, sonst flackert ein Schalter. Bei Rolle
 * `button` bleibt es bei react-native-web, ein zweiter Handler löste doppelt
 * aus. Nativ übernimmt der Screenreader die Bedienung (ADR-054).
 *
 * Mit Rolle `radio` in einer `RadioGroup` bekommt sie auf Web zusätzlich den
 * Tab-Stopp der Gruppe (`tabIndex`) und die Pfeiltasten; beide Tasten hängen am
 * selben `onKeyDown`. Pfeile mit Alt, Strg, Cmd oder Umschalt bewegen nichts:
 * Alt+Links und Cmd+Links sind im Browser „Zurück“. Ein `ref` des Aufrufers erreicht den Knoten weiterhin.
 */
export function SelectionPressable({ onPress, ref, ...props }: SelectionPressableProps) {
  const radio = useRadioOption(
    props.accessibilityRole,
    props["aria-checked"] === true,
    props.disabled === true,
    onPress,
    ref,
  );
  const spaceSelects =
    Platform.OS === "web" &&
    onPress !== undefined &&
    !props.disabled &&
    SPACE_ROLES.includes(props.accessibilityRole ?? "");
  const arrowsMove = radio !== null && !props.disabled;
  return (
    <Pressable
      {...props}
      ref={radio?.ref ?? ref}
      tabIndex={radio?.tabIndex ?? props.tabIndex}
      onPress={onPress}
      onKeyDown={
        spaceSelects || arrowsMove
          ? (e) => {
              const { key, repeat, altKey, ctrlKey, metaKey, shiftKey } = e.nativeEvent;
              if (spaceSelects && key === " ") {
                if (repeat) return;
                e.preventDefault();
                onPress();
              } else if (
                arrowsMove &&
                !(altKey || ctrlKey || metaKey || shiftKey) &&
                radio.move(key)
              ) {
                e.preventDefault();
              }
            }
          : undefined
      }
    />
  );
}
