import { describe, expect, test } from "bun:test";

import type { Ingredient } from "../types";

import { scanLactose, scanText } from "./classify";
import { hasLactoseIntolerance, lactoseHint } from "./lactose";

function ing(de: string, en?: string): Ingredient {
  return { amount: null, unit: null, name: en ? { de, en } : { de } };
}

const HINT = [
  "Milch",
  "Vollmilch 3,5 %",
  "Sahne",
  "Butter",
  "Crème fraîche",
  "Fetakäse",
  "Parmesan",
  "Laktose",
  "Milchzucker",
  "milk sugar",
  "cheese, lactose-free, milk sugar",
  // Ohne Pulver ist nicht ohne Laktose: Der Käse bringt sie mit.
  "Käse ohne Milchpulver",
  "whole milk",
  "laktosearme Milch",
  "glutenfreier Käse",
  "Milch, nicht laktosefrei",
  "Milch (keine laktosefreie)",
  "Milch, kein laktosefreies Produkt",
  "Butter, milk, not lactose free",
  "Milch oder laktosefreie Milch",
  "laktosefreie Milch und Sahne",
  "Butter mit laktosefreier Milch",
  "milk or lactose-free milk",
  "Milch, frei von Zusätzen",
  "Schokolade",
];

const NO_HINT = [
  "laktosefreie Milch",
  "laktosefreier Joghurt",
  "Milch, laktosefrei",
  "Sahne (laktosefrei)",
  "Käse ohne Laktose",
  "Käse ohne Milchzucker",
  "Käse frei von Milchzucker",
  "milchzuckerfreier Käse",
  "cheese without milk sugar",
  "gluten- und laktosefreier Käse",
  "Milch frei von Laktose",
  "lactose-free milk",
  "cream, lactose free",
  // Zwei Zutaten, kein "milk sugar": Das Trennzeichen steht dazwischen.
  "lactose-free milk, sugar",
  "lactose-free milk (sugar)",
  "lactose-free milk - sugar",
  "lactose-free milk\nsugar",
  // „milchfrei" räumt die Milch-Liste ab, nicht die Laktose-Liste.
  "milchfreier Käse",
  "vegane Sahne",
  "Schokolade, laktosefrei",
  "Hafermilch",
  "oat milk",
  "Reis",
  "",
];

describe("scanLactose", () => {
  test.each(HINT)("%s → Hinweis", (text) => expect(scanLactose(text)).toBe(true));
  test.each(NO_HINT)("%s → kein Hinweis", (text) => expect(scanLactose(text)).toBe(false));

  test("laktosefreie Milch: kein Hinweis, aber weiter ein Treffer für die Milch-Allergie", () => {
    expect(scanLactose("laktosefreie Milch")).toBe(false);
    expect(scanText("laktosefreie Milch")).toContain("milk");
  });
});

describe("ohne Milchzucker bleibt für die Milch-Allergie ein Treffer", () => {
  test.each(["Käse ohne Milchzucker", "milchzuckerfreier Käse", "cheese without milk sugar"])(
    "%s",
    (text) => expect(scanText(text)).toContain("milk"),
  );
});

describe("lactoseHint", () => {
  test("nennt die auslösende Zutat im Original", () => {
    const ingredients = [ing("Reis"), ing("Crème fraîche"), ing("Butter")];
    expect(lactoseHint(ingredients, true)).toBe("Crème fraîche");
  });

  test("nur eine Sprache sagt laktosefrei: der Hinweis bleibt", () => {
    expect(lactoseHint([ing("laktosefreie Milch", "milk")], true)).toBe("milk");
  });

  test("ohne Intoleranz kein Hinweis", () => {
    expect(lactoseHint([ing("Milch")], false)).toBeNull();
  });

  test("unbekannte Zutat: kein Hinweis", () => {
    expect(lactoseHint([ing("Quinoa")], true)).toBeNull();
  });
});

describe("hasLactoseIntolerance", () => {
  test("erkennt den Wert lactose bei irgendeinem Mitglied", () => {
    expect(hasLactoseIntolerance([{ intolerances: [] }, { intolerances: ["lactose"] }])).toBe(true);
  });

  test("null, fremde Werte und eine leere Familie zählen nicht", () => {
    expect(hasLactoseIntolerance([{ intolerances: null }, { intolerances: ["fructose"] }])).toBe(
      false,
    );
    expect(hasLactoseIntolerance([])).toBe(false);
  });
});
