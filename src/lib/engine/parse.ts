/**
 * Deterministic parser for typed or dictated meal descriptions (FR-09).
 * It only proposes CANDIDATE catalogue matches; the user must confirm food and portion.
 */

export interface ParseFood {
  id: string;
  name: string;
  localNames: string[];
}

/** Looks a food up: best matches first. `corrected` is the search with its spelling put right, when that was needed. */
export type FoodFinder = (query: string) => { foods: ParseFood[]; corrected?: string };

export interface ParsedPhrase {
  phrase: string;
  /** Number of servings; 1 when not stated or when an amount in g / ml was given. */
  quantity: number;
  quantityStated: boolean;
  /** An amount said in grams or millilitres ("250 g rice"). */
  amount: { value: number; unit: "g" | "ml" } | null;
  matches: { id: string; name: string; confidence: number }[];
}

/** The largest number of servings the portion picker accepts. */
export const MAX_QUANTITY = 50;
/** The largest stated amount, in g or ml: 50 servings of 100. */
const MAX_AMOUNT = 5000;

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, half: 0.5, quarter: 0.25,
};
const NUM = `\\d+(?:\\.\\d+)?|${Object.keys(NUMBER_WORDS).filter((w) => w !== "half" && w !== "quarter").join("|")}`;
const toNumber = (w: string) => (/^\d/.test(w) ? Number(w) : NUMBER_WORDS[w.toLowerCase()]);

const UNITS: Record<string, { unit: "g" | "ml"; times: number }> = {};
for (const w of ["g", "gm", "gms", "gram", "grams"]) UNITS[w] = { unit: "g", times: 1 };
for (const w of ["kg", "kgs", "kilo", "kilos"]) UNITS[w] = { unit: "g", times: 1000 };
for (const w of ["ml", "millilitre", "millilitres", "milliliter", "milliliters"]) UNITS[w] = { unit: "ml", times: 1 };
for (const w of ["l", "litre", "litres", "liter", "liters"]) UNITS[w] = { unit: "ml", times: 1000 };
const AMOUNT = new RegExp(`^(\\d+(?:\\.\\d+)?)\\s*(${Object.keys(UNITS).join("|")})\\b\\s*(.*)$`, "i");

const STOP = new Set(["of", "with", "some", "and", "the", "plate", "plates", "bowl", "bowls", "cup", "cups", "glass", "glasses", "piece", "pieces", "pc", "pcs"]);

function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t && !STOP.has(t))
    .map((t) => (t.length > 3 && t.endsWith("s") ? t.slice(0, -1) : t));
}

function similarity(phraseTokens: string[], candidate: string): number {
  const ct = tokens(candidate);
  if (!ct.length || !phraseTokens.length) return 0;
  const hits = ct.filter((t) => phraseTokens.some((p) => p === t || (Math.min(p.length, t.length) >= 4 && Math.abs(p.length - t.length) <= 2 && (t.startsWith(p) || p.startsWith(t))))).length;
  return hits / Math.max(ct.length, phraseTokens.length);
}

/** What a plain word means in a meal: "rice" is cooked rice, not the first of 400 rice dishes. */
const PLAIN: Record<string, string> = { rice: "White rice (cooked)", egg: "Boiled egg", tea: "Tea with milk & sugar", coffee: "Filter coffee with milk" };

/** How well a food fits: its name, its name without the part in brackets, or a regional name. */
const fit = (pt: string[], f: ParseFood) => Math.max(...[f.name, f.name.split("(")[0], ...f.localNames].map((n) => similarity(pt, n)));

/** "one and a half cup" → "1.5 cup", "half a dosa" → "0.5 dosa", so "and" inside a number doesn't split the phrase. */
function writeNumbers(text: string): string {
  return text
    .replace(/½/g, " 1/2")
    .replace(/¼/g, " 1/4")
    .replace(new RegExp(`\\b(${NUM})\\s+(?:and\\s+(?:a\\s+)?)?(half|quarter|1/2|1/4)\\b`, "gi"), (_, n: string, part: string) => String(toNumber(n) + (/half|2/i.test(part) ? 0.5 : 0.25)))
    .replace(/\b(?:half(?:\s+an?)?|1\/2)\b/gi, "0.5")
    .replace(/\b(?:quarter(?:\s+an?)?|1\/4)\b/gi, "0.25");
}

/** Takes the number or amount off the front of a phrase. */
function readQuantity(phrase: string): Pick<ParsedPhrase, "quantity" | "quantityStated" | "amount"> & { rest: string } {
  const a = phrase.match(AMOUNT);
  if (a) {
    const u = UNITS[a[2].toLowerCase()];
    const value = Number(a[1]) * u.times;
    if (value > 0 && value <= MAX_AMOUNT) return { quantity: 1, quantityStated: true, amount: { value, unit: u.unit }, rest: a[3] };
    return { quantity: 1, quantityStated: false, amount: null, rest: a[3] };
  }
  const m = phrase.match(/^(\d+(?:\.\d+)?|[a-z]+)\s+(.*)$/i);
  const n = m ? toNumber(m[1]) : undefined;
  if (!m || n === undefined) return { quantity: 1, quantityStated: false, amount: null, rest: phrase };
  if (!(n > 0) || n > MAX_QUANTITY) return { quantity: 1, quantityStated: false, amount: null, rest: m[2] };
  return { quantity: n, quantityStated: !["a", "an"].includes(m[1].toLowerCase()), amount: null, rest: m[2] };
}

export function parseMealText(text: string, find: FoodFinder, maxMatches = 3): ParsedPhrase[] {
  const read = (phrase: string): ParsedPhrase => {
    const { rest, ...quantity } = readQuantity(phrase);
    const said = tokens(rest);
    if (!said.length) return { phrase, ...quantity, matches: [] };
    const { foods, corrected } = find(said.join(" "));
    const pt = corrected ? tokens(corrected) : said;
    const plain = said.length === 1 ? PLAIN[said[0]] : undefined;
    const matches = [...(plain ? find(plain).foods.filter((f) => f.name === plain) : []), ...foods.filter((f) => f.name !== plain)]
      .map((f) => ({
        id: f.id,
        name: f.name,
        // A corrected spelling is a guess, so it never shows as 100%.
        confidence: f.name === plain ? 0.95 : fit(pt, f) * (corrected ? 0.9 : 1),
      }))
      .filter((x) => x.confidence >= 0.34)
      .sort((a, b) => b.confidence - a.confidence) // equal ones keep the finder's order
      .slice(0, maxMatches)
      .map((x) => ({ ...x, confidence: Math.round(x.confidence * 100) / 100 }));
    return { phrase, ...quantity, matches };
  };

  return writeNumbers(text)
    .split(/,|\+|&|\n|;/)
    .map((p) => p.trim().replace(/^(?:(?:i|we|had|ate|have|just)\s+)+/i, ""))
    .filter(Boolean)
    .flatMap((part) => {
      const pieces = part.split(/\b(?:and|with)\b/i).map((p) => p.trim()).filter(Boolean);
      if (pieces.length < 2) return pieces.map(read);
      // "Chicken curry with rice" and "kappa and fish curry" are dishes of their own; "porotta with beef curry" is two foods.
      const whole = read(part);
      const best = tokens(whole.matches[0]?.name ?? "");
      const allSaid = tokens(readQuantity(part).rest).every((t) => best.includes(t));
      const c = whole.matches[0]?.confidence ?? 0;
      return c === 1 || (c > 0.6 && allSaid) ? [whole] : pieces.map(read);
    })
    .slice(0, 10);
}
