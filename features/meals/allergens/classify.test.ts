import { describe, expect, test } from "bun:test";

import type { Ingredient } from "../types";
import type { AllergenKey } from "./keys";

import {
  scanIngredients,
  scanLactose,
  scanLevels,
  scanText,
  scanTitle,
  PART_OF_MARK,
  TRACE_MARK,
} from "./classify";
import { ALLERGEN_KEYS } from "./keys";
import { ALLERGEN_SPECS, FOLDED_SPECS, keysForDeclaredCode } from "./terms";

function ing(de: string, en?: string): Ingredient {
  return { amount: null, unit: null, name: en ? { de, en } : { de } };
}

// Explizit getypt statt inline: `test.each` mit einem gemischten Array-Literal
// leitet sonst `string | string[]` für beide Parameter ab und der Typecheck
// bricht am `scanText(text)`-Aufruf.
const GOLDEN: [string, string[]][] = [
  ["Spaghetti", ["gluten"]],
  ["Gluten", ["gluten"]],
  ["Haferflocken", ["gluten"]],
  ["Eigelb", ["eggs"]],
  ["Pecorino", ["milk"]],
  ["Erdnüsse", ["peanuts"]],
  ["Fischsauce", ["fish"]],
  ["Sojasauce", ["gluten", "soy"]],
  ["Sesamöl", ["sesame"]],
  ["Sellerieknolle", ["celery"]],
  ["Dijon-Senf", ["mustard"]],
  ["Garnelen", ["crustaceans"]],
  ["Jakobsmuscheln", ["molluscs"]],
  ["Lupinenmehl", ["lupin"]],
  ["Haselnusskerne", ["nuts"]],
];

const FALSE_FRIENDS: [string, string][] = [
  ["Reis", "eggs"],
  ["Weizen", "eggs"],
  ["Buchweizenmehl", "gluten"],
  ["Reisnudeln", "gluten"],
  ["Schweinefleisch", "sulphites"],
  ["Kokosnuss", "nuts"],
  ["Muskatnuss", "nuts"],
  // `oats` steckt als Substring in "goats" — daher `word`-Modus.
  ["Goats cheese", "gluten"],
  ["mehligkochende Kartoffeln", "gluten"],
  ["Kartoffelmehl", "gluten"],
  ["Reis-Mehl", "gluten"],
  ["Butterschmalz", "gluten"],
  ["Reiswaffeln", "gluten"],
  ["Reisnudel", "gluten"],
  ["Maistortilla", "gluten"],
  ["Semmelstoppelpilz", "gluten"],
  ["toasted sesame", "gluten"],
  ["Tamarinde", "soy"],
  ["Annatto", "soy"],
  ["Mokarahonig", "soy"],
  ["Hühnereintopf", "eggs"],
  ["Enteneintopf", "eggs"],
  ["Fleischereiprodukte", "eggs"],
  ["Leindotteröl", "eggs"],
  ["grob gebrochener Pfeffer", "fish"],
  ["Thai-Curry", "fish"],
  ["shellfish", "fish"],
  ["Erdnüsse", "nuts"],
  ["Kokosnüsse", "nuts"],
  ["Muskatnüsse", "nuts"],
  ["Zimtschnecke", "molluscs"],
  ["Krakauer", "molluscs"],
  ["klassische Gemüsebrühe", "milk"],
  ["Classic Ketchup", "milk"],
  ["Paniermehl", "milk"],
  ["ungeschwefelte Aprikosen", "sulphites"],
  ["Zwiebelwürfelchen", "fish"],
  ["Kartoffelchen", "fish"],
  ["Feta, zerbröselt", "gluten"],
  ["Schnitzel, unpaniert", "gluten"],
  ["corn tortillas", "gluten"],
  ["Kartoffel-Mehl", "gluten"],
  ["pine nuts", "nuts"],
  ["Sesamkrokant", "nuts"],
  ["Salbeipulver", "eggs"],
  ["Breipulver", "eggs"],
  ["Aprikosen, nicht geschwefelt", "sulphites"],
  ["Vanillepuddingpulver", "milk"],
  ["Haselnussmus", "peanuts"],
  ["Käsefondue", "celery"],
  ["Fondant", "celery"],
  ["Lebkuchengewürz", "nuts"],
  ["Reiswaffeln", "eggs"],
  ["Kuchengewürz", "eggs"],
  ["Reiswaffeln", "milk"],
  ["Tomaten abbrühen", "celery"],
  ["Mandeln überbrühen", "celery"],
  ["Teig aufbrühen", "celery"],
  ["L-Tyrosine", "sulphites"],
];

const NEGATED: [string, string][] = [
  ["glutenfreies Mehl", "gluten"],
  ["gluten free flour", "gluten"],
  ["Sojaersatz", "soy"],
  ["ohne Ei", "eggs"],
  ["vegane Sahne", "milk"],
  ["milchfreie Schokolade", "milk"],
];

describe("scanText — Golden-Corpus", () => {
  test.each(GOLDEN)("%s → %j", (text, expected) => {
    // `actual` verbreitert auf `string[]`: `toEqual` verlangt sonst
    // `AllergenKey[]`, und die Erwartungswerte oben sind bewusst rohe Strings.
    const actual: string[] = scanText(text);
    expect(actual.sort()).toEqual([...expected].sort());
  });
});

