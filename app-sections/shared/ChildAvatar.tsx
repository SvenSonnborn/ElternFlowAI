import { View } from "react-native";

import { Text } from "@/design-system/ui";

type Size = "sm" | "md" | "lg" | "xl";

interface ChildAvatarProps {
  name: string;
  color: string;
  /**
   * Overrides the initials derived from `name`. Parents carry a stored `short`
   * they can edit themselves, so their chip must not silently re-derive one.
   * Children have no such column and keep passing `name` only.
   */
  short?: string;
  size?: Size;
  className?: string;
  /**
   * Hides the avatar from screen readers. Set it only where the name is already
   * announced next to it (visible text sibling, or the label of the enclosing
   * control), otherwise the row would read "SV, Sven" instead of "Sven".
   * The default is announceable on purpose: a new usage without a name beside
   * it still names the person, and a double announcement hurts less than a
   * missing one (spec a11y-theming, "Ansätze → Avatar").
   */
  decorative?: boolean;
}

const sizePx: Record<Size, number> = { sm: 24, md: 32, lg: 44, xl: 72 };
const textVariant: Record<Size, Parameters<typeof Text>[0]["variant"]> = {
  sm: "caption",
  md: "pill",
  lg: "bodyEmph",
  xl: "h2",
};

function initials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0]?.toUpperCase() ?? "")
    .slice(0, 2)
    .join("");
}

/**
 * Round initials chip. Announced as an image named after the full `name`, never
 * the initials (those are also what `short` overrides, and read as noise).
 * See `decorative` for when to silence it.
 */
export function ChildAvatar({
  name,
  color,
  short,
  size = "md",
  className,
  decorative = false,
}: ChildAvatarProps) {
  const px = sizePx[size];
  const label = short?.trim() || initials(name);
  return (
    <View
      {...(decorative
        ? { "aria-hidden": true }
        : { accessible: true, accessibilityRole: "image", accessibilityLabel: name })}
      className={`items-center justify-center rounded-pill ${className ?? ""}`.trim()}
      style={{ width: px, height: px, backgroundColor: color }}
    >
      <Text variant={textVariant[size]} tone="white">
        {label}
      </Text>
    </View>
  );
}
