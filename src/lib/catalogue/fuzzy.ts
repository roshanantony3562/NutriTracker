/**
 * Typo-tolerant food search (pure, unit-tested). `buildEntries` prepares the catalogue once; `searchEntries`
 * ranks it in memory, so a search needs no text scans in the database.
 *
 * Every search word must match a word of the food (name, regional names, food group or cuisine), in one of three ways:
 *   literal    the food's word contains what was typed
 *   spelling   same word, other spelling: a listed group ("bryani" / "biryani") or the same `foldWord` key
 *   fuzzy      a few typing errors away (Damerau-Levenshtein); tried only when nothing better exists for that word
 * The weakest word decides the food's tier: exact > starts with > partial > spelling > fuzzy. `rankFood` orders within a tier.
 */
import { type RankInput, rankFood, searchTokens } from "./search";

export const TIER = { exact: 5, starts: 4, partial: 3, spelling: 2, fuzzy: 1 } as const;
/** Larger than any difference between two `rankFood` scores, so a lower tier can never overtake a higher one. */
const TIER_STEP = 10_000;

/** Spellings of one word that `foldWord` cannot join by rule. Lower case, one word each. */
const SPELLINGS: readonly (readonly string[])[] = [
  ["biryani", "biriyani", "bryani", "briyani", "biriani", "briani", "beriyani", "biriyaani"],
  ["parotta", "porotta", "barotta", "borotta", "parota", "porota"],
  ["paratha", "parantha"],
  ["idli", "idly", "iddli", "iddly", "idlie", "idlis"],
  ["dosa", "dosai", "dhosa", "dose", "thosai", "dosha"],
  ["chapati", "chapathi", "chappathi", "chappati", "chapatti", "chapathy", "chappathy"],
  ["sambar", "sambhar", "sambaar", "saambar"],
  ["vada", "vadai", "wada"],
  ["poori", "puri"],
  ["puttu", "pittu", "putt"],
  ["idiyappam", "idiappam", "idiyapam", "edyappam", "idyappam"],
  ["payasam", "payasham", "paysam", "payesam"],
  ["pappadam", "papadam", "papad", "pappad", "poppadom", "papadum"],
  ["pulao", "pulav", "pilaf", "pilau", "pulavu"],
  ["thoran", "toran", "thoren"],
  ["avial", "aviyal", "aviyel"],
  ["chai", "chaya", "chaay"],
  ["yogurt", "yoghurt", "yoghourt"],
  ["omelette", "omelet", "omlet", "omlette", "amlet"],
  ["chilli", "chili", "chile", "chilly"],
  ["kebab", "kabab", "kabob", "kebob"],
  ["donut", "doughnut"],
  ["aval", "avil"],
  ["irachi", "erachi", "iracchi"],
  ["varuthathu", "porichathu"],
];

/** Different words that happen to share a sound key: never offered for each other. */
const NOT_THE_SAME = new Set("puree puri poori shake sake heat heath shelf self bits beets bell bhel thin theen late latte rush roos pack paak batter bater root ruth arbi arby full phool".split(" "));

/** Lower case, no accents, single spaces between words. */
export const normalise = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** A rough sound key: spellings that differ only in how Indian words are written in English share one key. */
export function foldWord(word: string): string {
  return word
    .replace(/aa/g, "a")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/ph/g, "f")
    .replace(/([tdbkgs])h/g, "$1")
    .replace(/ck|q/g, "k")
    .replace(/c(?!h)/g, "k")
    .replace(/w/g, "v")
    .replace(/i?y/g, "i")
    .replace(/(.)\1+/g, "$1");
}

/**
 * Edit distance where swapping two neighbouring letters counts as one mistake (optimal string alignment).
 * Returns Infinity as soon as the distance must exceed `max`.
 */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return Infinity;
  let before: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, before[j - 2] + 1);
      row.push(d);
      if (d < best) best = d;
    }
    if (best > max) return Infinity;
    before = prev;
    prev = row;
  }
  return prev[b.length] > max ? Infinity : prev[b.length];
}

/** Typing errors allowed for a word of this length: short words have too many neighbours. */
export const allowedErrors = (length: number) => (length < 4 ? 0 : length < 7 ? 1 : 2);

const GROUP_OF = new Map<string, number>();
SPELLINGS.forEach((g, i) => g.forEach((w) => GROUP_OF.set(w, i)));

export interface SearchSource {
  id: string;
  name: string;
  localNames: string[];
  category: string;
  region: string | null;
  kind: string;
  sourceId: string | null;
}