describe("scanText — falsche Freunde", () => {
  test.each(FALSE_FRIENDS)("%s trifft nicht %s", (text, forbidden) => {
    expect(scanText(text)).not.toContain(forbidden);
  });

  test("Erdnussbutter ist peanuts, nicht nuts", () => {
    const keys = scanText("Erdnussbutter");
    expect(keys).toContain("peanuts");
    expect(keys).not.toContain("nuts");
  });

  test("Mandelmehl ist nuts, nicht gluten", () => {
    const keys = scanText("Mandelmehl");
    expect(keys).toContain("nuts");
    expect(keys).not.toContain("gluten");
  });
});

describe("scanText — Negation", () => {
  test.each(NEGATED)("%s trifft nicht %s", (text, forbidden) => {
    expect(scanText(text)).not.toContain(forbidden);
  });

  test("laktosefreie Milch bleibt milk", () => {
    // Laktosefrei heißt gespaltener Milchzucker, nicht entferntes Milcheiweiß.
    // Ein milchallergisches Kind kann das nicht essen. Der Guard wirkt pro
    // Vorkommen: `laktose` wird negiert, `milch` bleibt stehen.
    expect(scanText("laktosefreie Milch")).toContain("milk");
  });

  test("veganer Käse mit Cashews bleibt nuts", () => {
    const keys = scanText("veganer Käse mit Cashews");
    expect(keys).not.toContain("milk");
    expect(keys).toContain("nuts");
  });

  test("Mandelmilch ist nuts, nicht milk", () => {
    expect(scanText("Mandelmilch")).toEqual(["nuts"]);
  });

  test("ein Wort, das nur mit einem Negationswort beginnt, negiert nicht", () => {
    // "frei" als Präfix von "Freilandhaltung" ist keine Negation. Ohne
    // vollständigen Token-Vergleich verschluckte der Guard hier den
    // Ei-Treffer — ein plausibler Zutatentext, der ein Allergen verliert.
    expect(scanText("Eier, Freilandhaltung")).toContain("eggs");
    expect(scanText("Ei Freilandhaltung")).toContain("eggs");
  });

  test("gebeugte Negationsformen greifen weiterhin", () => {
    expect(scanText("glutenfreier Teig")).not.toContain("gluten");
    expect(scanText("glutenfreies Mehl")).not.toContain("gluten");
    expect(scanText("laktosefreier Joghurt")).toContain("milk");
  });
});

describe("scanText — Milchprodukte", () => {
  test.each([
    "Crème fraîche",
    "Creme fraiche",
    "Sauerrahm",
    "Feta",
    "Gouda",
    "Emmentaler",
    "Camembert",
    "Halloumi",
    "Kefir",
    "Skyr",
    "Vanille-Eiscreme",
    "Cheddar",
    "Gorgonzola",
    "Roquefort",
    "Gruyère",
    "Edamer",
    "Emmental",
    "Raclette",
    "Burrata",
    "Brie",
    "Yoghurt",
    "Jogurt",
    "Topfen",
    "Schlagobers",
    "Crème double",
  ])("%s meldet milk", (text) => expect(scanText(text)).toContain("milk"));

  // `brie` steckt in „Briefchen", daher `word`; `edam` läge in „Edamame".
  test.each(["1 Briefchen Safran", "Edamame"])("%s meldet kein milk", (text) =>
    expect(scanText(text)).not.toContain("milk"),
  );
});

describe("scanText — Alltagszutaten", () => {
  const EVERYDAY: [string, AllergenKey][] = [
    ["Mehl", "gluten"],
    ["Weißmehl", "gluten"],
    ["Brötchen", "gluten"],
    ["Toast", "gluten"],
    ["Spätzle", "gluten"],
    ["Semmelbrösel", "gluten"],
    ["Blätterteig", "gluten"],
    ["Hefeteig", "gluten"],
    ["Vermicelli", "gluten"],
    ["Grünkern", "gluten"],
    ["Emmer", "gluten"],
    ["Cous Cous", "gluten"],
    ["Malzextrakt", "gluten"],
    ["Sojasauce", "gluten"],
    ["Panko", "gluten"],
    ["Kuskus", "gluten"],
    ["oat flakes", "gluten"],
    ["Stilton", "milk"],
    ["Asiago", "milk"],
    ["Speiseeis", "milk"],
    ["weiße Schokolade", "milk"],
    ["Béchamelsauce", "milk"],
    ["Ayran", "milk"],
    ["Kasein", "milk"],
    ["Tzatziki", "milk"],
    ["Mangolassi", "milk"],
    ["Nüsse", "nuts"],
    ["Walnüsse", "nuts"],
    ["Haselnüsse", "nuts"],
    ["Paranüsse", "nuts"],
    ["Marzipan", "nuts"],
    ["Nougat", "nuts"],
    ["mixed nuts", "nuts"],
    ["Studentenfutter", "nuts"],
    ["Nugat", "nuts"],
    ["Forelle", "fish"],
    ["Forellenfilet", "fish"],
    ["Dorsch", "fish"],
    ["Hecht", "fish"],
    ["Sardinen", "fish"],
    ["Matjes", "fish"],
    ["Makrele", "fish"],
    ["Räucheraal", "fish"],
    ["weißer Thun", "fish"],
    ["fish sauce", "fish"],
    ["Wels", "fish"],
    ["Eiklar", "eggs"],
    ["Vollei", "eggs"],
    ["Hühnereier", "eggs"],
    ["Rührei", "eggs"],
    ["Remoulade", "eggs"],
    ["Spätzle", "eggs"],
    ["Eischnee", "eggs"],
    ["Löffelbiskuits", "eggs"],
    ["Mayo", "eggs"],
    ["Crevetten", "crustaceans"],
    ["Languste", "crustaceans"],
    ["Schalentiere", "crustaceans"],
    ["Meeresfrüchte", "crustaceans"],
    ["Langoustinen", "crustaceans"],
    ["Kraken", "molluscs"],
    ["Pulpo", "molluscs"],
    ["Schalentiere", "molluscs"],
    ["Vongole", "molluscs"],
    ["Meeresfrüchte", "molluscs"],
    ["Natto", "soy"],
    ["Tamari", "soy"],
    ["Hoisin-Sauce", "soy"],
    ["Satay-Sauce", "peanuts"],
    ["Satésauce", "peanuts"],
    ["Halva", "sesame"],
    ["Za’atar", "sesame"],
    ["Humus", "sesame"],
    ["Mostrich", "mustard"],
    ["Mostert", "mustard"],
    ["Suppengrün", "celery"],
    ["geschwefelte Aprikosen", "sulphites"],
    ["Trockenobst", "sulphites"],
    ["soy sauce", "gluten"],
    ["Soja-Sauce", "gluten"],
    ["Weißbier", "gluten"],
    ["Röstmalz", "gluten"],
    ["Felchen", "fish"],
    ["Blaufelchen", "fish"],
    ["Bodenseefelchen", "fish"],
    ["Räucherfelchen", "fish"],
    ["Eipulver", "eggs"],
    ["Trockeneipulver", "eggs"],
    ["klassischer Lassi", "milk"],
  ];
  test.each(EVERYDAY)("%s meldet %s", (text, key) => expect(scanText(text)).toContain(key));
});

