import type { AllergenKey } from "./keys";

import { fold } from "./fold";

export type MatchMode = "substring" | "word";

export interface Term {
  readonly text: string;
  /**
   * Default `substring`, weil Deutsch Komposita zusammenschreibt: `weizen`
   * muss "Vollkornweizenmehl" finden, `nuss` muss "Nussmischung" finden.
   * `word` für Terme, die in anderen Wörtern aufgehen — `ei` steckt in "Reis"
   * und "Weizen", das englische `nut` in "nutmeg" und "coconut".
   */
  readonly mode?: MatchMode;
  /**
   * Selbstbezeichnung: der Begriff benennt das Allergen selbst ("gluten",
   * "milch", "nuss"), nicht eine Sorte oder einen Begleitstoff ("nudeln",
   * "butter", "mandel"). Nur ein verneinter Selbstbegriff ("glutenfreie
   * Nudeln") räumt den Key im Teilstück ab. `laktose` ist das Gegenbeispiel:
   * "laktosefrei" heißt gespaltener Milchzucker, das Milcheiweiß bleibt. Regel
   * und Grenzen: ADR-061.
   */
  readonly self?: boolean;
}

export interface AllergenSpec {
  readonly key: AllergenKey;
  /** Was in `recipes.contains_allergens` als dieser Key gilt. */
  readonly declaredCodes: readonly string[];
  /** Zutaten-Heuristik, DE und EN gemischt. */
  readonly terms: readonly Term[];
  /** Verwirft einen Termtreffer, der innerhalb eines dieser Begriffe liegt. */
  readonly exclude: readonly string[];
}

/** Kurzschreibweise, damit die Listen unten lesbar bleiben. */
function t(text: string, mode?: MatchMode): Term {
  return mode ? { text, mode } : { text };
}

/** Wie `t()`, markiert den Begriff aber als Selbstbezeichnung des Allergens. */
function ts(text: string, mode?: MatchMode): Term {
  return { ...t(text, mode), self: true };
}

