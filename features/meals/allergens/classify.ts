import type { Ingredient, LocalizedText } from "../types";
import type { AllergenKey } from "./keys";

import { fold } from "./fold";
import { isStronger, type AllergenLevel } from "./level";
import { FOLDED_LACTOSE_SPEC, FOLDED_MILK_SPEC, FOLDED_SPECS, type FoldedSpec } from "./terms";

/** Die Stufen, die eine Begriffsliste vergeben kann; `contains` braucht eine Deklaration. */
export type ScanLevel = Exclude<AllergenLevel, "contains">;

/** Zutatentext oder Gerichtsname; nur Letzterer liest zusätzlich `FoldedSpec.dish`. */
type Scope = "ingredient" | "dish";

export interface TermMatch {
  readonly key: AllergenKey;
  readonly level: ScanLevel;
  /** Die auslösende Zutat im Original — für a11y-Text und Fehlersuche. */
  readonly evidence: string;
}

// Angehängt oder mit Space: "glutenfrei" wie "gluten free".
//
// Der Vergleich läuft gegen das *vollständige* Folgewort, nicht gegen dessen
// Anfang: ein `startsWith("frei")` hielt "Eier, Freilandhaltung" für eine
// Negation und verschluckte den Ei-Treffer. Die Endungsgruppe fängt die
// deutschen Beugungen ("glutenfreie", "-freier", "-freies").
const NEGATION_SUFFIX_RE = /^(frei|free|los|ersatz|alternative)(e|es|er|en|em)?$/;

/** Merkwort für ein "ohne", das nur einen Teil meint, siehe `markPartOf`. Darf keinen Begriff treffen. */
export const PART_OF_MARK = "ohneteil";

// Als vorangehendes Wort: "ohne Ei", "vegane Sahne".
const NEGATION_PREFIXES = ["ohne", "without", PART_OF_MARK];

// "vegan"/"pflanzlich" schließen nur Tierisches aus: "vegane Nudeln" enthalten weiter Gluten.
const PLANT_PREFIXES = [
  "vegan",
  "vegane",
  "veganer",
  "veganes",
  "pflanzlich",
  "pflanzliche",
  "pflanzlicher",
];
const ANIMAL_KEYS: ReadonlySet<AllergenKey> = new Set([
  "crustaceans",
  "eggs",
  "fish",
  "milk",
  "molluscs",
]);

// "frei von Zusätzen", "freie Haltung", "free run": ein getrenntes "frei" gehört
// zum Folgenden. Angehängt ("milchfrei") passt das Muster nicht, es verlangt den Space.
const FORWARD_FREE_RE =
  /^ (frei|free)(e|es|er|en|em)? (von|of|from|[a-z]*haltung|laufend[a-z]*|range|run)( |$)/;

// Merkwort für "frei von", siehe `markFreeOf`.
const FREE_OF_MARK = "freivon";

interface Span {
  readonly start: number;
  readonly end: number;
}

function indicesOf(haystack: string, needle: string): number[] {
  const out: number[] = [];
  let idx = haystack.indexOf(needle);
  while (idx !== -1) {
    out.push(idx);
    idx = haystack.indexOf(needle, idx + 1);
  }
  return out;
}

function isWordBoundary(haystack: string, start: number, end: number): boolean {
  const before = start === 0 ? " " : haystack[start - 1];
  const after = end >= haystack.length ? " " : haystack[end];
  return before === " " && after === " ";
}

/** Liegt das Vorkommen vollständig innerhalb eines Ausschlussbegriffs? */
function isExcluded(
  haystack: string,
  start: number,
  end: number,
  excludes: readonly string[],
): boolean {
  return excludes.some((ex) =>
    indicesOf(haystack, ex).some((exStart) => exStart <= start && end <= exStart + ex.length),
  );
}

const DASH = String.raw`\-\u00ad\u2010-\u2015\u2212`;
const SEPARATOR_RE = new RegExp(String.raw`[,;:.()\n]|\s[${DASH}]\s`);