describe("scanText — enthält es oft", () => {
  const OFTEN: [string, AllergenKey][] = [
    ["Gemüsebrühe", "celery"],
    ["vegane Brühe", "celery"],
    ["Brühwürfel", "celery"],
    ["vegetable stock", "celery"],
    ["Kalbsfond", "celery"],
    ["Zartbitterschokolade", "milk"],
    ["dark chocolate", "milk"],
    ["Nuss-Nougat-Creme", "milk"],
    ["Pesto", "milk"],
    ["Margarine", "milk"],
    ["Pesto", "nuts"],
    ["Müsli", "nuts"],
    ["Lebkuchen", "nuts"],
    ["Currypulver", "mustard"],
    ["Bratwurst", "mustard"],
    ["Mayonnaise", "mustard"],
    ["vegane Mayonnaise", "mustard"],
    ["Rosinen", "sulphites"],
    ["Balsamico", "sulphites"],
    ["getrocknete Aprikosen", "sulphites"],
    ["Fladenbrot", "sesame"],
    ["Falafel", "sesame"],
    ["Teriyaki-Sauce", "gluten"],
    ["Backmischung", "gluten"],
    ["Knödel", "gluten"],
    ["Currypaste", "crustaceans"],
    ["Surimi", "crustaceans"],
    ["Caesar-Dressing", "fish"],
    ["Kimchi", "fish"],
    ["Studentenfutter", "peanuts"],
    ["Nussmischung", "peanuts"],
    ["Lecithin", "soy"],
    ["Fleischersatz", "soy"],
    ["Lecithin", "eggs"],
    ["Knödel", "eggs"],
    ["Brioche", "eggs"],
    ["Eiweißbrot", "lupin"],
    ["Surimi", "molluscs"],
    ["Gemüsebrühpulver", "celery"],
    ["Dörraprikosen", "sulphites"],
    ["Aprikosen, getrocknet", "sulphites"],
    ["Salatmayo", "mustard"],
    ["Salatmayo", "eggs"],
  ];
  test.each(OFTEN)("%s meldet %s", (text, key) => expect(scanText(text)).toContain(key));
});