export const ALLERGEN_SPECS: readonly AllergenSpec[] = [
  {
    key: "gluten",
    declaredCodes: ["gluten", "wheat", "barley", "rye", "spelt", "oats", "cereals"],
    terms: [
      ts("gluten"),
      t("weizen"),
      t("dinkel"),
      t("roggen"),
      t("gerste"),
      t("hafer"),
      t("grieß"),
      t("bulgur"),
      t("couscous"),
      t("seitan"),
      t("paniermehl"),
      t("vollkorn"),
      t("nudeln"),
      t("spaghetti"),
      t("pasta"),
      t("brot"),
      t("wheat"),
      t("barley"),
      t("rye"),
      t("spelt"),
      // `word`, weil `oats` als Substring in "goats cheese" steckt und einem
      // glutenallergischen Kind Ziegenkäse als bedenklich meldete.
      t("oats", "word"),
      t("semolina"),
      t("breadcrumb"),
      t("noodle"),
      t("bread"),
      // Nur als ganzes Wort: Das verwirft zusammengeschriebene Mehle
      // („Kartoffelmehl“), getrennt geschriebene („Reis-Mehl“) fangen die
      // Ausschlüsse. Weizen- und Roggenmehl treffen schon über das Getreide.
      t("mehl", "word"),
      t("weißmehl"),
      t("grahammehl"),
      t("backmehl"),
      t("universalmehl"),
      t("kuchenmehl"),
      t("instantmehl"),
      t("pizzamehl"),
      t("semmel"),
      t("weckmehl"),
      t("mutschelmehl"),
      t("malzmehl"),
      t("malzextrakt"),
      // `word`, weil `malz` in „Butterschmalz“ steckt.
      t("malz", "word"),
      t("bier", "word"),
      t("teig"),
      t("nudel"),
      t("spagetti"),
      t("spätzle"),
      t("knöpfle"),
      t("vermicelli"),
      t("makkaroni"),
      t("maccheroni"),
      t("penne"),
      t("fusilli"),
      t("farfalle"),
      t("rigatoni"),
      t("tagliatelle"),
      t("linguine"),
      t("fettuccine"),
      t("lasagne"),
      t("cannelloni"),
      t("tortellini"),
      t("tortelloni"),
      t("ravioli"),
      t("orecchiette"),
      t("gnocchi"),
      t("udon"),
      t("ramen"),
      t("soba", "word"),
      t("maultasche"),
      t("pelmeni"),
      t("wan tan"),
      t("wantan"),
      t("wonton"),
      t("grünkern"),
      t("emmer", "word"),
      t("einkorn"),
      t("durum"),
      t("kamut"),
      t("bulghur"),
      t("triticale"),
      t("graupen"),
      t("farro"),
      t("brötchen"),
      t("toast", "word"),
      t("baguette"),
      t("ciabatta"),
      t("focaccia"),
      t("brezel"),
      t("breze"),
      t("bagel"),
      t("croissant"),
      t("brioche"),
      t("naan"),
      t("pita", "word"),
      t("tortilla"),
      t("zwieback"),
      t("cracker"),
      t("keks"),
      t("biskuit"),
      t("waffel"),
      t("pfannkuchen"),
      t("kuchen"),
      t("strudel"),
      t("panade"),
      t("paniert"),
      t("brösel"),
      t("matze"),
      t("oblate"),
      t("yufka"),
      t("müsli"),
      t("cornflakes"),
      t("cous cous"),
      t("freekeh"),
      t("bechamel"),
      t("sojasauce"),
      t("sojasoße"),
      t("emmermehl"),
      t("khorasan"),
      t("burgul"),
      t("oatmeal"),
      t("oat", "word"),
      t("spelz", "word"),
      t("getreide"),
      t("mehle", "word"),
      t("panko", "word"),
      t("kuskus"),
      t("macaroni"),
      t("orzo", "word"),
      t("kritharaki"),
      t("pumpernickel"),
      t("spätzli"),
      t("brezn"),
      t("crouton"),
      t("malzbier"),
      t("malzkaffee"),
      t("malzsirup"),
      t("malzessig"),
      t("weckerl"),
      t("schrippe"),
      t("soy sauce"),
      t("soja sauce"),
      t("soja soße"),
      t("weißbier"),
      t("röstmalz"),
    ],
    // Buchweizen ist der lehrreichste Eintrag: er enthält `weizen` als
    // Substring, ist aber ein glutenfreies Pseudogetreide. Ohne diesen
    // Ausschluss sperrte die App einem Zöliakie-Kind ausgerechnet die Rezepte,
    // die für es gemacht sind.
    exclude: [
      "buchweizen",
      "buckwheat",
      "reisnudeln",
      "glasnudeln",
      "rice noodle",
      "mandelmehl",
      "reismehl",
      "maismehl",
      "kokosmehl",
      "kichererbsenmehl",
      "almond flour",
      "rice flour",
      "corn flour",
      "reisnudel",
      "glasnudel",
      "maistortilla",
      "reiswaffel",
      "maiswaffel",
      "reiscracker",
      "reiskuchen",
      "reisteig",
      "mais tortilla",
      "semmelstoppelpilz",
      "semmel stoppelpilz",
      "kuchengewürz",
      "mandel mehl",
      "reis mehl",
      "mais mehl",
      "kokos mehl",
      "kichererbsen mehl",
      "buchweizen mehl",
      "quinoa mehl",
      "hirse mehl",
      "kartoffel mehl",
      "tapioka mehl",
      "teff mehl",
      "zerbrösel",
      "bröselig",
      "bröseltopfen",
      "unpaniert",
      "corn tortilla",
    ],
  },
  {
    key: "crustaceans",
    // `shellfish` steht bewusst auch bei `molluscs`: umgangssprachlich deckt
    // der Begriff beide Gruppen ab, und ein Code, der nur einer Seite
    // zugeordnet ist, ließe die andere fälschlich als sicher durchgehen.
    declaredCodes: ["crustaceans", "crustacean", "shellfish"],
    terms: [
      t("garnele"),
      t("krabbe"),
      t("hummer"),
      t("scampi"),
      ts("krebs"),
      t("shrimp"),
      t("prawn"),
      t("lobster"),
      t("crab"),
      t("crayfish"),
      t("crevette"),
      t("krevette"),
      t("schrimp"),
      t("languste"),
      t("krill"),
      t("gamba"),
      t("krustentier"),
      t("schalentier"),
      t("kaisergranat"),
      t("langoustine"),
      t("trassi", "word"),
      t("terasi"),
      t("belacan"),
      t("meeresfrüchte"),
      t("meeresfrucht"),
      t("frutti di mare"),
      t("seafood"),
    ],
    exclude: [],
  },
  {
    key: "eggs",
    declaredCodes: ["eggs", "egg"],
    terms: [
      ts("ei", "word"),
      ts("eier", "word"),
      t("eigelb"),
      t("eiweiss"),
      t("eiernudeln"),
      t("mayonnaise"),
      ts("egg", "word"),
      ts("eggs", "word"),
      t("yolk"),
      t("albumen"),
      t("eiklar"),
      t("eidotter"),
      t("eiern", "word"),
      t("frischei"),
      t("flüssigei"),
      t("entenei"),
      t("vollei"),
      t("hühnerei"),
      t("wachtelei"),
      t("freilandei"),
      // `word`, weil `eipulver` in „Salbeipulver“ und „Breipulver“ steckt.
      t("eipulver", "word"),
      t("omelett"),
      t("rührei"),
      t("spiegelei"),
      t("solei", "word"),
      t("soleier"),
      t("eierkuchen"),
      t("eierlikör"),
      t("baiser"),
      t("aioli"),
      t("hollandaise"),
      t("remoulade"),
      t("spätzle"),
      t("bioei", "word"),
      t("bioeier"),
      t("gänseeier"),
      t("trockenei", "word"),
      // `word`, weil `eiprodukt` in „Fleischereiprodukt“ steckt.
      t("eiprodukt", "word"),
      t("eiprodukte", "word"),
      t("eischnee"),
      t("eiersalat"),
      t("eierstich"),
      t("eierspeise"),
      t("eierteigware"),
      t("eierpulver"),
      // `word`, weil `dotter` in „Leindotteröl“ steckt.
      t("dotter", "word"),
      t("mayo", "word"),
      t("majo", "word"),
      t("majonäse"),
      t("löffelbiskuit"),
      t("meringue"),
    ],
    // „Hühner-Eintopf“ ist kein Hühnerei; ebenso Wachtel und Ente.
    exclude: ["hühnereintopf", "wachteleintopf", "enteneintopf"],
  },
  {
    key: "fish",
    declaredCodes: ["fish"],
    terms: [
      ts("fisch"),
      t("lachs"),
      t("thunfisch"),
      t("kabeljau"),
      t("hering"),
      t("sardelle"),
      t("anchovi"),
      t("worcester"),
      t("dashi"),
      t("bonito"),
      t("salmon"),
      t("tuna"),
      t("cod", "word"),
      t("herring"),
      t("anchovy"),
      t("forelle"),
      t("dorsch"),
      t("hecht"),
      t("sardine"),
      t("matjes"),
      t("makrele"),
      t("heilbutt"),
      t("scholle"),
      t("seezunge"),
      t("zander"),
      t("karpfen"),
      t("barsch"),
      t("dorade"),
      t("brasse"),
      t("steinbutt"),
      t("flunder"),
      t("sprotte"),
      t("rollmops"),
      t("bückling"),
      t("kaviar"),
      t("aal", "word"),
      t("räucheraal"),
      t("saibling"),
      t("pangasius"),
      t("tilapia"),
      t("seeteufel"),
      // `word`, weil `rochen` in „gebrochen“ steckt.
      t("rochen", "word"),
      t("anschovis"),
      t("katsuobushi"),
      t("surimi"),
      t("thun", "word"),
      t("rogen", "word"),
      t("bacalhau"),
      t("schillerlocke"),
      t("fish", "word"),
      t("nam pla"),
      t("nuoc mam"),
      t("lebertran"),
      t("gravlax"),
      t("haddock"),
      t("pollack"),
      t("pollock"),
      t("wittling"),
      t("loup de mer"),
      t("rotzunge"),
      t("schleie", "word"),
      t("wels", "word"),
      t("stör", "word"),
      // `word`, weil `felchen` in „Zwiebelwürfelchen“ steckt.
      t("felchen", "word"),
      t("blaufelchen"),
      t("felchenfilet"),
      t("meeräsche"),
      t("snapper"),
      t("skipjack"),
      t("mahi mahi"),
      t("caviar"),
    ],
    exclude: [],
  },
  {
    key: "peanuts",
    declaredCodes: ["peanuts", "peanut"],
    terms: [
      ts("erdnuss"),
      ts("erdnuesse"),
      ts("peanut"),
      t("groundnut"),
      t("arachis"),
      t("satay"),
      t("sate", "word"),
      t("satesauce"),
      t("satesoße"),
      t("satespieß"),
    ],
    exclude: [],
  },
  {
    key: "soy",
    declaredCodes: ["soy", "soya", "soybeans"],
    terms: [
      ts("soja"),
      t("tofu"),
      t("edamame"),
      t("miso"),
      t("tempeh"),
      ts("soy"),
      ts("soya"),
      t("soybean"),
      // `word`: `natto` steckt in „Annatto“, `tamari` in „Tamarinde“.
      t("natto", "word"),
      t("okara", "word"),
      t("tamari", "word"),
      t("shoyu"),
      t("teriyaki"),
      t("yuba", "word"),
      t("kinako"),
      t("tempe", "word"),
      t("hoisin"),
      t("ketjap"),
      t("kecap"),
      t("ponzu", "word"),
      t("gochujang"),
      t("doubanjiang"),
    ],
    exclude: [],
  },
  {
    key: "milk",
    declaredCodes: ["milk", "dairy", "lactose"],
    terms: [
      ts("milch"),
      t("butter"),
      t("sahne"),
      t("quark"),
      t("joghurt"),
      t("kaese"),
      t("parmesan"),
      t("pecorino"),
      t("mozzarella"),
      t("mascarpone"),
      t("ricotta"),
      t("schmand"),
      t("molke"),
      t("laktose"),
      t("ghee"),
      t("crème fraîche"),
      t("rahm"),
      t("feta"),
      t("gouda"),
      t("emmental"),
      t("camembert"),
      t("halloumi"),
      t("kefir"),
      t("skyr"),
      t("eiscreme"),
      t("cheddar"),
      t("gorgonzola"),
      t("roquefort"),
      t("gruyère"),
      t("edamer"),
      t("raclette"),
      t("burrata"),
      // `word`, weil `brie` als Substring in „Briefchen" (Safran) steckt.
      t("brie", "word"),
      t("yoghurt"),
      t("jogurt"),
      t("topfen"),
      t("schlagobers"),
      t("crème double"),
      ts("milk"),
      t("cream"),
      t("cheese"),
      t("yogurt"),
      t("whey"),
      t("lactose"),
      t("speiseeis"),
      t("vanilleeis"),
      t("schokoeis"),
      t("schokoladeneis"),
      t("softeis"),
      t("obers", "word"),
      t("ayran"),
      t("lassi"),
      t("labneh"),
      t("labne"),
      t("labaneh"),
      t("paneer"),
      t("greyerzer"),
      t("appenzeller"),
      t("tilsiter"),
      t("provolone"),
      t("scamorza"),
      t("stilton"),
      t("asiago"),
      t("manchego"),
      t("comté", "word"),
      t("reblochon"),
      t("munster", "word"),
      t("limburger"),
      t("maasdamer"),
      t("leerdammer"),
      t("jarlsberg"),
      t("cambozola"),
      t("obatzda"),
      t("obazda"),
      t("grana padano"),
      t("parmigiano"),
      t("taleggio"),
      t("fontina"),
      t("chester", "word"),
      t("smetana"),
      t("schmant"),
      t("kasein"),
      t("casein"),
      t("panna cotta"),
      t("stracciatella"),
      t("havarti"),
      t("vacherin"),
      t("weiße schokolade"),
      t("bechamel"),
      t("crème légère"),
      t("panir", "word"),
      t("maasdammer"),
      t("harzer roller"),
      t("tsatsiki"),
      t("tzatziki"),
      t("zaziki"),
    ],
    // Pflanzendrinks enthalten kein Milcheiweiß. "Mandelmilch" verliert damit
    // den milk-Treffer, behält aber den nuts-Treffer über `mandel` — genau so
    // soll das Modell arbeiten.
    exclude: [
      "hafermilch",
      "sojamilch",
      "mandelmilch",
      "reismilch",
      "kokosmilch",
      "oat milk",
      "soy milk",
      "almond milk",
      "rice milk",
      "coconut milk",
      // `lassi` steckt in „klassisch“ und „classic“.
      "klassi",
      "classi",
    ],
  },
  {
    key: "nuts",
    declaredCodes: ["nuts", "tree_nuts", "treenuts"],
    terms: [
      t("haselnuss"),
      t("walnuss"),
      t("mandel"),
      t("cashew"),
      t("pistazie"),
      t("pekan"),
      t("macadamia"),
      t("paranuss"),
      ts("nuss"),
      t("hazelnut"),
      t("walnut"),
      t("almond"),
      t("pistachio"),
      t("pecan"),
      t("brazil nut"),
      ts("nut", "word"),
      // Kein `ts`: als Selbstbezeichnung räumte „Mandeln, ohne Nüsse“ die Mandeln ab.
      t("nüsse"),
      t("kaschukern"),
      t("marzipan"),
      t("nougat"),
      t("krokant"),
      t("amaretti"),
      t("amaretto"),
      t("nuts", "word"),
      t("makadamia"),
      t("schalenfrucht"),
      t("schalenfrüchte"),
      t("nugat"),
      t("gianduja"),
      t("studentenfutter"),
      t("dukkah"),
    ],
    // Erdnuss ist eine Hülsenfrucht, Kokos- und Muskatnuss sind keine
    // Schalenfrüchte im Sinne der EU-Kennzeichnung.
    exclude: [
      "erdnuss",
      "peanut",
      "kokosnuss",
      "coconut",
      "muskatnuss",
      "muskat",
      "nutmeg",
      "nutrition",
      "erdnüsse",
      "kokosnüsse",
      "muskatnüsse",
      "pine nuts",
      "tiger nuts",
      "erdnusskrokant",
      "sesamkrokant",
    ],
  },
  {
    key: "celery",
    declaredCodes: ["celery"],
    terms: [
      ts("sellerie"),
      ts("celery"),
      t("celeriac"),
      t("zeller", "word"),
      t("zellerie"),
      t("suppengrün"),
      t("suppengemüse"),
      t("mirepoix"),
    ],
    exclude: [],
  },
  {
    key: "mustard",
    declaredCodes: ["mustard"],
    terms: [
      ts("senf"),
      t("dijon"),
      ts("mustard"),
      t("mostrich"),
      t("mostert"),
      t("moutarde"),
      t("mostarda"),
    ],
    exclude: [],
  },
  {
    key: "sesame",
    declaredCodes: ["sesame", "sesame_seeds"],
    terms: [
      ts("sesam"),
      t("tahin"),
      t("hummus"),
      ts("sesame"),
      t("tahini"),
      t("halva"),
      t("halwa"),
      t("gomasio"),
      t("tehina"),
      t("gomashio"),
      t("humus", "word"),
      t("zaatar"),
      t("zatar"),
      t("za atar"),
      t("dukkah"),
      t("furikake"),
    ],
    exclude: [],
  },
  {
    key: "sulphites",
    declaredCodes: ["sulphites", "sulfites", "sulphur_dioxide"],
    terms: [
      ts("sulfit"),
      t("schwefeldioxid"),
      t("trockenfruechte"),
      t("wein"),
      ts("sulphite"),
      ts("sulfite"),
      t("wine", "word"),
      t("geschwefelt"),
      t("schweflige säure"),
      t("sulphit"),
      t("trockenobst"),
      t("dörrobst"),
    ],
    // "Schweinefleisch" enthält den Term `wein`.
    exclude: ["schwein", "ungeschwefelt", "nicht geschwefelt"],
  },
  {
    key: "lupin",
    declaredCodes: ["lupin"],
    terms: [ts("lupine"), t("lupinenmehl"), ts("lupin")],
    exclude: [],
  },
  {
    key: "molluscs",
    declaredCodes: ["molluscs", "mollusks", "shellfish"],
    terms: [
      t("muschel"),
      t("tintenfisch"),
      t("calamari"),
      t("auster"),
      t("jakobsmuschel"),
      t("mussel"),
      t("squid"),
      t("octopus"),
      t("oyster"),
      t("clam"),
      t("scallop"),
      t("weichtier"),
      t("krake"),
      t("pulpo"),
      t("calamares"),
      t("kalmar"),
      t("sepia"),
      t("sepien"),
      t("schalentier"),
      t("oktopus"),
      t("weinbergschnecke"),
      t("mollusken"),
      t("vongole"),
      t("wellhornschnecke"),
      t("meeresschnecke"),
      t("escargot"),
      t("abalone"),
      t("kalamari"),
      t("seppia"),
      t("meeresfrüchte"),
      t("meeresfrucht"),
      t("frutti di mare"),
      t("seafood"),
    ],
    exclude: [],
  },
];