/**
 * Der Rohtext an seinen Trennzeichen zerlegt, auch am Gedankenstrich. `fold` verliert
 * sie, "Reis, Mehl" sähe danach aus wie "Reis-Mehl" und fiele unter dessen Ausschluss.
 */
function phrasesOf(text: string): string[] {
  return text.split(SEPARATOR_RE).map(fold);
}

function wordBefore(haystack: string, start: number): string {
  const before = haystack.slice(0, start).trimEnd();
  return before.slice(before.lastIndexOf(" ") + 1);
}

/**
 * Der Guard wirkt pro Vorkommen, nicht pro Key — das ist der Unterschied, an
 * dem "laktosefreie Milch" hängt: `laktose` wird negiert, `milch` bleibt
 * stehen, der Key trifft. Laktosefrei heißt gespaltener Milchzucker, nicht
 * entferntes Milcheiweiß. Die einzige Ausnahme steht in `scanSegment`: ein
 * verneinter Selbstbegriff ("glutenfreie Nudeln") räumt den Key im Teilstück ab.
 */
function isNegated(
  haystack: string,
  start: number,
  end: number,
  key: AllergenKey,
  revoked: boolean,
): boolean {
  const lastWord = wordBefore(haystack, start);
  if (NEGATION_PREFIXES.includes(lastWord)) return true;
  if (ANIMAL_KEYS.has(key) && PLANT_PREFIXES.includes(lastWord)) return true;
  if (revoked) return false;
  if (lastWord === FREE_OF_MARK && end === haystack.length) return true;

  const after = haystack.slice(end);
  if (FORWARD_FREE_RE.test(after)) return false;
  const attached = after.startsWith(" ") ? after.slice(1) : after;
  return NEGATION_SUFFIX_RE.test(attached.split(" ", 1)[0] ?? "");
}

// Endungen, mit denen ein Selbstbegriff noch das ganze Allergen meint: "Milchprodukte",
// mit Fugen-n "Lupinenprodukte". Fehlt hier eine, warnt die App einmal zu viel.
const WHOLE_WORDS =
  "(?:produkt|erzeugnis|bestandteil|inhaltsstoff|anteil|zutat|getreide|eiweiss|protein|haltig|tier|product|ingredient|containing)";
const INFLECTION = "(?:e|n|en|er|es|em|s|se|sen)?";
const WHOLE_REST_RE = new RegExp(`^(?:n?${WHOLE_WORDS})?${INFLECTION}$`);
const WHOLE_END_RE = new RegExp(`${WHOLE_WORDS}${INFLECTION}$`);

/** Der Rest des Worts ab `end` und die Wörter danach bis zum nächsten Trennzeichen im Rohtext. */
function wordsAfter(
  haystack: string,
  { start, end }: Span,
  phrases: readonly string[],
): { rest: string; next: string[] } {
  const [rest = "", ...following] = haystack.slice(end).split(" ");
  const next: string[] = [];
  let claim = ` ${haystack.slice(start, end)}${rest} `;
  for (const word of following) {
    claim += `${word} `;
    if (!phrases.some((phrase) => ` ${phrase} `.includes(claim))) break;
    next.push(word);
  }
  return { rest, next };
}

/**
 * Meint ein verneinter Selbstbegriff das ganze Allergen? Nach "ohne" nur, wenn das
 * Wort dort endet oder auf `WHOLE_REST_RE` passt: "ohne Milchzucker" sagt nichts
 * über den Käse daneben. Nach "-haltig" entscheidet das nächste Wort ("glutenhaltige
 * Soße"), im Englischen jedes bis zum Trennzeichen ("without milk sugar"). "-frei"
 * und "vegan" haben eigene Regeln (`isNegated`).
 */