describe("scanText — Selbstbezeichnungen", () => {
  // Markierung genau wie Spec §5A, Reihenfolge wie in terms.ts
  test("markierte Selbstbezeichnungen je Key", () => {
    const selfTerms = Object.fromEntries(
      ALLERGEN_SPECS.map((s) => [s.key, s.terms.filter((t) => t.self).map((t) => t.text)]),
    );
    expect(selfTerms).toEqual({
      gluten: ["gluten"],
      crustaceans: ["krebs"],
      eggs: ["ei", "eier", "egg", "eggs"],
      fish: ["fisch"],
      peanuts: ["erdnuss", "erdnuesse", "peanut"],
      soy: ["soja", "soy", "soya"],
      milk: ["milch", "milk"],
      nuts: ["nuss", "nut"],
      celery: ["sellerie", "celery"],
      mustard: ["senf", "mustard"],
      sesame: ["sesam", "sesame"],
      sulphites: ["sulfit", "sulphite", "sulfite"],
      lupin: ["lupine", "lupin"],
      molluscs: [],
    });
  });

  // Kein Begriff und kein Ausschluss enthält ein Trennwort als ganzes Wort (Spec §5A)
  test("Trennwörter zerschneiden keinen Begriff", () => {
    const SPLIT = [
      "oder",
      "or",
      "und",
      "and",
      "bzw",
      "mit",
      "with",
      "wahlweise",
      "alternativ",
      "alternatively",
      "ersatzweise",
      "optional",
      "optionally",
      "statt",
      "anstatt",
      "anstelle",
      "instead",
      "ggf",
      "evtl",
      "eventuell",
      "gegebenenfalls",
      "in",
      "im",
    ];
    for (const spec of FOLDED_SPECS)
      for (const text of [...spec.terms.map((t) => t.text), ...spec.exclude])
        expect(text.split(" ").filter((w) => SPLIT.includes(w))).toEqual([]);
  });

  const CLEARED: [string, AllergenKey][] = [
    ["glutenfreie Nudeln", "gluten"],
    ["Nudeln, glutenfrei", "gluten"],
    ["Nudeln (glutenfrei)", "gluten"],
    ["gluten free pasta", "gluten"],
    ["Nudeln ohne Gluten", "gluten"],
    ["milchfreier Käse", "milk"],
    ["nussfreie Mandelcreme", "nuts"], // gewollter Preis (Spec §4)
    ["eifreie Nudeln mit Tomatensoße", "eggs"],
    // Ein kürzerer Selbstbegriff im längeren ("soy" in "soya") blockiert das Abräumen nicht.
    ["soya-free chocolate", "soy"],
    ["sesame-free bread", "sesame"],
    // "in"/"im" trennen; das Teilstück dahinter hat hier keinen Treffer.
    ["glutenfreie Nudeln in Tomatensoße", "gluten"],
    ["glutenfreie Nudeln im Gemüsesud", "gluten"],
    ["Nudeln, frei von Gluten", "gluten"],
    ["pasta free from gluten", "gluten"],
    ["Reis/frei von Gluten", "gluten"],
    ["Kekse, frei von Milch & Ei", "milk"],
    // Ein Strich im nächsten Teilstück ändert an dieser Angabe nichts.
    ["frei von Milch & glutenfreie Nudeln – Bio", "milk"],
    ["frei von Milch und glutenfreie Nudeln – Bio", "milk"],
    ["Kekse, frei von Milch mit Mandeln - Bio", "milk"],
    ["frei von Milch", "milk"],
    // "ohne" gilt trotz "nicht" weiter; die Sperre trifft nur "frei" und das Suffix.
    ["Kakao ohne Milch, nicht gesüßt", "milk"],
    ["Nudeln (frei von Gluten)", "gluten"],
    ["Pasta, Free of Gluten", "gluten"],
    ["vegane Mayonnaise", "eggs"],
    ["vegane Fischstäbchen", "fish"],
    ["pflanzliche Sahne", "milk"],
    ["vegane Schokolade", "milk"],
    ["Brühe ohne Sellerie", "celery"],
  ];
  const KEPT: [string, AllergenKey][] = [
    ["laktosefreie Milch", "milk"],
    ["Weizennudeln oder glutenfreie Nudeln", "gluten"],
    ["Butter und milchfreie Margarine", "milk"],
    ["Milch / milchfreier Drink", "milk"],
    ["Milch & milchfreier Drink", "milk"],
    ["Milch, milchfreie Alternative", "milk"],
    ["Vollmilch, milchfrei", "milk"],
    // Beide Fälle trennt `mit` in zwei Teilstücke; die Bedingungen 1 und 2 prüfen
    // die Tests ohne Trennwort darunter ("Mandelschokolade", "Walnussschokolade").
    ["haselnussfreie Schokolade mit Mandeln", "nuts"],
    ["haselnussfreie Schokolade mit Walnusskernen", "nuts"],
    ["thunfischfreie Pasta mit Lachs", "fish"],
    // Bedingung 1 (Wortanfang): `nuss` ist verneint, aber nicht am Wortanfang.
    ["haselnussfreie Mandelschokolade", "nuts"],
    ["thunfischfreie Lachspasta", "fish"],
    // Bedingung 2 (kein unverneinter Selbstbegriff): `nuss` in "walnuss" ist unverneint.
    ["nussfreie Walnussschokolade", "nuts"],
    // Wahl- und Bezugswörter trennen, "nicht"/"not" sperrt das Abräumen.
    ["Spaghetti, wahlweise glutenfrei", "gluten"],
    ["Weizenmehl, alternativ glutenfreies Mehl", "gluten"],
    ["Weizennudeln, ersatzweise glutenfreie Nudeln", "gluten"],
    ["Weizenmehl (statt glutenfreiem Mehl)", "gluten"],
    ["wheat flour, optionally gluten free", "gluten"],
    ["Pasta (optional gluten free)", "gluten"],
    ["Nudeln mit glutenfreier Soße", "gluten"],
    ["Pasta with gluten-free sauce", "gluten"],
    ["Haferflocken (nicht glutenfrei)", "gluten"],
    ["Nudeln, nicht glutenfrei", "gluten"],
    ["keine glutenfreien Nudeln", "gluten"],
    ["regular pasta, not gluten free", "gluten"],
    ["Weizenmehl + glutenfreies Mehl", "gluten"],
    // "in"/"im" trennen: die verneinte Brühe räumt die Nudeln davor nicht ab.
    ["Spaghetti in glutenfreier Brühe", "gluten"],
    ["Pasta in gluten-free broth", "gluten"],
    ["Nudeln im glutenfreien Gemüsesud", "gluten"],
    // Die Sperre gilt für den ganzen Text, nicht nur das eigene Teilstück.
    ["Nudeln, glutenfrei oder nicht", "gluten"],
    ["Pasta, gluten-free or not", "gluten"],
    ["soya tofu", "soy"],
    ["gluten- und laktosefreie Nudeln", "gluten"], // bekannte Grenze (Spec §5A)
    ["Weizennudeln/glutenfreie Nudeln", "gluten"],
    ["Weizennudeln & glutenfreie Nudeln", "gluten"],
    ["Mandeln, glutenfrei", "nuts"],
    ["Milch /", "milk"],
    // Ein getrenntes "frei" vor "von"/"Haltung" verneint nicht das Wort davor.
    ["Milch, frei von Zusätzen", "milk"],
    ["Milch frei von Laktose", "milk"],
    ["milk, free from additives", "milk"],
    ["Eier, freie Haltung", "eggs"],
    ["Kakao, nicht milchfrei", "milk"],
    ["nicht frei von Milch", "milk"],
    ["Käse, laktosefrei von Milch-Müller", "milk"],
    ["frei von Milch und Ei", "eggs"], // bekannte Grenze: "und" trennt
    // "frei von X" räumt nur ab, wenn X das Teilstück beendet.
    ["Käse, frei von Milchzucker", "milk"],
    ["Butter, free from milk sugar", "milk"],
    ["Käse, laktose-frei von Milch-Müller", "milk"],
    ["Butter, frei von Milch, Ei", "milk"],
    ["Lachs, frei von Fischgräten", "fish"],
    ["eggs, free-range", "eggs"],
    ["Mandeln, ohne Nüsse", "nuts"],
    ["Emulsifier (GMO-free, from soy)", "soy"],
    ["Emulgator (gentechnik-frei, von Soja)", "soy"],
    ["Yoghurt, sugar-free, from milk", "milk"],
    ["Käse, frei von Milch- und Fruchtzucker", "milk"],
    // Der Schrägstrich setzt das Wort fort wie der Bindestrich: gemeint ist Milchzucker.
    ["Käse, frei von Milch/Fruchtzucker", "milk"],
    ["Käse, frei von Milch / Fruchtzucker", "milk"],
    ["Käse, frei von Milch - und Fruchtzucker", "milk"],
    ["Dip, frei von Crème fraîche- und Zuckerresten", "milk"],
    ["Käse, frei von Milch – und Fruchtzucker", "milk"],
    ["Käse, frei von Milch\u2212 und Fruchtzucker", "milk"], // Minuszeichen
    ["Käse, frei von Milch\u00ad und Fruchtzucker", "milk"], // weiches Trennzeichen
    // "sugar free" ist eine eigene Aussage, "from milk" nennt die Herkunft.
    ["Yoghurt, sugar free from milk", "milk"],
    ["Yoghurt, Fat Free from milk", "milk"],
    ["Tofu, GMO free from soy", "soy"],
    ["Cheese, gluten free from milk", "milk"],
    ["Cocoa, cannot be guaranteed free from milk", "milk"],
    ["Kakao, nie frei von Milch", "milk"],
    ["Kakao, weitgehend frei von Milch", "milk"],
    ["cocoa, isn't free from milk", "milk"],
    ["Eier, frei laufend", "eggs"],
    ["Eier (freie Weidehaltung)", "eggs"],
    ["eggs, free run", "eggs"],
    ["Cocoa, can't be guaranteed free from milk", "milk"],
    ["Cocoa, no longer free from milk", "milk"],
    ["Cocoa, almost free from milk", "milk"],
    ["Kakao, fast frei von Milch", "milk"],
    ["Kakao, keineswegs frei von Milch", "milk"],
    ["Kakao, praktisch frei von Milch", "milk"],
    // „vegan“ und „pflanzlich“ sagen über Pflanzliches nichts.
    ["vegane Nudeln", "gluten"],
    ["veganes Brot", "gluten"],
    ["vegane Mandelcreme", "nuts"],
    ["pflanzliche Sojasauce", "soy"],
  ];
  test.each(CLEARED)("%s meldet kein %s", (text, key) => expect(scanText(text)).not.toContain(key));
  test.each(KEPT)("%s meldet %s", (text, key) => expect(scanText(text)).toContain(key));

  test("Mandeln, glutenfrei räumt Gluten ab", () =>
    expect(scanText("Mandeln, glutenfrei")).not.toContain("gluten"));
  test("nur Trennwörter ergeben nichts", () => expect(scanText("oder")).toEqual([]));
  test("räumt nur eine Sprache ab, bleibt die andere", () =>
    expect(scanIngredients([ing("glutenfreie Nudeln", "pasta")])).toContainEqual({
      key: "gluten",
      level: "maybe",
      evidence: "pasta",
    }));
});