export interface FoldedTerm {
  readonly text: string;
  readonly mode: MatchMode;
  /** Siehe `Term.self`. */
  readonly self: boolean;
}

export interface FoldedSpec {
  readonly key: AllergenKey;
  readonly terms: readonly FoldedTerm[];
  readonly exclude: readonly string[];
}

/**
 * Die Listen werden lesbar gepflegt ("Haselnuss") und hier einmalig durch
 * dieselbe `fold()`-Funktion gezogen, die auch die Zutaten trifft. Eine
 * Definition der Normalisierung, nicht zwei.
 */
export const FOLDED_SPECS: readonly FoldedSpec[] = ALLERGEN_SPECS.map((spec) => ({
  key: spec.key,
  terms: spec.terms.map((term) => ({
    text: fold(term.text),
    mode: term.mode ?? "substring",
    self: term.self ?? false,
  })),
  exclude: spec.exclude.map(fold),
}));

/** Die gefaltete Milch-Liste, die `scanLactose` ein zweites Mal liest. */
// `!`: ALLERGEN_SPECS führt jeden AllergenKey; der Vollständigkeitstest hält das.
export const FOLDED_MILK_SPEC: FoldedSpec = FOLDED_SPECS.find((spec) => spec.key === "milk")!;

/**
 * Dieselben Milchprodukte, aber nur `laktose`/`lactose` sind Selbstbezeichnungen:
 * hier räumt „laktosefrei" ab, was es für die Milch-Allergie nicht darf (ADR-077).
 * `milch` und `milk` verlieren die Markierung, weil ihr unverneintes Vorkommen in
 * „laktosefreie Milch" das Abräumen sonst sperrte. Abgeleitet statt eigens
 * gepflegt, damit ein neues Milchprodukt beide Regeln erreicht.
 */
