import { describe, expect, test } from "bun:test";

import { darkTheme, lightTheme, type Theme } from "./themes";

const levels = ["allergenContains", "allergenMaybe", "allergenTraces", "allergenCheck"] as const;

/** Relative Luminanz einer `#RRGGBB`-Farbe nach WCAG 2.2. */
function luminance(hex: string): number {
  expect(hex).toMatch(/^#[0-9a-f]{6}$/i);
  const channel = (start: number) => {
    const c = parseInt(hex.slice(start, start + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  // Invariante: zwei Eingaben, also zwei Werte.
  return (high! + 0.05) / (low! + 0.05);
}

const themes: [string, Theme][] = [
  ["hell", lightTheme],
  ["dunkel", darkTheme],
];

describe.each(themes)("Allergen-Töne (%s)", (_name, theme) => {
  test.each(levels)("%s: Titel auf Fläche erreicht 4,5:1", (level) => {
    expect(contrast(theme[level], theme[`${level}Soft`])).toBeGreaterThanOrEqual(4.5);
  });

  test.each(levels)("%s: zweite Zeile (ink) auf Fläche erreicht 4,5:1", (level) => {
    expect(contrast(theme.ink, theme[`${level}Soft`])).toBeGreaterThanOrEqual(4.5);
  });
});

// Die Werte stehen doppelt: themes.ts (Laufzeit) und global.css (Kaltstart).
test("global.css führt dieselben Werte wie themes.ts", async () => {
  const css = await Bun.file(new URL("../global.css", import.meta.url)).text();
  const [root = "", dark = ""] = css.split(":root.dark,");

  for (const [block, theme] of [
    [root, lightTheme],
    [dark, darkTheme],
  ] as const) {
    for (const level of levels) {
      const name = `--${level.replace(/[A-Z]/, (c) => `-${c.toLowerCase()}`)}`;
      expect(block).toContain(`${name}: ${theme[level].toLowerCase()};`);
      expect(block).toContain(`${name}-soft: ${theme[`${level}Soft`].toLowerCase()};`);
    }
  }
});
