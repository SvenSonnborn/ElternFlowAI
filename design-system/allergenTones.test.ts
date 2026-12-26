import { describe, expect, test } from "bun:test";

import { contrast } from "@/testing/wcag";

import { darkTheme, lightTheme, type Theme } from "./themes";

const levels = ["allergenContains", "allergenMaybe", "allergenTraces", "allergenCheck"] as const;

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