function meansWhole(haystack: string, span: Span, phrases: readonly string[]): boolean {
  const prefix = wordBefore(haystack, span.start);
  if (prefix === PART_OF_MARK) return false;
  if (!NEGATION_PREFIXES.includes(prefix)) return true;

  const { rest, next } = wordsAfter(haystack, span, phrases);
  const deciding = prefix === "without" ? next : /^n?haltig/.test(rest) ? next.slice(0, 1) : [];
  return [rest, ...deciding].every((word) => WHOLE_REST_RE.test(word));
}

/**
 * Was "ohne" mit einem Selbstbegriff nennt: das ganze Wort, getrennt geschrieben auch
 * das nächste. Ein zweiter Begriff darin ist mit verneint, sonst meldete "Reis ohne
 * Milchschokolade" wegen `schoko` Milch. `null`, wenn kein "ohne" davorsteht.
 */
function namedSpan(haystack: string, span: Span, phrases: readonly string[]): Span | null {
  const prefix = wordBefore(haystack, span.start);
  if (!NEGATION_PREFIXES.includes(prefix)) return null;
  const { rest, next } = wordsAfter(haystack, span, phrases);
  const second = prefix === "ohne" ? undefined : next[0];
  return { start: span.start, end: span.end + rest.length + (second ? second.length + 1 : 0) };
}

// Wahl- und Bezugswörter trennen wie "oder": was nach "mit", "in", "wahlweise"
// oder "statt" folgt, bezeichnet eine andere Zutat als der Teil davor
// ("Spaghetti in glutenfreier Brühe"). "aus" trennt nicht: "Nudeln aus
// glutenfreiem Mehl" beschreibt dieselbe Zutat. Nie aufnehmen:
// Wörter, die Negationspräfix oder -suffix sind ("alternative", "ersatz") — ein
// Trennwort darf keine Negation sein (Spec §5A).
const SEGMENT_WORDS = new Set([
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
]);

// "frei von Milch" wird am Rohtext erkannt und durch ein Merkwort ersetzt: `fold`
// verliert Komma und Bindestrich, danach sähe "GMO-free, from soy" wie "free from
// soy" aus. Endet das Teilstück auf einen Strich ("Milch- und Fruchtzucker") oder
// folgt ein Schrägstrich ("Milch/Fruchtzucker"), ist Milchzucker gemeint und das
// Eiweiß bleibt: kein Merkwort.
const SEGMENT_END = String.raw`\s(?:${[...SEGMENT_WORDS].join("|")})\s`;
const FREE_OF_RE = new RegExp(
  String.raw`(^|[\s(,;:/&+])(?:frei\s+von|free\s+(?:of|from))\s+` +
    String.raw`(?!(?:(?!${SEGMENT_END})[^,;/&+])*[${DASH}]\s)` +
    String.raw`(?=[^\s${DASH}/&+]+(?!\s*[${DASH}/])(?:\s|$))`,
  "gi",
);
// Steht das direkt davor, ist "sugar free" eine eigene Aussage und "from milk" die Herkunft.
const FREE_CLAIM_RE =
  /\b(sugar|fat|salt|gmo|alcohol|additives?|preservatives?|oil|gluten|dairy|lactose|zucker|fett|salz|alkohol|laktose)\s*$/i;

/** Setzt das Merkwort vor der Zerlegung: Danach wäre "/" schon das Ende des Teilstücks. */
function markFreeOf(text: string): string {
  return text.replace(FREE_OF_RE, (match, lead: string, offset: number) =>
    FREE_CLAIM_RE.test(text.slice(0, offset)) ? match : `${lead}${FREE_OF_MARK} `,
  );
}

const PART_OF_RE = new RegExp(
  String.raw`(^|[^a-zäöüß\d])(?:ohne|without)` +
    String.raw`(\s+[^\s,;:.()/&+${DASH}]+(?:[${DASH}]|\s+[${DASH}](?=\s+(?:und|oder|and|or)\s)))`,
  "gi",
);
const DASH_END_RE = new RegExp(`[${DASH}]$`);

