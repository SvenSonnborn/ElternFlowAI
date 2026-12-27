import { expect, test } from "bun:test";

import { contrast } from "@/testing/wcag";

import { darkTheme, lightTheme, type Theme } from "./themes";

// Nur Flächen, auf denen der Ton als Text steht. Türkis und Orange fehlen auf
// `bgRaised`: Dort trägt keiner der beiden Text, und beide lägen unter 4,5:1.
const surfaces = {
  inkSecondary: [
    "bg",
    "bgRaised",
    "card",
    "cardSubtle",
    "primarySoft",
    "warningSoft",
    "successSoft",
  ],
  inkTertiary: ["bg", "bgRaised", "card", "cardSubtle", "primarySoft", "warningSoft"],
  primaryStrong: ["bg", "card", "cardSubtle", "primarySoft"],
  accentStrong: ["bg", "card", "cardSubtle", "accentSoft", "warningSoft"],
  success: ["card", "successSoft"],
  warning: ["warningSoft"],
  danger: ["bg", "card", "cardSubtle", "dangerSoft"],
} satisfies Partial<Record<keyof Theme, (keyof Theme)[]>>;

const pairs = Object.entries(surfaces).flatMap(([tone, on]) =>
  on.map((surface) => [tone, surface] as [keyof Theme, keyof Theme]),
);

test.each(pairs)("hell: %s auf %s erreicht 4,5:1 (WCAG 1.4.3)", (tone, surface) => {
  expect(contrast(lightTheme[tone], lightTheme[surface])).toBeGreaterThanOrEqual(4.5);
});

// Die Werte stehen doppelt: themes.ts (Laufzeit) und global.css (Kaltstart).
test("global.css führt dieselben Werte wie themes.ts", async () => {
  const css = await Bun.file(new URL("../global.css", import.meta.url)).text();
  const [root = "", dark = ""] = css.split(":root.dark,");

  for (const [block, theme] of [
    [root, lightTheme],
    [dark, darkTheme],
  ] as const) {
    for (const tone of Object.keys(surfaces) as (keyof typeof surfaces)[]) {
      const name = tone.replace(/[A-Z]/, (c) => `-${c.toLowerCase()}`);
      expect(block).toContain(`--${name}: ${theme[tone].toLowerCase()};`);
    }
  }
});
