import { describe, expect, it } from "vitest";
import { SEED_FOODS } from "@/data/catalogue";
import { EXTRA_FOODS } from "@/data/catalogue-extra";
import { KERALA_FOODS } from "@/data/catalogue-kerala";
import { buildEntries, buildVocabulary, editDistance, foldWord, searchEntries, type SearchSource, TIER } from "./fuzzy";
import { highlightParts } from "./highlight";

const usda = (name: string, localNames: string[] = []): SearchSource => ({ id: name, name, localNames, category: "mixed_dish", region: null, kind: "food", sourceId: "usda-sr:1" });
const foods: SearchSource[] = [
  ...[...SEED_FOODS, ...EXTRA_FOODS, ...KERALA_FOODS].map((f) => ({ id: f.key, name: f.name, localNames: f.local ?? [], category: f.category, region: f.region ?? null, kind: f.kind ?? "food", sourceId: `curated:${f.key}` })),
  ...["Biryani with meat", "Rice, fried, NFS", "Bread, chappatti or roti", "Chicken, NFS", "Tomato puree", "Milk, whole", "Broccoli, raw", "Paper dosa"].map((n) => usda(n)),
];
const entries = buildEntries(foods);
const vocab = buildVocabulary(entries);
const search = (q: string, opts?: { fuzzy?: boolean }) => searchEntries(entries, vocab, q, opts);
const names = (q: string, n = 10) => search(q).hits.slice(0, n).map((h) => h.food.name);

describe("typo-tolerant search", () => {
  it.each([
    ["Bryani", /biryani/i],
    ["Biriyani", /biryani/i],
    ["Biryani", /biryani/i],
    ["Chiken", /chicken/i],
    ["Porotta", /p[ao]rotta/i],
    ["Parotta", /parotta/i],
    ["Idly", /idli/i],
    ["Dosa", /dosa/i],
    ["Dosai", /dosa/i],
    ["Chapathi", /chapp?at/i],
    ["Fried Rice", /fried.*rice|rice.*fried/i],
    ["panner", /paneer/i],
    ["payasm", /payasam|kheer|pradhaman/i],
    ["friedrice", /fried rice|rice, fried/i],
    ["chiken biriyani", /chicken.*biryani|biryani.*chicken/i],
  ])("%s finds the food first", (q, expected) => {
    expect(names(q, 3).length).toBeGreaterThan(0);
    for (const n of names(q, 3)) expect(n).toMatch(expected);
  });

  it("orders exact, starts with, partial, other spelling, typing error", () => {
    for (const q of ["biriyani", "dosai", "chapathi", "rice", "chicken curry", "porotta", "bryani", "vegitable"]) {
      const tiers = search(q).hits.map((h) => h.tier);
      expect(tiers, q).toEqual([...tiers].sort((a, b) => b - a));
    }
    expect(search("chicken curry").hits[0]).toMatchObject({ tier: TIER.exact, food: { name: "Chicken curry" } });
    expect(search("bryani").hits[0].tier).toBe(TIER.spelling);
    expect(search("vegitable").hits[0].tier).toBe(TIER.fuzzy);
  });
  it("puts Kerala Parotta first for either spelling", () => {
    expect(names("porotta")[0]).toBe("Kerala Parotta");
    expect(names("parotta")[0]).toBe("Kerala Parotta");
  });

  it("offers a correction only when nothing matched as typed", () => {
    expect(search("bryani").didYouMean).toEqual(["biryani"]);
    expect(search("chiken curry").didYouMean).toEqual(["chicken curry"]);
    expect(search("friedrice").didYouMean).toEqual(["fried rice"]);
    for (const q of ["biryani", "biriyani", "dosa", "fried rice", "idly", "chick"]) expect(search(q).didYouMean, q).toEqual([]);
  });

  it("finds nothing for words that are not food", () => {
    for (const q of ["xyzabc", "qwerty", "laptop", "", "  ", "%%", "99999"]) expect(names(q), q).toEqual([]);
  });
  it("does not guess at very short words, and keeps correct words free of guesses", () => {
    expect(names("zzi")).toEqual([]);
    expect(search("milk").hits.every((h) => h.tier >= TIER.partial)).toBe(true);
    expect(names("puri", 50)).not.toContain("Tomato puree");
    expect(names("sambhar", 50)).toContain("Sambar");
  });
  it("can accept other spellings without typing errors", () => {
    expect(search("bryani", { fuzzy: false }).hits.length).toBeGreaterThan(0);
    expect(search("vegitable", { fuzzy: false }).hits).toEqual([]);
  });
  it("finds every hand-made food by its own name and regional names", () => {
    for (const e of entries) for (const n of [e.food.name, ...e.food.localNames]) if (/[a-z]/i.test(n)) expect(search(n).hits.some((h) => h.food.id === e.food.id), n).toBe(true);
  });
});

describe("building blocks", () => {
  it("counts a swap of neighbours as one error and stops early", () => {
    expect(editDistance("mlik", "milk", 2)).toBe(1);
    expect(editDistance("chiken", "chicken", 2)).toBe(1);
    expect(editDistance("rice", "rice", 0)).toBe(0);
    expect(editDistance("rice", "chicken", 2)).toBe(Infinity);
  });
  it("gives spellings of one word the same key", () => {
    for (const [a, b] of [["chapathi", "chappati"], ["biriyani", "biryani"], ["poori", "puri"], ["kheema", "keema"], ["chiken", "chicken"]]) expect(foldWord(a), a).toBe(foldWord(b));
  });
  it("splits text for highlighting without losing any of it", () => {
    expect(highlightParts("Chicken biryani", ["biryani"])).toEqual([{ text: "Chicken ", hit: false }, { text: "biryani", hit: true }]);
    expect(highlightParts("Idli (2 pc)", ["(", ".*", "i"])).toEqual([{ text: "Idli (2 pc)", hit: false }]);
  });
});