describe("scanText — „ohne“ vor längeren Wörtern", () => {
  // „ohne Milchzucker“ verneint nur den Milchzucker, der Käse daneben bleibt Milch.
  const KEPT: [string, AllergenKey][] = [
    ["Käse ohne Milchzucker", "milk"],
    ["Butterkekse ohne Milchpulver", "milk"],
    ["Lachs ohne Fischgräten", "fish"],
    ["Tofu ohne Sojasauce", "soy"],
    ["Tahini ohne Sesamkörner", "sesame"],
    ["Garnelen ohne Krebsfleisch", "crustaceans"],
    ["Mandelkuchen ohne Nussstücke", "nuts"],
    ["Studentenfutter ohne Erdnussstücke", "peanuts"],
    ["Suppengrün ohne Selleriegrün", "celery"],
    ["Mayonnaise ohne Senfkörner", "mustard"],
    ["Eiweißbrot ohne Lupinenmehl", "lupin"],
    // Kein Zusatz heißt nicht, dass nichts enthalten ist.
    ["Brot ohne Glutenzusatz", "gluten"],
    ["Wein ohne Sulfitzusatz", "sulphites"],
    // Der Bindestrich setzt das Wort fort: gemeint ist jeweils der Zucker.
    ["Käse ohne Milch-Zucker", "milk"],
    ["Käse ohne Milch- und Fruchtzucker", "milk"],
    ["Käse ohne Milch-, Frucht- und Rohrzucker", "milk"],
    ["Käse ohne Milch-Ersatzprodukte", "milk"],
    // Englisch schreibt getrennt.
    ["cheese without milk sugar", "milk"],
    ["butter cookies without milk powder", "milk"],
    ["tofu without soy sauce", "soy"],
    ["cheese without milk-sugar", "milk"],
    ["KÄSE OHNE MILCH-ZUCKER", "milk"],
    ["Käse ohne Milch - und Fruchtzucker", "milk"],
    ["Käse „ohne Milch-Zucker“", "milk"],
    ["Käse [ohne Milch-Zucker]", "milk"],
    ["Mayonnaise ohne Eigelb", "eggs"],
    // Bei "-haltig" entscheidet das Wort danach, im Englischen jedes bis zum Trennzeichen.
    ["Nudeln ohne glutenhaltige Soße", "gluten"],
    ["noodles without gluten-containing sauce", "gluten"],
    ["tofu without soy protein isolate", "soy"],
    // Nennt das Wort danach das Allergen noch einmal, ist es eine eigene Zutat.
    ["rice without eggs egg noodles", "eggs"],
    ["rice without milk milk powder", "milk"],
  ];
  // Hier meint das Wort nach „ohne“ das ganze Allergen.
  const CLEARED: [string, AllergenKey][] = [
    ["Käse ohne Milch", "milk"],
    ["Käse ohne Milch, ohne Milchzucker", "milk"],
    ["Nudeln ohne glutenhaltige Zutaten", "gluten"],
    ["NUDELN OHNE GLUTEN", "gluten"],
    ["Nudeln ohne Gluten, Bio", "gluten"],
    ["Garnelen ohne Krebstiere", "crustaceans"],
    ["Lachs ohne Fische", "fish"],
    ["Lachs ohne Fischerzeugnisse", "fish"],
    // Ohne zweiten Fund daneben bleibt es still: Das Genannte selbst ist verneint.
    ["Reis ohne Fischsauce", "fish"],
    ["Reis ohne Sojasauce", "soy"],
    ["Käse ohne Milch-Produkte", "milk"],
    ["Käse ohne Milch- und Eiprodukte", "milk"],
    ["Tofu ohne Soja-, Milch- und Eiprodukte", "soy"],
    ["Käse ohne Milch/Ei", "milk"],
    ["Käse ohne Milch - Bio", "milk"],
    ["Käse ohne Milch gebacken", "milk"],
    ["cheese without milk", "milk"],
    ["satay without peanuts", "peanuts"],
    ["noodles without gluten, organic", "gluten"],
    ["noodles without gluten (organic)", "gluten"],
    ["cheese without milk or eggs", "milk"],
    ["Muffins ohne Eier", "eggs"],
    ["Mandelkuchen ohne Nuss", "nuts"],
    ["Mayonnaise ohne Senf", "mustard"],
    ["Tahini ohne Sesam", "sesame"],
    ["Tahini ohne Sesamerzeugnisse", "sesame"],
    ["Wein ohne Sulfite", "sulphites"],
    ["Eiweißbrot ohne Lupinen", "lupin"],
    ["Eiweißbrot ohne Lupinenprodukte", "lupin"],
    ["Nudeln ohne glutenhaltiges Getreide", "gluten"],
    ["muffins without eggs - vegan", "eggs"],
    ["noodles without gluten-containing ingredients", "gluten"],
    // Das Genannte selbst ist verneint, auch wenn ein zweiter Begriff darin steckt.
    ["Reis ohne Milchschokolade", "milk"],
    ["Reis ohne Milch-Schokolade", "milk"],
    ["dark chocolate without soy lecithin", "soy"],
    ["rice without egg yolk", "eggs"],
  ];
  test.each(KEPT)("%s meldet %s", (text, key) => expect(scanText(text)).toContain(key));
  test.each(CLEARED)("%s meldet kein %s", (text, key) => expect(scanText(text)).not.toContain(key));

  test.each([
    "Käse ohne Milchprodukte",
    "Käse ohne Milcherzeugnisse",
    "Käse ohne Milchbestandteile",
    "Käse ohne Milchanteil",
    "Käse ohne Milchzutaten",
    "Käse ohne Milchinhaltsstoffe",
    "Käse ohne Milcheiweiß",
    "Käse ohne Milchprotein",
    "Käse ohne milchhaltige Zutaten",
    "cheese without milk products",
    "cheese without milk ingredients",
    "cheese without milk protein",
  ])("%s meint die ganze Milch", (text) => expect(scanText(text)).not.toContain("milk"));

  // „nicht“ hebt das Abräumen auf, auch für das Genannte.
  test("mit „nicht“ im Text bleibt das Genannte ein Treffer", () =>
    expect(scanText("Reis ohne Milchschokolade, nicht gesalzen")).toContain("milk"));

  test("ein schwacher Fund neben „ohne“ senkt die Stufe nicht", () =>
    expect(
      scanLevels(
        "Curry ohne Senfkörner und Mayonnaise (kann Spuren von Soja und Nüssen enthalten), senffrei",
        "ingredient",
      ).get("mustard"),
    ).toBe("maybe"));

  test("das Merkwort trifft keinen Begriff", () => {
    expect(scanText(PART_OF_MARK)).toEqual([]);
    expect(scanTitle({ de: PART_OF_MARK })).toEqual([]);
  });

  test("ein Spurenhinweis daneben behält seine eigene Stufe", () =>
    expect(
      Object.fromEntries(
        scanLevels("Käse ohne Milchzucker (kann Spuren von Soja enthalten)", "ingredient"),
      ),
    ).toEqual({ milk: "maybe", soy: "traces" }));
});