/**
 * Markiert "ohne Milch-Zucker" und "ohne Milch- und Fruchtzucker" am Rohtext, weil
 * `fold` den Strich verliert. Das Wort hinter dem Strich entscheidet; fehlt es dort,
 * das erste danach, das weder Bindewort ist noch selbst auf einen Strich endet. "ohne
 * Milch- und Eiprodukte" meint die ganze Milch und bleibt stehen.
 */
function markPartOf(text: string): string {
  return text.replace(PART_OF_RE, (match, lead: string, stem: string, offset: number) => {
    const words = text.slice(offset + match.length).split(/[\s,/&+]+/);
    const joined = fold(words[0] ?? "");
    const last = words.find(
      (word) => fold(word) && !SEGMENT_WORDS.has(fold(word)) && !DASH_END_RE.test(word),
    );
    if (last === undefined) return match;
    const whole = joined ? WHOLE_REST_RE.test(joined) : WHOLE_END_RE.test(fold(last));
    return whole ? match : `${lead}${PART_OF_MARK}${stem}`;
  });
}

/**
 * Zerlegt den Text an `/`, `&` und `+` (vor `fold()`, das diese Zeichen zu
 * Leerzeichen macht) und danach an den ganzen Wörtern aus `SEGMENT_WORDS`
 * (oder/und/bzw, mit, in/im, wahlweise, statt, ggf …). Komma und Klammern trennen
 * bewusst nicht: "Nudeln, glutenfrei" ist eine Aussage.
 */
function segments(text: string): string[] {
  const out: string[] = [];
  for (const part of markPartOf(markFreeOf(text)).split(/[/&+]/)) {
    let current: string[] = [];
    for (const word of fold(part).split(" ")) {
      if (SEGMENT_WORDS.has(word)) {
        out.push(current.join(" "));
        current = [];
      } else {
        current.push(word);
      }
    }
    out.push(current.join(" "));
  }
  return out.filter(Boolean);
}

// "nicht glutenfrei", "keine laktosefreie" und "nie frei von" heben die
// Entwarnung auf. "t" ist das Ende von "isn't", "can't" oder "aren't" nach `fold`.
const REVOKING_WORD_RE =
  /^(nicht|not|kein[a-z]*|cannot|t|nie|niemals|never|longer|hardly|almost|nearly|virtually|practically|mostly|kaum|fast|weitgehend|nahezu|praktisch|teilweise)$/;

/** Sperrt das Abräumen im ganzen Text, siehe `scanText`. */
function isRevoked(text: string): boolean {
  return fold(text)
    .split(" ")
    .some((word) => REVOKING_WORD_RE.test(word));
}

/**
 * Wie stark trifft der Key in diesem Teilstück? `strong`, sobald ein unverneintes
 * Vorkommen nicht schwach ist (`Term.weak`). Regel und `revoked`: siehe `scanText`.
 */
