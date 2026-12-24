import { Text as RNText, type TextProps as RNTextProps } from "react-native";

import { fontFamily, textStyles, type TextStyleKey } from "../typography";

type Tone =
  | "ink"
  | "inkSecondary"
  | "inkTertiary"
  | "primary"
  | "primaryStrong"
  | "accent"
  | "accentStrong"
  | "onMint"
  | "onOrange"
  | "danger"
  | "success"
  | "allergenContains"
  | "allergenMaybe"
  | "allergenTraces"
  | "allergenCheck"
  | "white";

const toneClass: Record<Tone, string> = {
  ink: "text-ink",
  inkSecondary: "text-ink-secondary",
  inkTertiary: "text-ink-tertiary",
  primary: "text-primary",
  primaryStrong: "text-primary-strong",
  accent: "text-accent",
  accentStrong: "text-accent-strong",
  onMint: "text-on-mint",
  onOrange: "text-on-orange",
  danger: "text-danger",
  success: "text-success",
  allergenContains: "text-allergen-contains",
  allergenMaybe: "text-allergen-maybe",
  allergenTraces: "text-allergen-traces",
  allergenCheck: "text-allergen-check",
  white: "text-white",
};

interface TextProps extends RNTextProps {
  variant?: TextStyleKey;
  tone?: Tone;
  className?: string;
}

export function Text({ variant = "body", tone = "ink", className, style, ...rest }: TextProps) {
  const { textTransform: _ignoredTextTransform, ...rest_of_style } = textStyles[variant] as Record<
    string,
    unknown
  >;
  // RN expects `textTransform` as a style prop with limited values — kept off the
  // base preset object to preserve compatibility; we re-apply via style below.
  const presetStyle = rest_of_style as object;
  const upper = variant === "eyebrow";

  return (
    <RNText
      className={`${toneClass[tone]} ${className ?? ""}`.trim()}
      style={[
        // Basis zuerst, damit Preset (`hero` setzt `fontFamily.display`) und Aufrufer überschreiben.
        { fontFamily: fontFamily.sans },
        presetStyle,
        upper ? { textTransform: "uppercase" as const } : null,
        style,
      ]}
      {...rest}
    />
  );
}