export const FOLDED_LACTOSE_SPEC: FoldedSpec = {
  ...FOLDED_MILK_SPEC,
  terms: FOLDED_MILK_SPEC.terms.map((term) => ({
    ...term,
    self: term.text === "laktose" || term.text === "lactose",
  })),
};

/**
 * Ein Code kann auf **mehrere** Keys zeigen. `shellfish` etwa deckt
 * umgangssprachlich Krebs- und Weichtiere ab; wäre er nur einem Key
 * zugeordnet, ergäbe ein Rezept mit `contains_allergens: ["shellfish"]` für
 * eine weichtierallergische Familie `safe` — der Code wäre bekannt, träfe aber
 * am Allergen vorbei.
 */
const DECLARED_INDEX = ALLERGEN_SPECS.reduce((index, spec) => {
  for (const code of spec.declaredCodes) {
    const folded = fold(code);
    index.set(folded, [...(index.get(folded) ?? []), spec.key]);
  }
  return index;
}, new Map<string, AllergenKey[]>());

/**
 * Ein Code aus `recipes.contains_allergens` → alle Keys, die er bedeuten kann.
 * Groß- und Kleinschreibung sowie Trennzeichen sind egal; ein leeres Ergebnis
 * heißt "kennen wir nicht" und wird vom Urteil bewusst nicht als Entwarnung
 * gewertet.
 */
export function keysForDeclaredCode(code: string): AllergenKey[] {
  // Kopie, nicht die Referenz aus dem Index: `.sort()` und `.push()` arbeiten
  // in place, ein Aufrufer würde damit das Vokabular für alle folgenden
  // Urteile umschreiben. Der Testfall zu `shellfish` sortiert das Ergebnis
  // tatsächlich — dort fiele es nur nicht auf, weil die Liste schon sortiert ist.
  return DECLARED_INDEX.get(fold(code))?.slice() ?? [];
}

/**
 * Kennen wir diesen Code? Ein unbekannter Code darf `safe` verhindern — er
 * könnte in einem fremden Vokabular genau das Allergen benennen, nach dem
 * gesucht wird.
 */
export function isKnownDeclaredCode(code: string): boolean {
  const folded = fold(code);
  return DECLARED_INDEX.has(folded);
}
