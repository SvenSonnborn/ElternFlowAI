import { describe, expect, test } from "bun:test";

import type { Ingredient } from "../types";
import type { AllergenKey } from "./keys";

import {
  familyAllergyKind,
  isRecipeSafeForFamily,
  judgeRecipe,
  judgeWithAllergyState,
  matchedAllergens,
  needsWarning,
  type AllergySource,
  type JudgeableRecipe,
} from "./judge";
import { ALLERGEN_KEYS } from "./keys";

function ing(de: string): Ingredient {
  return { amount: null, unit: null, name: { de } };
}

const AT = "2026-08-14T08:40:06Z";

/** Ein Name, der selbst keinen Begriff trifft. */
const title = { de: "Kürbissuppe" };

const CARBONARA = {
  title,
  contains_allergens: ["egg", "milk", "wheat"],
  allergens_classified_at: AT,
  ingredients: [ing("Spaghetti"), ing("Eigelb"), ing("Pecorino")],
};

const UNDECLARED_CARBONARA = {
  title,
  contains_allergens: [],
  allergens_classified_at: null,
  ingredients: [ing("Spaghetti"), ing("Eigelb"), ing("Pecorino")],
};

const DECLARED_CLEAN = {
  title,
  contains_allergens: ["gluten"],
  allergens_classified_at: AT,
  ingredients: [ing("Reis"), ing("Karotte")],
};

const NOTHING_KNOWN = {
  title,
  contains_allergens: [],
  allergens_classified_at: null,
  ingredients: [ing("Karotte"), ing("Salz")],
};

const recipe = (over: Partial<JudgeableRecipe>): JudgeableRecipe => ({
  title,
  contains_allergens: [],
  allergens_classified_at: null,
  ingredients: [ing("Kürbis")],
  ...over,
});
const found = (r: JudgeableRecipe, keys: AllergenKey[]) => {
  const verdict = judgeRecipe(r, keys);
  return verdict.status === "found"
    ? verdict.findings.map((f) => `${f.key}:${f.level}`)
    : verdict.status;
};

