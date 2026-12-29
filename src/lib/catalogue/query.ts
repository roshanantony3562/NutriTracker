/**
 * Ranked catalogue search (server-only, hits the database). Shared by the search API and the
 * Gemini-assisted search on the Log page, so both order results the same way.
 */
import type { Prisma } from "@prisma/client";
import { visibleFoodsWhere } from "@/lib/data";
import { prisma } from "@/lib/db";
import { parseList } from "@/lib/json";
import type { FoodFinder } from "@/lib/engine/parse";
import { buildEntries, buildVocabulary, type SearchEntry, searchEntries } from "./fuzzy";
import { groupWhere, inGroup, searchTokens } from "./search";

export const FOOD_LIST_SELECT = {
  id: true,
  name: true,
  localNames: true,
  category: true,
  kind: true,
  region: true,
  verified: true,
  sourceId: true,
  createdById: true,
  nutrients: { select: { energyKcal: true, proteinG: true, carbsG: true, fatG: true, referenceQty: true, referenceUnit: true } },
  servings: { select: { id: true, label: true, grams: true }, orderBy: [{ isDefault: "desc" as const }, { grams: "asc" as const }], take: 1 },
} satisfies Prisma.FoodSelect;

export type FoodListRow = Prisma.FoodGetPayload<{ select: typeof FOOD_LIST_SELECT }>;

/** The browsing filter: visible to this user, plus the optional group / kind. */
export function catalogueWhere(userId: string, opts: { group?: string | null; kind?: string | null } = {}): Prisma.FoodWhereInput {
  return {
    AND: [
      visibleFoodsWhere(userId),
      opts.kind === "ingredient" ? { kind: { in: ["ingredient", "food"] } } : {},
      groupWhere(opts.group),
    ],
  };
}

const INDEX_SELECT = { id: true, name: true, localNames: true, category: true, region: true, kind: true, sourceId: true } satisfies Prisma.FoodSelect;

async function loadEntries(where: Prisma.FoodWhereInput, mine: boolean): Promise<SearchEntry[]> {
  const foods = await prisma.food.findMany({ where, select: INDEX_SELECT });
  return buildEntries(
    foods.map((f) => ({ ...f, localNames: parseList(f.localNames) })),
    mine,
  );
}

interface Index {
  entries: SearchEntry[];
  vocab: Map<string, string>;
}

/** How long the names of the shared catalogue are kept before they are read again. */
const INDEX_TTL = 10 * 60_000;
let index: { data: Promise<Index>; at: number } | null = null;

/** Names of the SHARED catalogue only, kept in memory. One user's own foods must never enter this. */
function sharedIndex(): Promise<Index> {
  if (index && Date.now() - index.at < INDEX_TTL) return index.data;
  const data = loadEntries({ createdById: null }, false).then((entries) => ({ entries, vocab: buildVocabulary(entries) }));
  const mine = { data, at: Date.now() };
  index = mine;
  data.catch(() => {
    if (index === mine) index = null; // try again on the next search
  });
  return data;
}

/** Everything this user may find: their own foods, read fresh, and the shared catalogue. */
async function userIndex(userId: string): Promise<Index> {
  const [shared, own] = await Promise.all([sharedIndex(), loadEntries({ createdById: userId }, true)]);
  return { entries: [...own, ...shared.entries], vocab: own.length ? new Map([...shared.vocab, ...buildVocabulary(own)]) : shared.vocab };
}

/** The food search for the "Describe or speak" parser: dishes and products, no raw ingredients. */
export async function mealFinder(userId: string): Promise<FoodFinder> {
  const { entries, vocab } = await userIndex(userId);
  const eaten = entries.filter((e) => e.food.kind !== "ingredient");
  return (query) => {
    const { hits, didYouMean } = searchEntries(eaten, vocab, query);
    return { foods: hits.map((h) => h.food), corrected: didYouMean[0] };
  };
}

/** Call after changing a shared food's name, so this server finds it under the new one at once. */
export function forgetSearchIndex(): void {
  index = null;
}

export interface FoodSearchResult {
  /** The requested page, best match first. */
  rows: FoodListRow[];
  total: number;
  /** Corrected searches to offer when nothing matched as typed. */
  didYouMean: string[];
  /** Lower-case words to highlight in the rows. */
  highlight: string[];
}

/**
 * Typo-tolerant search over the shared catalogue and the user's own foods (rules in `fuzzy.ts`). Matching and
 * ranking run in memory; the database is asked for the user's own foods and for the rows of one page.
 */
export async function searchFoods(
  userId: string,
  q: string,
  opts: { group?: string | null; kind?: string | null; offset?: number; limit: number; fuzzy?: boolean },
): Promise<FoodSearchResult> {
  const tokens = searchTokens(q);
  if (!tokens.length) return { rows: [], total: 0, didYouMean: [], highlight: [] };
  const { entries, vocab } = await userIndex(userId);
  const allowed = (e: SearchEntry) => inGroup(e.food, opts.group) && (opts.kind !== "ingredient" || e.food.kind === "ingredient" || e.food.kind === "food");
  const { hits, didYouMean } = searchEntries(entries.filter(allowed), vocab, q, { fuzzy: opts.fuzzy });

  const offset = opts.offset ?? 0;
  const page = hits.slice(offset, offset + opts.limit);
  // `visibleFoodsWhere` again: the index may be a few minutes old, the database decides what may be shown.
  const found = page.length ? await prisma.food.findMany({ where: { AND: [{ id: { in: page.map((h) => h.food.id) } }, visibleFoodsWhere(userId)] }, select: FOOD_LIST_SELECT }) : [];
  const byId = new Map(found.map((f) => [f.id, f]));
  return {
    rows: page.flatMap((h) => byId.get(h.food.id) ?? []),
    total: hits.length,
    didYouMean,
    // Words matched inside a longer word are highlighted by what was typed, the others as a whole.
    highlight: [...new Set([...tokens, ...page.flatMap((h) => h.words.filter((w) => !tokens.some((t) => w.includes(t))))])],
  };
}