export interface SearchEntry<T extends SearchSource = SearchSource> {
  food: T;
  mine: boolean;
  name: string;
  locals: string[];
  /** Distinct words of the name, regional names, food group and cuisine. */
  words: string[];
}

export function buildEntries<T extends SearchSource>(foods: T[], mine = false): SearchEntry<T>[] {
  // One string object per distinct word keeps the index small.
  const pool = new Map<string, string>();
  const intern = (w: string) => pool.get(w) ?? (pool.set(w, w), w);
  return foods.map((food) => {
    const name = normalise(food.name);
    const locals = food.localNames.map(normalise);
    const words = [name, ...locals, normalise(food.category), normalise(food.region ?? "")].join(" ").split(" ").filter(Boolean);
    return { food, mine, name, locals, words: [...new Set(words.map(intern))] };
  });
}

/** Distinct words over all entries with their sound keys. Build it once per index. */
export function buildVocabulary(entries: SearchEntry[]): Map<string, string> {
  const v = new Map<string, string>();
  for (const e of entries) for (const w of e.words) if (!v.has(w)) v.set(w, foldWord(w));
  return v;
}

/** The same for every spelling of a word. */
const spellingKey = (w: string, vocab: Map<string, string>) => {
  const g = GROUP_OF.get(w);
  return g !== undefined ? `#${g}` : (vocab.get(w) ?? foldWord(w));
};
const phraseKey = (s: string, vocab: Map<string, string>) =>
  s
    .split(" ")
    .map((w) => spellingKey(w, vocab))
    .join(" ");

/** The best-known spelling, for "Did you mean". */
const usualSpelling = (w: string, vocab: Map<string, string>) => {
  const g = GROUP_OF.get(w);
  return g !== undefined && vocab.has(SPELLINGS[g][0]) ? SPELLINGS[g][0] : w;
};

interface WordMatch {
  tier: number;
  /** 0 = literal at the start of a word, 0.5 = inside a word, then the number of typing errors. */
  cost: number;
}

/** Which catalogue words a typed word may stand for. */
function matchWord(typed: string, vocab: Map<string, string>, fuzzy: boolean): Map<string, WordMatch> {
  const out = new Map<string, WordMatch>();
  const key = foldWord(typed);
  const group = GROUP_OF.get(typed);
  let good = false; // something starts with the typed letters, or is the same word in another spelling
  for (const [w, k] of vocab) {
    const at = w.indexOf(typed);
    if (at >= 0) {
      out.set(w, { tier: TIER.partial, cost: at === 0 ? 0 : 0.5 });
      if (at === 0) good = true;
    } else if ((group !== undefined && GROUP_OF.get(w) === group) || (typed.length >= 4 && w.length >= 4 && k === key && !(NOT_THE_SAME.has(typed) && NOT_THE_SAME.has(w)))) {
      out.set(w, { tier: TIER.spelling, cost: 0 });
      good = true;
    }
  }
  if (good || !fuzzy || typed.length < 4 || /\d/.test(typed)) return out;

  // Still typing: "chapp" already sounds like the start of "chapati".
  if (key.length >= 4) for (const [w, k] of vocab) if (!out.has(w) && k.startsWith(key)) out.set(w, { tier: TIER.spelling, cost: 0.5 });
  if ([...out.values()].some((m) => m.tier === TIER.spelling)) return out;

  const max = allowedErrors(typed.length);
  for (const [w, k] of vocab) {
    if (out.has(w) || w.length < 3) continue;
    // People rarely get the first letter wrong; accept it only in longer words.
    const sameStart = k[0] === key[0];
    if (!sameStart && typed.length < 6) continue;
    const limit = sameStart ? max : 1;
    const d = Math.min(editDistance(typed, w, limit), editDistance(key, k, Math.min(limit, allowedErrors(key.length))) + 0.25);
    if (d < w.length / 2) out.set(w, { tier: TIER.fuzzy, cost: d });
  }
  return out;
}

export interface SearchHit<T extends SearchSource> {
  food: T;
  tier: number;
  /** The food's own words that the typed words matched. */
  words: string[];
}

interface Scored<T extends SearchSource> extends SearchHit<T> {
  cost: number;
  score: number;
  /** The search with its misspelt words corrected. */
  corrected: string;
}

export interface SearchOutcome<T extends SearchSource> {
  hits: SearchHit<T>[];
  /** Corrected searches to offer; empty when what was typed matched as it is. */
  didYouMean: string[];
}