describe("ein Fund pro Allergen", () => {
  test("ein deklariertes Allergen verdeckt die anderen nicht", () => {
    const r = recipe({
      contains_allergens: ["milk"],
      ingredients: [ing("Milch"), ing("Tahini")],
    });
    expect(found(r, ["sesame", "milk"])).toEqual(["milk:contains", "sesame:maybe"]);
  });

  test("Zutaten vorhanden: der Name allein ergibt höchstens check", () => {
    const r = recipe({
      title: { de: "Spaghetti Bolognese" },
      ingredients: [ing("glutenfreie Spaghetti")],
    });
    expect(found(r, ["gluten"])).toEqual(["gluten:check"]);
  });

  test("eine nur englisch benannte Zutat ist lesbar", () => {
    const r = recipe({
      title: { de: "Spaghetti Bolognese" },
      ingredients: [{ amount: null, unit: null, name: { de: "", en: "carrot" } }],
    });
    expect(found(r, ["gluten"])).toEqual(["gluten:check"]);
  });

  test.each([[[]], [[ing("")]], [[ing("  ")]]])(
    "ohne lesbare Zutaten zählt der Name voll",
    (ingredients) => {
      const r = recipe({ title: { de: "Spaghetti Bolognese" }, ingredients });
      expect(found(r, ["gluten", "celery"])).toEqual(["gluten:maybe", "celery:check"]);
    },
  );

  test("deklariert, Zutat und Name: ein Fund mit der höchsten Stufe", () => {
    const r = recipe({
      title: { de: "Milchreis" },
      contains_allergens: ["milk"],
      ingredients: [ing("Milch")],
    });
    expect(judgeRecipe(r, ["milk"])).toEqual({
      status: "found",
      findings: [{ key: "milk", level: "contains", evidence: "milk" }],
      alsoUnverified: false,
    });
  });

  test("gleiche Stufe aus Zutat und Name: die Zutat ist der Beleg", () => {
    const r = recipe({ title: { de: "Currysuppe" }, ingredients: [ing("Currypulver")] });
    expect(judgeRecipe(r, ["mustard"])).toEqual({
      status: "found",
      findings: [{ key: "mustard", level: "check", evidence: "Currypulver" }],
      alsoUnverified: true,
    });
  });

  test("nur Prüfhinweise: ein ungeprüftes Rezept bleibt als solches erkennbar", () => {
    const also = (over: Partial<JudgeableRecipe>) => {
      const v = judgeRecipe(recipe({ title: { de: "Nudelpfanne" }, ...over }), ["eggs", "peanuts"]);
      return v.status === "found" ? v.alsoUnverified : v.status;
    };
    expect(also({})).toBe(true);
    expect(also({ allergens_classified_at: AT })).toBe(false);
    // Ein unbekannter Code könnte das andere Allergen meinen, auch mit Zeitstempel.
    expect(also({ allergens_classified_at: AT, contains_allergens: ["sesam_de"] })).toBe(true);
    // Ab „Spuren möglich“ warnt das Rezept schon selbst.
    expect(also({ ingredients: [ing("Reis (kann Spuren von Erdnüssen enthalten)")] })).toBe(false);
  });

  test("sortiert nach Stufe, dann in der Reihenfolge der Keys", () => {
    const r = recipe({
      contains_allergens: ["milk"],
      ingredients: [
        ing("Currypulver"),
        ing("Tahini"),
        ing("Eigelb"),
        ing("Reis (kann Spuren von Soja enthalten)"),
      ],
    });
    expect(found(r, ["mustard", "sesame", "soy", "milk", "eggs"])).toEqual([
      "milk:contains",
      ...ALLERGEN_KEYS.filter((k) => k === "eggs" || k === "sesame").map((k) => `${k}:maybe`),
      "soy:traces",
      "mustard:check",
    ]);
  });

  test("needsWarning ab Spuren, nicht bei check", () => {
    const v = (text: string) => judgeRecipe(recipe({ ingredients: [ing(text)] }), ["mustard"]);
    expect(needsWarning(v("Reis (kann Spuren von Senf enthalten)"))).toBe(true);
    expect(needsWarning(v("Currypulver"))).toBe(false);
    expect(needsWarning(v("Reis"))).toBe(false);
  });
});

