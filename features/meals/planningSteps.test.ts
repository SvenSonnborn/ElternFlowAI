import { describe, expect, test } from "bun:test";

import type { AllergenFinding, JudgeableRecipe } from "./allergens";
import type { MealPlanEntryWithRecipe } from "./types";

import { allergyCheck, planningSteps, type AllergyCheck } from "./planningSteps";

const milkHit: AllergenFinding = { key: "milk", level: "contains", evidence: "milk" };
const occupant = { id: "e-1", recipe_id: "r-1" } as MealPlanEntryWithRecipe;

const milkRecipe: JudgeableRecipe = {
  title: { de: "Kürbissuppe" },
  contains_allergens: ["milk"],
  allergens_classified_at: null,
  ingredients: [],
};
const butterRecipe: JudgeableRecipe = {
  title: { de: "Kürbissuppe" },
  contains_allergens: null,
  allergens_classified_at: null,
  ingredients: [{ amount: null, unit: null, name: { de: "Butter", en: "Butter" } }],
};
const bareRecipe: JudgeableRecipe = {
  title: { de: "Kürbissuppe" },
  contains_allergens: null,
  allergens_classified_at: null,
  ingredients: [],
};

describe("allergyCheck", () => {
  test("Laden hat Vorrang", () => {
    expect(allergyCheck(milkRecipe, { kind: "loading" })).toEqual({
      kind: "loading",
    });
  });

  test("unbekannte Allergien ergeben unknown", () => {
    expect(allergyCheck(milkRecipe, { kind: "unknown" })).toEqual({ kind: "unknown" });
  });

  test("nennt jeden Fund ab Spuren, check bleibt draußen", () => {
    const recipe: JudgeableRecipe = {
      ...milkRecipe,
      ingredients: ["Tahini", "Currypulver"].map((de) => ({
        amount: null,
        unit: null,
        name: { de },
      })),
    };
    expect(allergyCheck(recipe, { kind: "known", keys: ["milk", "sesame", "mustard"] })).toEqual({
      kind: "hits",
      findings: [milkHit, { key: "sesame", level: "maybe", evidence: "Tahini" }],
    });
  });

  test("Zutaten-Treffer ergibt maybe", () => {
    const check = allergyCheck(butterRecipe, { kind: "known", keys: ["milk"] });
    expect(check).toMatchObject({ kind: "hits", findings: [{ key: "milk", level: "maybe" }] });
  });

  test("nur check fragt nicht nach", () => {
    const curry: JudgeableRecipe = {
      ...bareRecipe,
      ingredients: [{ amount: null, unit: null, name: { de: "Currypulver" } }],
    };
    expect(allergyCheck(curry, { kind: "known", keys: ["mustard"] })).toEqual({ kind: "ok" });
  });

  test("unverified ergibt ok", () => {
    expect(allergyCheck(bareRecipe, { kind: "known", keys: ["milk"] })).toEqual({
      kind: "ok",
    });
  });

  test("safe ergibt ok", () => {
    expect(allergyCheck(milkRecipe, { kind: "known", keys: [] })).toEqual({
      kind: "ok",
    });
  });
});

describe("planningSteps", () => {
  const hits: AllergyCheck = { kind: "hits", findings: [milkHit] };

  test("Treffer plus Belegung: erst Allergie, dann Ersetzen", () => {
    expect(planningSteps({ allergy: hits, occupant, intent: "plan" })).toEqual([
      { kind: "confirmAllergy", findings: [milkHit] },
      { kind: "confirmReplace", current: occupant },
    ]);
  });

  test("ok und leer ergibt keine Frage", () => {
    expect(planningSteps({ allergy: { kind: "ok" }, occupant: null, intent: "plan" })).toEqual([]);
  });

  test("unknown ergibt den eigenen Hinweis", () => {
    expect(planningSteps({ allergy: { kind: "unknown" }, occupant: null, intent: "plan" })).toEqual(
      [{ kind: "confirmAllergyUnknown" }],
    );
  });

  test("bewusstes Ersetzen fragt nicht nach dem Ersetzen", () => {
    expect(planningSteps({ allergy: { kind: "ok" }, occupant, intent: "replace" })).toEqual([]);
  });

  test("bewusstes Ersetzen mit Treffer: nur der Allergie-Hinweis", () => {
    expect(planningSteps({ allergy: hits, occupant, intent: "replace" })).toEqual([
      { kind: "confirmAllergy", findings: [milkHit] },
    ]);
  });
});
