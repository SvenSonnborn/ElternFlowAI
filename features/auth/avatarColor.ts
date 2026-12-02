export const AVATAR_COLORS = [
  "#7DB6A8", // mint
  "#E8A56A", // orange
  "#A78BFA", // violet
  "#F47AA8", // pink
  "#5BB0E0", // blue
  "#C4B45D", // ochre
] as const;

/**
 * i18n key per chip, so a screen reader can tell the six swatches apart.
 *
 * The name is the accessible *label* ("Mint"); the screens pass "Farbe wählen"
 * as the `accessibilityHint` alongside it — what the control is, then what
 * activating it does.
 */
export const AVATAR_COLOR_NAMES: Record<(typeof AVATAR_COLORS)[number], string> = {
  "#7DB6A8": "color.mint",
  "#E8A56A": "color.orange",
  "#A78BFA": "color.violet",
  "#F47AA8": "color.pink",
  "#5BB0E0": "color.blue",
  "#C4B45D": "color.ochre",
};

/**
 * Splits by code point instead of UTF-16 unit.
 *
 * `.slice()` and `[0]` count units, so anything outside the BMP — an emoji, say
 * — gets cut in half and leaves a lone surrogate behind. That is not just an
 * ugly glyph: it is invalid UTF-8, and Postgres rejects it outright on the way
 * into `parents.short`.
 *
 * Grapheme clusters (ZWJ sequences, flags) still split here. `Intl.Segmenter`
 * would be the complete answer, but Hermes does not carry it dependably and an
 * initials field does not warrant that bet.
 */
function codePoints(value: string): string[] {
  return Array.from(value);
}

/**
 * Two initials from a name, uppercased.
 *
 * Every return runs through `capShort`, because `toUpperCase()` does not
 * preserve length: "ß" becomes "SS" and the ligature "ﬃ" becomes "FFI", so two
 * code points in can be four or six out. Capping earlier would not help — the
 * expansion happens at the uppercase. Onboarding writes this value straight into
 * `parents.short` via `create_family`, so the guard has to live here rather than
 * in `normalizeShort` alone.
 */
export function deriveShort(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) return "??";
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length === 0) return "??";
  if (words.length === 1) {
    // Länge eben auf 1 geprüft: `words[0]` existiert.
    const cp = codePoints(words[0]!);
    if (cp.length === 1) return capShort((words[0]! + words[0]!).toUpperCase());
    return capShort(cp.slice(0, 2).join("").toUpperCase());
  }
  // Mindestens zwei Wörter (0 und 1 oben ausgeschlossen), keins leer dank
  // `filter(Boolean)` — jedes hat also einen ersten Code Point.
  return capShort((codePoints(words[0]!)[0]! + codePoints(words[1]!)[0]!).toUpperCase());
}

/**
 * Longest family, parent or child name the client accepts.
 *
 * Mirrors the server constraints `families_name_length`, `parents_name_length`
 * and `children_name_length` (`supabase/migrations/20261126113717_datenbank_hygiene.sql`, section A),
 * which count code points via `char_length`. `TextInput.maxLength` counts UTF-16
 * units — never fewer than code points — so a client limit of 50 can never let
 * through a name the server rejects. The price: an emoji name can be shorter in
 * the client than the server would allow, never the other way round.
 */
export const NAME_MAX_LENGTH = 50;

/** Longest `short` the avatar chip renders without crowding. */
export const SHORT_MAX_LENGTH = 3;

/** Truncates to `SHORT_MAX_LENGTH` code points — see `codePoints`. */
export function capShort(input: string): string {
  return codePoints(input).slice(0, SHORT_MAX_LENGTH).join("");
}

/**
 * Turns whatever the user typed into the avatar chip's `short` into a value the
 * NOT NULL column will accept: trimmed, uppercased, at most three characters.
 *
 * An emptied field is not an error — it means "go back to the default", so it
 * falls through to `deriveShort(name)` rather than blocking the save.
 */
export function normalizeShort(input: string, name: string): string {
  const cleaned = capShort(input.trim().toUpperCase());
  return cleaned.length > 0 ? cleaned : deriveShort(name);
}