describe("judgeRecipe", () => {
  test("Familie ohne Allergien bekommt immer safe", () => {
    // Ohne diese Regel bekäme jede Familie ohne Eintrag überall `unverified`.
    expect(judgeRecipe(NOTHING_KNOWN, [])).toEqual({ status: "safe" });
    expect(judgeRecipe(CARBONARA, [])).toEqual({ status: "safe" });
  });

  test("deklarierter Treffer ergibt contains", () => {
    expect(judgeRecipe(CARBONARA, ["eggs"])).toEqual({
      status: "found",
      findings: [{ key: "eggs", level: "contains", evidence: "egg" }],
      alsoUnverified: false,
    });
  });

  test("Rezept-Code wird auf den Familien-Key gemappt", () => {
    // `egg` ≠ `eggs`, `wheat` ≠ `gluten` — ohne Mapping schlüge der Filter
    // still fehl und ein eiallergisches Kind bekäme Ei-Rezepte.
    expect(found(CARBONARA, ["gluten"])).toEqual(["gluten:contains"]);
  });

  test("nur heuristischer Treffer ergibt maybe mit der Zutat als Beleg", () => {
    expect(judgeRecipe(UNDECLARED_CARBONARA, ["eggs"])).toEqual({
      status: "found",
      findings: [{ key: "eggs", level: "maybe", evidence: "Eigelb" }],
      alsoUnverified: false,
    });
  });

  test("deklarierter Treffer schlägt heuristischen", () => {
    expect(found(CARBONARA, ["eggs", "milk"])).toEqual(["eggs:contains", "milk:contains"]);
  });

  test("kein Treffer bei klassifiziertem Rezept ergibt safe", () => {
    expect(judgeRecipe(DECLARED_CLEAN, ["eggs"])).toEqual({ status: "safe" });
  });

  test("kein Treffer ohne Zeitstempel ergibt unverified, nicht safe", () => {
    // Der Kern des Modells: die Heuristik kann Anwesenheit belegen, niemals
    // Abwesenheit. Ein ungeprüftes Rezept wird nie zu Grün.
    expect(judgeRecipe(NOTHING_KNOWN, ["eggs"])).toEqual({ status: "unverified" });
  });

  test("ein unbekannter Deklarations-Code verhindert safe", () => {
    // Ein Code aus einem fremden Vokabular könnte genau das gesuchte Allergen
    // benennen. Ihn als Entwarnung zu lesen wäre derselbe stille False
    // Negative, gegen den dieses Modul überhaupt gebaut ist.
    expect(
      judgeRecipe(
        { title, contains_allergens: ["sesam_de"], allergens_classified_at: AT, ingredients: [] },
        ["sesame"],
      ),
    ).toEqual({ status: "unverified" });
  });

  test("ein unbekannter Code neben einem bekannten verhindert safe ebenfalls", () => {
    expect(
      judgeRecipe(
        {
          title,
          contains_allergens: ["wheat", "sesam_de"],
          allergens_classified_at: AT,
          ingredients: [],
        },
        ["eggs"],
      ),
    ).toEqual({ status: "unverified" });
  });

  test("ein mehrdeutiger Deklarations-Code trifft beide Gruppen", () => {
    // Vor dem Fix ergab das `safe`: `shellfish` war nur `crustaceans`
    // zugeordnet, galt damit als bekannt und ging an `molluscs` vorbei.
    const shellfishDish = {
      title,
      contains_allergens: ["shellfish"],
      allergens_classified_at: AT,
      ingredients: [],
    };
    expect(found(shellfishDish, ["molluscs"])).toEqual(["molluscs:contains"]);
    expect(found(shellfishDish, ["crustaceans"])).toEqual(["crustaceans:contains"]);
  });

  test("null in contains_allergens mit Zeitstempel ist ein klassifiziertes Rezept ohne deklariertes Allergen", () => {
    expect(
      judgeRecipe({ ...NOTHING_KNOWN, contains_allergens: null, allergens_classified_at: AT }, [
        "eggs",
      ]),
    ).toEqual({ status: "safe" });
  });

  test("meldet nur Keys, die die Familie betreffen", () => {
    expect(found(CARBONARA, ["eggs"])).toEqual(["eggs:contains"]);
  });
});

describe("judgeRecipe und allergens_classified_at", () => {
  const r = (codes: string[], at: string | null, names: string[] = []) => ({
    title,
    contains_allergens: codes,
    allergens_classified_at: at,
    ingredients: names.map((n) => ing(n)),
  });

  test("leeres Array mit Zeitstempel ist geprüft ohne Fund → safe", () => {
    expect(judgeRecipe(r([], AT), ["eggs"])).toEqual({ status: "safe" });
  });

  test("leeres Array ohne Zeitstempel → unverified", () => {
    expect(judgeRecipe(r([], null), ["eggs"])).toEqual({ status: "unverified" });
  });

  test("'none' ist ein unbekannter Code → unverified, auch mit Zeitstempel", () => {
    expect(judgeRecipe(r(["none"], AT), ["eggs"])).toEqual({ status: "unverified" });
  });

  test("bekannte Codes ohne Zeitstempel → unverified", () => {
    expect(judgeRecipe(r(["wheat"], null), ["eggs"])).toEqual({ status: "unverified" });
  });

  test("deklarierter Treffer ohne Zeitstempel → contains", () => {
    expect(found(r(["egg"], null), ["eggs"])).toEqual(["eggs:contains"]);
  });

  test("fehlt das Feld ganz (Schema ohne Spalte) → unverified, nie safe", () => {
    const noColumn = { title, contains_allergens: [], ingredients: [] } as unknown as Parameters<
      typeof judgeRecipe
    >[0];
    expect(judgeRecipe(noColumn, ["eggs"])).toEqual({ status: "unverified" });
  });

  test("Zutaten-Treffer mit Zeitstempel → maybe", () => {
    expect(found(r([], AT, ["Eigelb"]), ["eggs"])).toEqual(["eggs:maybe"]);
  });
});

