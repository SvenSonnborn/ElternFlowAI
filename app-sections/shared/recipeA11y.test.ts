import type { TFunction } from "i18next";

import { describe, expect, test } from "bun:test";
import { createInstance } from "i18next";

import type { AllergenFinding, RecipeAllergenVerdict } from "@/features/meals";

import de from "@/features/i18n/locales/de.json";

import { recipeA11yLabel } from "./recipeA11y";

/**
 * Ein `t`, das Schlüssel und Platzhalter sichtbar macht. Die Tests prüfen
 * damit, welcher Copy-Key gewählt wurde — nicht, wie er übersetzt ist. Der
 * Wortlaut gehört dem Designer und darf sich ändern, ohne diese Tests zu
 * brechen.
 */
const t = ((key: string, options?: Record<string, string>) =>
  options
    ? `${key}(${Object.entries(options)
        .map(([name, value]) => `${name}=${value}`)
        .join("|")})`
    : key) as unknown as TFunction;

function finding(key: AllergenFinding["key"], level: AllergenFinding["level"]): AllergenFinding {
  return { key, level, evidence: key };
}

const TITLE = "Kürbis-Risotto";

describe("recipeA11yLabel", () => {
  test("laesst ein sicheres Rezept beim blossen Titel", () => {
    expect(recipeA11yLabel(t, TITLE, { status: "safe" })).toBe(TITLE);
  });

  test("benennt ein ungeprueftes Rezept als solches", () => {
    expect(recipeA11yLabel(t, TITLE, { status: "unverified" })).toBe(
      `meals.a11y.unverifiedRecipe(title=${TITLE})`,
    );
  });

  test("nennt jede Stufe mit ihren Allergenen, nicht „+n“", () => {
    const verdict: RecipeAllergenVerdict = {
      status: "found",
      findings: [finding("milk", "maybe"), finding("eggs", "maybe"), finding("soy", "traces")],
      alsoUnverified: false,
    };

    expect(recipeA11yLabel(t, TITLE, verdict)).toBe(
      `meals.a11y.recipeWithLevels(title=${TITLE}|levels=` +
        "meals.allergen.title.maybe(list=onb.s4.allergies.milk, onb.s4.allergies.eggs). " +
        "meals.allergen.title.traces(list=onb.s4.allergies.soy))",
    );
  });

  test("sagt neben einem Prüfhinweis an, dass das Rezept ungeprüft ist", () => {
    const verdict: RecipeAllergenVerdict = {
      status: "found",
      findings: [finding("eggs", "check")],
      alsoUnverified: true,
    };

    expect(recipeA11yLabel(t, TITLE, verdict)).toBe(
      `meals.a11y.recipeWithLevels(title=${TITLE}|levels=` +
        "meals.allergen.title.check(list=onb.s4.allergies.eggs). meals.allergen.unverified)",
    );
  });

  test("liest mit dem deutschen Katalog als ein Satz je Stufe", async () => {
    const real = await createInstance().init({
      lng: "de",
      resources: { de: { translation: de } },
      interpolation: { escapeValue: false },
    });
    const verdict: RecipeAllergenVerdict = {
      status: "found",
      findings: [finding("milk", "contains"), finding("mustard", "check")],
      alsoUnverified: false,
    };

    expect(recipeA11yLabel(real, "Kürbiscurry", verdict)).toBe(
      "Kürbiscurry — Enthalten: Milch. Rezeptur prüfen: Senf",
    );
  });
});