function scanSegment(
  haystack: string,
  spec: FoldedSpec,
  phrases: readonly string[],
  revoked: boolean,
  scope: Scope,
): "strong" | "weak" | null {
  const terms = scope === "dish" ? [...spec.terms, ...spec.dish] : spec.terms;
  const occurrences = (self: boolean | null, excludes: readonly string[]) =>
    terms
      .filter((term) => self === null || term.self === self)
      .flatMap((term) =>
        indicesOf(haystack, term.text)
          .map((start) => ({ start, end: start + term.text.length, weak: term.weak }))
          .filter(({ start, end }) => {
            if (term.mode === "word" && !isWordBoundary(haystack, start, end)) return false;
            return !isExcluded(haystack, start, end, excludes);
          }),
      );

  // Ein Selbstbegriff, der in einem längeren steckt ("soy" in "soya"), zählt nicht
  // eigens: sein Folgewort wäre der Wortrest "a", und "soya-free" bliebe `soy`.
  // Ein mehrteiliger zählt nur ohne Trennzeichen dazwischen: "lactose-free milk, sugar"
  // nennt keinen Milchzucker.
  const allSelfs = occurrences(true, spec.exclude).filter((v) => {
    const text = haystack.slice(v.start, v.end);
    return !text.includes(" ") || phrases.some((phrase) => phrase.includes(text));
  });
  const selfs = allSelfs.filter(
    (v) =>
      !allSelfs.some(
        (w) => w.start <= v.start && v.end <= w.end && w.end - w.start > v.end - v.start,
      ),
  );
  const negated = (v: Span) => isNegated(haystack, v.start, v.end, spec.key, revoked);
  const atWordStart = (v: Span) => v.start === 0 || haystack[v.start - 1] === " ";
  // Hier zählt auch der kürzere Selbstbegriff: In "Sesamerzeugnisse" steckt "sesame".
  const clears = (v: Span) => negated(v) && atWordStart(v) && meansWhole(haystack, v, phrases);
  if (!revoked && allSelfs.some(clears) && selfs.every(negated)) return null;

  // Nur hier zählen die Trennzeichen: Beim Abräumen oben nähme ein zusätzlich sichtbarer
  // Selbstbegriff Treffer weg, "rice, milk-free butter" verlöre die Butter.
  const excludes = spec.exclude.filter(
    (ex) => !ex.includes(" ") || phrases.some((phrase) => phrase.includes(ex)),
  );
  const named = revoked
    ? []
    : selfs.filter(atWordStart).flatMap((v) => namedSpan(haystack, v, phrases) ?? []);
  // Ein unverneinter Selbstbegriff nie: "without eggs egg noodles" enthält Ei.
  const isNamed = (v: Span) =>
    named.some((n) => n.start <= v.start && v.end <= n.end) &&
    !selfs.some((self) => self.start === v.start && !negated(self));
  const hits = occurrences(null, excludes).filter((v) => !negated(v) && !isNamed(v));
  if (hits.length === 0) return null;
  return hits.every((v) => v.weak) ? "weak" : "strong";
}

// Ein Hinweis endet an der Klammer oder am Satzende und vor einer neuen Angabe ("Zutaten",
// "enthält", "contains"; "enthalten" zählt nicht dazu). "kann …" reicht höchstens bis "enthalten".
// Am Rohtext, weil `segments` an "und" trennt und "Spuren von Nüssen und Soja" das Soja verlöre.
const TRACE_CHAR = String.raw`(?:(?!\b(?:zutaten|ingredients|contains|enth(?:ä|a\u0308)lt)\b)[^().;!?\n])`;
const TRACE_RE = new RegExp(
  String.raw`\b(?:kann\b${TRACE_CHAR}*?\benthalten\b|(?:(?:kann\s+)?spuren\s+von|may\s+contain|traces\s+of)\b${TRACE_CHAR}*)`,
  "gi",
);

/**
 * Steht anstelle eines herausgeschnittenen Spurenhinweises, wie `FREE_OF_MARK`:
 * Ein Leerzeichen rückte "Butter (…), Alternative: Öl" zu "butter alternative"
 * zusammen, und das gälte als verneint. Das Wort darf keinen Begriff treffen.
 */
export const TRACE_MARK = "spurenmarke";

/**
 * Die Keys eines Texts mit ihrer Stufe, in der Reihenfolge von `FOLDED_SPECS`.
 *
 * Ein Fund in einem Spurenhinweis (`TRACE_RE`, endet vor einer neuen Angabe) ist `traces`, auch wenn der
 * Begriff schwach ist. Im übrigen Text ist ein starker Fund `maybe`, ein nur
 * schwacher `check`. Pro Key gewinnt die höhere Stufe. Findet keiner von beiden
 * den Key oder nur schwach, zählt auch der unzerschnittene Text: Was ohne die Trennung
 * traf, muss weiter treffen ("Nudeln (Spuren von Soja und Nüssen), glutenfrei"
 * zerfiel dort an "und" und behielt Gluten). Die Sperre durch "nicht"
 * usw. gilt über beide Teile hinweg, deshalb liest `isRevoked` den ganzen Text.
 * Die Regeln für Treffer und Verneinung stehen an `scanText`.
 */
