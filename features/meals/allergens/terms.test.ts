import { expect, test } from "bun:test";

import { ALLERGEN_SPECS } from "./terms";

test("Schwach sind genau die Begriffe aus dem Entwurf", () => {
  const weak = Object.fromEntries(
    ALLERGEN_SPECS.map(
      (s) => [s.key, s.terms.filter((t) => t.weak).map((t) => t.text)] as const,
    ).filter(([, texts]) => texts.length > 0),
  );
  expect(weak).toEqual({
    gluten: ["knödel", "falafel"],
    eggs: ["paniert", "knödel"],
    peanuts: ["müsliriegel", "nussmus", "nusscreme"],
    milk: ["kuchen", "muffin"],
    nuts: ["müsli", "müesli"],
    celery: ["bratensoße", "bratensauce"],
    mustard: ["dressing", "curry", "wurst", "würstchen"],
    sesame: ["falafel"],
    sulphites: ["balsamico", "balsamic"],
  });
});
