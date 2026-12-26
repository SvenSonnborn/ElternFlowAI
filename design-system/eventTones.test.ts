import { describe, expect, test } from "bun:test";

import { eventColorFor } from "@/features/calendar/palette";
import { blend, colorDistance, contrast } from "@/testing/wcag";

import { darkTheme, lightTheme, type Theme } from "./themes";

const slugs = ["arzt", "schule", "sport", "family", "meal"];
const pairs = slugs.flatMap((a, i) => slugs.slice(i + 1).map((b): [string, string] => [a, b]));

const themes: [string, Theme][] = [
  ["hell", lightTheme],
  ["dunkel", darkTheme],
];

describe.each(themes)("Farben der Termintypen (%s)", (_name, theme) => {
  const color = (slug: string) => eventColorFor(slug, "primary", theme);
  // Pillen und Symbolflächen legen die Typfarbe mit 15 % (`26`) auf die Karte.
  const tint = (slug: string) => blend(color(slug), theme.card, 0x26 / 0xff);

  test.each(slugs)("%s: Punkt, Balken und Symbol erreichen 3:1 (WCAG 1.4.11)", (slug) => {
    expect(contrast(color(slug), theme.card)).toBeGreaterThanOrEqual(3);
    expect(contrast(color(slug), tint(slug))).toBeGreaterThanOrEqual(3);
  });

  test.each(slugs)("%s: Text auf der getönten Fläche erreicht 4,5:1 (WCAG 1.4.3)", (slug) => {
    expect(contrast(theme.ink, tint(slug))).toBeGreaterThanOrEqual(4.5);
  });

  // 15 und 8 sind keine WCAG-Werte: WCAG kennt keine Schwelle für zwei Farben
  // untereinander. Darunter verwechselt man kleine Punkte.
  test.each(pairs)("%s und %s sind auseinanderzuhalten", (a, b) => {
    expect(colorDistance(color(a), color(b))).toBeGreaterThanOrEqual(15);
    expect(colorDistance(color(a), color(b), "protan")).toBeGreaterThanOrEqual(8);
    expect(colorDistance(color(a), color(b), "deutan")).toBeGreaterThanOrEqual(8);
  });
});