describe("scanIngredients", () => {
  test("sammelt über die ganze Zutatenliste und dedupliziert", () => {
    const hits = scanIngredients([ing("Spaghetti"), ing("Eigelb"), ing("Pecorino")]);
    expect(hits.map((h) => h.key).sort()).toEqual(["eggs", "gluten", "milk"]);
  });

  test("liest auch die englische Variante", () => {
    const hits = scanIngredients([ing("", "anchovy fillets")]);
    expect(hits.map((h) => h.key)).toContain("fish");
  });

  test("nennt die auslösende Zutat als evidence", () => {
    const hits = scanIngredients([ing("Haselnusskerne")]);
    expect(hits[0]?.evidence).toBe("Haselnusskerne");
  });

  test("nennt die Sprachvariante, die den Treffer ausgelöst hat", () => {
    // Trifft nur der englische Name, wäre der deutsche als evidence irreführend:
    // er benennt eine Zutat, die nichts ausgelöst hat.
    const hits = scanIngredients([ing("Spezialpaste", "peanut butter")]);
    // "peanut butter" trifft zwei Keys: `peanut` und `butter` (Milch).
    expect(hits.map((h) => h.key).sort()).toEqual(["milk", "peanuts"]);
    for (const hit of hits) {
      expect(hit.evidence).toBe("peanut butter");
    }
  });

  test("bevorzugt den deutschen Namen, wenn beide treffen", () => {
    const hits = scanIngredients([ing("Haselnuss", "hazelnut")]);
    expect(hits[0]?.evidence).toBe("Haselnuss");
  });

  test("liefert für eine leere Liste nichts", () => {
    expect(scanIngredients([])).toEqual([]);
  });
});

