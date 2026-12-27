import { describe, expect, test } from "bun:test";

import { contrast } from "@/testing/wcag";

import { darkTheme, lightTheme } from "./themes";

// Nur Flächen, auf denen der Ton als Text steht. `bgRaised` fehlt: Dort trägt
// keiner der beiden Text, und beide lägen darauf unter 4,5:1.
const surfaces = {
  primaryStrong: ["bg", "card", "cardSubtle", "primarySoft"],
  accentStrong: ["bg", "card", "cardSubtle", "accentSoft", "warningSoft"],
} as const;

describe.each(["primaryStrong", "accentStrong"] as const)("%s im hellen Design", (tone) => {
  test.each([...surfaces[tone]])("Text auf %s erreicht 4,5:1 (WCAG 1.4.3)", (surface) => {
    expect(contrast(lightTheme[tone], lightTheme[surface])).toBeGreaterThanOrEqual(4.5);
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
    expect(block).toContain(`--primary-strong: ${theme.primaryStrong.toLowerCase()};`);
    expect(block).toContain(`--accent-strong: ${theme.accentStrong.toLowerCase()};`);
  }
});