function run<T extends SearchSource>(entries: SearchEntry<T>[], vocab: Map<string, string>, q: string, tokens: string[], fuzzy: boolean): Scored<T>[] {
  const query = normalise(q);
  const queryKey = phraseKey(query, vocab);
  const maps = tokens.map((t) => matchWord(t, vocab, fuzzy));
  if (maps.some((m) => m.size === 0)) return [];
  const hits: Scored<T>[] = [];
  for (const e of entries) {
    let tier: number = TIER.partial;
    let cost = 0;
    const words: string[] = [];
    const fixed: string[] = [];
    for (const [i, m] of maps.entries()) {
      let best: WordMatch | undefined;
      let word = "";
      for (const w of e.words) {
        const x = m.get(w);
        if (x && (!best || x.tier > best.tier || (x.tier === best.tier && x.cost < best.cost))) {
          best = x;
          word = w;
        }
      }
      if (!best) break;
      words.push(word);
      fixed.push(best.tier < TIER.partial ? usualSpelling(word, vocab) : tokens[i]);
      cost += best.cost;
      if (best.tier < tier) tier = best.tier;
    }
    if (words.length < maps.length) continue;
    const input: RankInput = { name: e.food.name, localNames: e.food.localNames, sourceId: e.food.sourceId, mine: e.mine };
    let score: number;
    if (tier === TIER.partial) {
      const handPicked = e.mine || !e.food.sourceId || e.food.sourceId.startsWith("curated:");
      // Dozens of bulk rows share one Indian name ("aloo"), so for them that name counts as "starts with".
      if (e.name === query || (handPicked && e.locals.includes(query))) tier = TIER.exact;
      else if (e.name.startsWith(query) || e.locals.some((l) => l.startsWith(query))) tier = TIER.starts;
      // "parotta": Kerala Parotta is also called "Porotta", which is the whole search in another spelling.
      else if (handPicked && e.locals.some((l) => phraseKey(l, vocab) === queryKey)) tier = TIER.starts;
      score = rankFood(input, q, tokens);
    } else {
      // Rank as if the food's spelling had been typed, minus a penalty per typing error.
      score = rankFood(input, words.join(" "), words) - cost * 400;
    }
    hits.push({ food: e.food, tier, words, corrected: fixed.join(" "), cost, score: tier * TIER_STEP + score });
  }
  return hits;
}

/** "friedrice" → "fried rice", "chick en" → "chicken": the same letters with the space in another place. */
function respace(tokens: string[], vocab: Map<string, string>): string[] | null {
  for (let i = 0; i + 1 < tokens.length; i++) {
    const joined = tokens[i] + tokens[i + 1];
    if (vocab.has(joined)) return [...tokens.slice(0, i), joined, ...tokens.slice(i + 2)];
  }
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (vocab.has(t)) continue;
    for (let cut = t.length - 3; cut >= 3; cut--) {
      if (vocab.has(t.slice(0, cut)) && vocab.has(t.slice(cut))) return [...tokens.slice(0, i), t.slice(0, cut), t.slice(cut), ...tokens.slice(i + 1)];
    }
  }
  return null;
}

/** Best matches first. `fuzzy: false` keeps other spellings but accepts no typing errors. */
export function searchEntries<T extends SearchSource>(entries: SearchEntry<T>[], vocab: Map<string, string>, q: string, { fuzzy = true }: { fuzzy?: boolean } = {}): SearchOutcome<T> {
  const tokens = searchTokens(q);
  if (!tokens.length) return { hits: [], didYouMean: [] };
  let hits = run(entries, vocab, q, tokens, fuzzy);
  const literal = hits.some((h) => h.tier >= TIER.partial && h.cost < 0.5);
  let respaced: string[] | null = null;
  if (!literal && fuzzy) {
    respaced = respace(tokens, vocab);
    const again = respaced ? run(entries, vocab, respaced.join(" "), respaced, false) : [];
    if (again.length) hits = again;
    else respaced = null;
  }
  // Of the typing-error matches keep only the closest: with "chicken" one letter away, two letters away is noise.
  const closest = Math.min(...hits.filter((h) => h.tier === TIER.fuzzy).map((h) => h.cost));
  hits = hits.filter((h) => h.tier !== TIER.fuzzy || h.cost <= closest);
  hits.sort((a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name));

  let didYouMean: string[] = [];
  if (respaced) didYouMean = [respaced.join(" ")];
  else if (!literal) {
    const typed = tokens.join(" ");
    didYouMean = [...new Set(hits.filter((h) => h.tier < TIER.partial).map((h) => h.corrected))].filter((s) => s !== typed).slice(0, 3);
  }
  return { hits: hits.map(({ food, tier, words }) => ({ food, tier, words })), didYouMean };
}