describe("isRecipeSafeForFamily", () => {
  test("nur status safe gilt als sicher", () => {
    expect(isRecipeSafeForFamily(DECLARED_CLEAN, ["eggs"])).toBe(true);
    expect(isRecipeSafeForFamily(CARBONARA, ["eggs"])).toBe(false);
    expect(isRecipeSafeForFamily(UNDECLARED_CARBONARA, ["eggs"])).toBe(false);
    expect(isRecipeSafeForFamily(NOTHING_KNOWN, ["eggs"])).toBe(false);
  });
});

describe("familyAllergyKind", () => {
  function src(o: Partial<AllergySource> = {}): AllergySource {
    return { data: [], error: null, isFetching: false, ...o };
  }
  const idle = { data: undefined };
  const fetching = { data: undefined, isFetching: true };

  test("Fehler gewinnt, auch mit alten Daten", () => {
    expect(familyAllergyKind([src({ error: new Error("x") }), src(), src()])).toBe("unknown");
  });

  test("Fehler gewinnt, auch wenn eine andere lädt", () => {
    expect(familyAllergyKind([src({ error: new Error("x") }), src(fetching), src()])).toBe(
      "unknown",
    );
  });

  test("null zählt als Daten", () => {
    expect(familyAllergyKind([src({ data: null }), src(), src()])).toBe("known");
  });

  test("Hintergrund-Refetch mit Daten bleibt bekannt", () => {
    expect(familyAllergyKind([src({ isFetching: true }), src(), src()])).toBe("known");
  });

  test("Kette: Elternteil da, Kinder/Eltern laden", () => {
    expect(
      familyAllergyKind([src({ data: { family_id: "f" } }), src(fetching), src(fetching)]),
    ).toBe("loading");
  });

  test("Elternteil lädt, Kinder/Eltern deaktiviert", () => {
    expect(familyAllergyKind([src(fetching), src(idle), src(idle)])).toBe("loading");
  });

  test("Pausiert/deaktiviert ohne Daten", () => {
    expect(familyAllergyKind([src(), src(idle), src()])).toBe("unknown");
  });

  test("Elternteil null, Rest deaktiviert", () => {
    expect(familyAllergyKind([src({ data: null }), src(idle), src(idle)])).toBe("unknown");
  });
});

describe("judgeWithAllergyState", () => {
  test("known urteilt wie judgeRecipe", () => {
    const known = { kind: "known", keys: ["eggs"] } as const;

    expect(judgeWithAllergyState(CARBONARA, known)).toEqual(judgeRecipe(CARBONARA, ["eggs"]));
    expect(judgeWithAllergyState(CARBONARA, known).status).toBe("found");
    expect(judgeWithAllergyState(DECLARED_CLEAN, known).status).toBe("safe");
  });

  test("known ohne Allergien ist ein ehrliches safe", () => {
    expect(judgeWithAllergyState(CARBONARA, { kind: "known", keys: [] })).toEqual({
      status: "safe",
    });
  });

  test("loading sagt 'Allergene unbekannt' statt 'safe'", () => {
    expect(judgeWithAllergyState(CARBONARA, { kind: "loading" })).toEqual({ status: "unverified" });
    expect(judgeWithAllergyState(DECLARED_CLEAN, { kind: "loading" })).toEqual({
      status: "unverified",
    });
  });

  test("unknown sagt 'Allergene unbekannt' statt 'safe'", () => {
    expect(judgeWithAllergyState(DECLARED_CLEAN, { kind: "unknown" })).toEqual({
      status: "unverified",
    });
  });
});

describe("matchedAllergens", () => {
  test("liefert die betroffenen Keys, dedupliziert und sortiert", () => {
    expect(matchedAllergens(CARBONARA, ["milk", "eggs"])).toEqual(["eggs", "milk"]);
  });

  test("liefert für ein sicheres Rezept nichts", () => {
    expect(matchedAllergens(DECLARED_CLEAN, ["eggs"])).toEqual([]);
  });
});