export function scanLevels(text: string, scope: Scope): ReadonlyMap<AllergenKey, ScanLevel> {
  const revoked = isRevoked(text);
  const hints = (text.match(TRACE_RE) ?? []).flatMap(segments);
  const rest = segments(text.replace(TRACE_RE, ` ${TRACE_MARK} `));
  // Nur mit Hinweis weicht `rest` vom ganzen Text ab.
  const whole = hints.length > 0 ? segments(text) : [];
  const phrases = phrasesOf(text);
  const out = new Map<AllergenKey, ScanLevel>();

  for (const spec of FOLDED_SPECS) {
    const scan = (part: string) => scanSegment(part, spec, phrases, revoked, scope);
    let strengths = rest.map(scan);
    const hinted = hints.some((part) => scan(part) !== null);
    // Rückfall auf den ganzen Text, siehe oben.
    if (!hinted && !strengths.includes("strong")) strengths = [...strengths, ...whole.map(scan)];

    if (strengths.includes("strong")) out.set(spec.key, "maybe");
    else if (hinted) out.set(spec.key, "traces");
    else if (strengths.includes("weak")) out.set(spec.key, "check");
  }
  return out;
}

/**
 * Die Keys, die ein einzelner Text auslöst. Exportiert, weil die Tests darauf zielen.
 *
 * Der Text wird in Teilstücke zerlegt (`segments`: `/ & +` und die Wörter aus
 * `SEGMENT_WORDS`), jedes einzeln bewertet, die Treffer vereinigt: "Weizennudeln
 * oder glutenfreie Nudeln" und "Spaghetti, wahlweise glutenfrei" melden Gluten,
 * weil die Verneinung der Alternative den anderen Teil nicht entlastet. Im
 * Zweifel bleibt der Treffer (Spec).
 *
 * Im Teilstück fällt ein Key weg, wenn (1) ein verneinter Selbstbegriff
 * (`Term.self`) am Wortanfang steht und (2) kein Selbstbegriff-Vorkommen
 * unverneint ist. Zu (1): "haselnussfreie Mandelschokolade" darf `nuss` in der
 * Mitte von "haselnuss" nicht als Selbstbegriff räumen lassen, sonst verlöre sie
 * den Treffer auf `mandel` (ebenso "thunfischfreie Lachspasta" den auf `lachs`).
 * Zu (2): jede Stelle zählt, auch mitten im Wort — "Vollmilch, milchfrei" bleibt
 * `milk`, weil `milch` in "vollmilch" unverneint steht.
 *
 * Nach "ohne" und "without" räumt ein Selbstbegriff nur ab, wenn er das ganze
 * Allergen meint (`meansWhole`, ADR-080): "Käse ohne Milch" und "Käse ohne
 * Milchprodukte" ja, "Käse ohne Milchzucker" nein. Bekannte Lücke: "Käse ohne
 * Milch/Fruchtzucker" räumt ab, weil "ohne Milch/Ei" genauso aussieht.
 *
 * "frei von", "free of" und "free from" verneinen den Begriff direkt dahinter,
 * aber nur, wenn er das Teilstück beendet: sonst räumte "Sahne, frei von
 * Milchzucker" die ganze `milk` ab (Preis: "frei von Gluten, Bio" meldet
 * weiter `gluten`). Die Wendung muss so im Rohtext stehen (`FREE_OF_RE`):
 * "GMO-free, from soy", "sugar free from milk" (`FREE_CLAIM_RE`), "frei von
 * Milch- und Fruchtzucker" und "frei von Milch/Fruchtzucker" räumen nichts ab.
 * Ein getrenntes "frei" vor "von", "of", "from", "…haltung", "laufend…",
 * "range" oder "run" verneint das Wort davor nicht: "Milch, frei von Zusätzen"
 * bleibt `milk`.
 *
 * Enthält der Text irgendwo eines der ganzen Wörter aus `REVOKING_WORD_RE`
 * ("nicht", "not", "kein…", "nie", "never", "kaum", "weitgehend" …), räumt
 * kein Teilstück ab: "Nudeln, nicht glutenfrei" ist keine Entwarnung, und
 * "Nudeln, glutenfrei oder nicht" auch nicht, obwohl `oder` das "nicht" in ein
 * eigenes Teilstück trennt. Auch das einzelne Vorkommen gilt dann weder durch
 * ein Suffix ("-frei", "-los", "-ersatz", "-alternative") noch durch "frei von"
 * als verneint ("nicht milchfrei" bleibt `milk`); "ohne", "vegan" und die übrigen
 * Präfixe wirken weiter.
 *
 * "vegan…" und "pflanzlich…" verneinen nur tierische Keys (`ANIMAL_KEYS`):
 * "vegane Mandelcreme" meldet weiter `nuts`.
 *
 * Bekannte Grenze: "gluten- und laktosefreie Nudeln" zerfällt an `und` in
 * "gluten" und "laktosefreie nudeln"; `gluten` ohne Negation trifft. Das ist die
 * sichere Richtung (False Positive).
 */