// `Record<string, string>`: die gemischten `test.each`-Tabellen tragen keine engeren Typen.
const levels = (
  text: string,
  scope: "ingredient" | "dish" = "ingredient",
): Record<string, string> => Object.fromEntries(scanLevels(text, scope));

describe("scanLevels: Zutaten", () => {
  test.each([
    ["Currypulver", { mustard: "check" }],
    ["Currypulver, Senfkörner", { mustard: "maybe" }],
    ["Studentenfutter", { peanuts: "maybe", nuts: "maybe" }],
    ["Putenschnitzel", {}],
    ["Zucchini-Spiralen", {}],
    ["Zimt-Schnecken", {}],
    ["Laktalbumin", { milk: "maybe" }],
    ["Pre-Nahrung", { milk: "maybe" }],
    ["Eiersoße", { eggs: "maybe" }],
    ["Ebly", { gluten: "maybe" }],
  ])("%s", (text, expected) => expect(levels(text)).toEqual(expected));
});

describe("scanLevels: Spuren", () => {
  test.each([
    ["Kichererbsen (kann Spuren von Soja und Nüssen enthalten)", { soy: "traces", nuts: "traces" }],
    ["Milch (kann Spuren von Nüssen enthalten), Butter", { milk: "maybe", nuts: "traces" }],
    ["may contain traces of nuts and soy", { nuts: "traces", soy: "traces" }],
    ["glutenfreie Nudeln (kann Spuren von Weizen enthalten)", { gluten: "traces" }],
    [
      "Tofu, kann Spuren von Sesam enthalten und Erdnüsse",
      { soy: "maybe", sesame: "traces", peanuts: "maybe" },
    ],
    ["Reis. Spuren von Senf. Butter", { mustard: "traces", milk: "maybe" }],
    ["kann Spuren von Soja enthalten, Zutaten: Erdnüsse", { soy: "traces", peanuts: "maybe" }],
    ["Spuren von Soja, Zutaten: Erdnüsse", { soy: "traces", peanuts: "maybe" }],
  ])("%s", (text, expected) => expect(levels(text)).toEqual(expected));
});

// Der herausgeschnittene Spurenhinweis darf keinen Treffer außerhalb aufheben.
describe("scanLevels: Text um den Spurenhinweis", () => {
  test.each([
    [
      "Butter (kann Spuren von Nüssen enthalten), Alternative: Öl",
      { milk: "maybe", nuts: "traces" },
    ],
    ["Eier (kann Spuren von Soja enthalten), Ersatz: Apfelmus", { eggs: "maybe", soy: "traces" }],
    ["Butter (kann Spuren von Milch enthalten), Alternative: Öl", { milk: "maybe" }],
    ["frei von Milch. Kann Spuren von Nüssen enthalten", { milk: "maybe", nuts: "traces" }],
    [
      "Nudeln (kann Spuren von Soja und Nüssen enthalten), glutenfrei",
      { gluten: "maybe", soy: "traces", nuts: "traces" },
    ],
  ])("%s", (text, expected) => expect(levels(text)).toEqual(expected));

  test("das Merkwort selbst trifft nichts", () => {
    expect(levels(TRACE_MARK)).toEqual({});
    expect(levels(TRACE_MARK, "dish")).toEqual({});
  });
});

test.each(["Puteneintopf", "Puteneinlage", "Gänseeintopf", "Breimasse"])(
  "%s meldet kein eggs",
  (text) => expect(scanText(text)).not.toContain("eggs"),
);

describe("scanLevels: Ende des Spurenhinweises", () => {
  test.each([
    ["Kekse, may contain nuts, contains egg", { eggs: "maybe", nuts: "traces", gluten: "maybe" }],
    [
      "Müsli, Spuren von Nüssen möglich, enthält Sesam",
      { sesame: "maybe", nuts: "traces", gluten: "maybe" },
    ],
    [
      "Dark chocolate, may contain traces of nuts, contains milk and soy",
      { milk: "maybe", soy: "maybe", nuts: "traces" },
    ],
    [
      "Kann Spuren von Soja aufweisen, Zutaten: Butter, Sesam enthalten",
      { milk: "maybe", sesame: "maybe", soy: "traces" },
    ],
    ["Spuren von Soja, enthält Butter", { milk: "maybe", soy: "traces" }],
    ["Spuren von Soja und Nüssen", { soy: "traces", nuts: "traces" }],
    ["Spuren von Curry", { mustard: "traces" }],
  ])("%s", (text, expected) => expect(levels(text)).toEqual(expected));
});