export function scanText(text: string): AllergenKey[] {
  return [...scanLevels(text, "ingredient").keys()];
}

/**
 * Nennt der Text ein Milchprodukt, das nicht als laktosefrei bezeichnet ist?
 *
 * Ein Teilstück zählt nur, wenn beide Listen treffen: Die Milch-Liste kennt
 * „laktosefrei" nicht (für die Allergie bleibt laktosefreie Milch Milch), die
 * Laktose-Liste ließe „milchfreier Käse" stehen. Teilstücke, die Sperre durch
 * „nicht", „not", „kein…" usw. und die Grenze am Komma gelten wie in `scanText`:
 * „laktosefreie Sahne, Butter" in einer Zutat verliert den Treffer.
 */
export function scanLactose(text: string): boolean {
  const revoked = isRevoked(text);
  const phrases = phrasesOf(text);
  return segments(text).some(
    (part) =>
      scanSegment(part, FOLDED_MILK_SPEC, phrases, revoked, "ingredient") !== null &&
      scanSegment(part, FOLDED_LACTOSE_SPEC, phrases, revoked, "ingredient") !== null,
  );
}

/**
 * Ein Eintrag pro Key mit der höchsten Stufe über alle Texte. Bei Gleichstand
 * bleibt der erste, deshalb kommt Deutsch vor Englisch.
 */
function strongestMatches(texts: readonly (string | undefined)[], scope: Scope): TermMatch[] {
  const best = new Map<AllergenKey, TermMatch>();

  for (const text of texts) {
    const evidence = text?.trim();
    if (!evidence) continue;

    for (const [key, level] of scanLevels(evidence, scope)) {
      const seen = best.get(key);
      // `evidence` ist die Variante, die den Treffer AUSGELÖST hat — nicht
      // pauschal die deutsche. Sonst zeigte die Fehlersuche auf eine Zutat, die
      // gar nichts ausgelöst hat.
      if (!seen || isStronger(level, seen.level)) best.set(key, { key, level, evidence });
    }
  }

  return [...best.values()];
}

/**
 * Beide Sprachvarianten werden gescannt: ein Rezept aus dem Crawler kann
 * englische Zutatennamen führen, und `localize()` fällt sprachübergreifend
 * zurück — der Klassifizierer muss das auch tun.
 */
export function scanIngredients(ingredients: readonly Ingredient[]): TermMatch[] {
  return strongestMatches(
    ingredients.flatMap(({ name }) => [name.de, name.en]),
    "ingredient",
  );
}

/** Wie `scanIngredients`, aber für den Gerichtsnamen samt `AllergenSpec.dish`. */
export function scanTitle(title: LocalizedText): TermMatch[] {
  return strongestMatches([title.de, title.en], "dish");
}