test.each([
  "Zimt-Schnecke",
  "Hefe-Schnecken",
  "Käse-Schnecken",
  "Pudding-Schnecke",
  "Schoko-Schnecken",
  "Blätterteig-Schnecken",
])("%s meldet kein molluscs", (text) => expect(scanText(text)).not.toContain("molluscs"));

test.each(["Schnecken in Knoblauchbutter", "Schnecken im Blätterteig"])(
  "%s meldet molluscs",
  (text) => expect(scanText(text)).toContain("molluscs"),
);

describe("ein Ausschluss gilt nicht über ein Trennzeichen hinweg", () => {
  test.each([
    ["Käse, Schnecken", "molluscs"],
    ["Blätterteig; Schnecken", "molluscs"],
    ["Reis, Mehl", "gluten"],
    ["Kokos (Mehl)", "gluten"],
    ["Reis\nMehl", "gluten"],
    ["Reis - Mehl", "gluten"],
    ["rice, milk", "milk"],
    ["Spuren von Reis, Mehl", "gluten"],
    // Das jetzt sichtbare "milk" darf die Butter nicht abräumen.
    ["rice, milk-free butter", "milk"],
  ] as const)("%s meldet %s", (text, key) => expect(scanText(text)).toContain(key));

  test.each([
    ["Reis-Mehl, fein", "gluten"],
    ["Zucker, Kokos Mehl", "gluten"],
    ["rice milk (unsweetened)", "milk"],
  ] as const)("%s meldet weiter kein %s", (text, key) => expect(scanText(text)).not.toContain(key));

  test("auch beim Laktose-Hinweis", () => {
    expect(scanLactose("rice, milk")).toBe(true);
    expect(scanLactose("rice milk")).toBe(false);
  });
});

test.each([
  ["Reisnudeln", "eggs"],
  ["Glasnudelsalat", "eggs"],
  ["Apfelpüree", "milk"],
] as const)("Titel %s meldet kein %s", (title, key) =>
  expect(scanTitle({ de: title }).map((match) => match.key)).not.toContain(key),
);

describe("scanLevels: Gerichtsname", () => {
  test.each([
    ["Putenschnitzel", { gluten: "check", eggs: "check" }],
    ["Spaghetti Bolognese", { gluten: "maybe", celery: "check" }],
    ["Kartoffelpüree", { milk: "maybe" }],
    ["Glutenfreie Pizza", { milk: "maybe" }],
    ["Vegane Lasagne", { gluten: "maybe" }],
    ["Obstsalat", {}],
  ])("%s", (text, expected) => expect(levels(text, "dish")).toEqual(expected));
});

test("scanIngredients nennt pro Key die höchste Stufe und deren Zutat", () => {
  expect(scanIngredients([ing("Currypulver"), ing("Senf")])).toEqual([
    { key: "mustard", level: "maybe", evidence: "Senf" },
  ]);
});

test("scanTitle prüft beide Sprachen und verträgt ein leeres de", () => {
  expect(scanTitle({ de: "", en: "Mashed potatoes with butter" })).toEqual([
    { key: "milk", level: "maybe", evidence: "Mashed potatoes with butter" },
  ]);
  expect(scanTitle({ de: "" })).toEqual([]);
});

describe("ALLERGEN_SPECS — Vollständigkeit", () => {
  test("jeder Key hat genau einen Spec-Eintrag", () => {
    expect(ALLERGEN_SPECS.map((s) => s.key).sort()).toEqual([...ALLERGEN_KEYS].sort());
  });

  test("jeder Key hat mindestens einen DE- und einen EN-Term", () => {
    // Bricht, sobald jemand einen Key ergänzt, ohne die Begriffsliste
    // nachzuziehen — genau die Lücke, die diese Iteration ausgelöst hat.
    for (const spec of ALLERGEN_SPECS) {
      expect(spec.terms.length, `${spec.key} hat zu wenige Terme`).toBeGreaterThanOrEqual(2);
    }
  });

  test("jeder Key ist über seinen eigenen Namen deklarierbar", () => {
    for (const key of ALLERGEN_KEYS) {
      expect(keysForDeclaredCode(key), `${key} nicht als Code deklarierbar`).toContain(key);
    }
  });

  test("keysForDeclaredCode bildet die Rezept-Codes der Migration ab", () => {
    expect(keysForDeclaredCode("egg")).toEqual(["eggs"]);
    expect(keysForDeclaredCode("wheat")).toEqual(["gluten"]);
    expect(keysForDeclaredCode("MILK")).toEqual(["milk"]);
    expect(keysForDeclaredCode("unbekannt")).toEqual([]);
  });

  test("das Ergebnis ist eine Kopie, keine Referenz auf den Index", () => {
    // Sonst schriebe ein Aufrufer mit `.sort()` oder `.push()` das Vokabular
    // für alle folgenden Urteile um.
    const first = keysForDeclaredCode("shellfish");
    first.push("eggs");
    expect(keysForDeclaredCode("shellfish")).not.toContain("eggs");
  });

  test("ein mehrdeutiger Code trifft alle Keys, die er bedeuten kann", () => {
    // `shellfish` deckt umgangssprachlich Krebs- UND Weichtiere ab. Wäre der
    // Code nur einer Seite zugeordnet, ergäbe ein Rezept damit für die andere
    // fälschlich `safe` — bekannter Code, aber am Allergen vorbei.
    expect(keysForDeclaredCode("shellfish").sort()).toEqual(["crustaceans", "molluscs"]);
  });
});
