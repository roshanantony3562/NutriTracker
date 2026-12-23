/**
 * Ranked catalogue search (server-only, hits the database). Shared by the search API and the
 * Gemini-assisted search on the Log page, so both order results the same way.
 */
import type { Prisma } from "@prisma/client";
import { visibleFoodsWhere } from "@/lib/data";
import { prisma } from "@/lib/db";
import { parseList } from "@/lib/json";
import { groupWhere, rankFood, searchTokens, tokensWhere } from "./search";

/** Candidate rows fetched before ranking; enough for any realistic query on a ~13k-row catalogue. */
const POOL = 400;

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

/** The filter every catalogue search starts from: visible to this user, plus the optional group / kind. */
export function catalogueWhere(userId: string, opts: { group?: string | null; kind?: string | null; tokens?: string[] } = {}): Prisma.FoodWhereInput {
  return {
    AND: [
      visibleFoodsWhere(userId),
      opts.kind === "ingredient" ? { kind: { in: ["ingredient", "food"] } } : {},
      groupWhere(opts.group),
      opts.tokens?.length ? tokensWhere(opts.tokens) : {},
    ],
  };
}

/**
 * Every food matching all words of `q`, best first. Rank in memory: SQL LIKE can't order by
 * relevance. Three bounded pools so a common word ("rice") still surfaces the curated dish and the
 * name-prefix matches among thousands of rows. Returns [] when `q` has no search words.
 */
export async function rankedFoods(userId: string, q: string, opts: { group?: string | null; kind?: string | null } = {}): Promise<FoodListRow[]> {
  const tokens = searchTokens(q);
  if (!tokens.length) return [];
  const where = catalogueWhere(userId, { ...opts, tokens });
  const usda = { sourceId: { startsWith: "usda" } };
  const [own, prefix, rest] = await Promise.all([
    // NULL sourceId = original seed foods and the user's own foods. (NOT LIKE would drop NULLs in SQL.)
    prisma.food.findMany({ where: { AND: [where, { OR: [{ sourceId: null }, { sourceId: { startsWith: "curated:" } }] }] }, select: FOOD_LIST_SELECT, take: 200 }),
    prisma.food.findMany({ where: { AND: [where, usda, { name: { startsWith: tokens[0], mode: "insensitive" } }] }, select: FOOD_LIST_SELECT, take: 200 }),
    prisma.food.findMany({ where: { AND: [where, usda] }, select: FOOD_LIST_SELECT, take: POOL }),
  ]);
  const seen = new Set<string>();
  const pool = [...own, ...prefix, ...rest].filter((f) => (seen.has(f.id) ? false : (seen.add(f.id), true)));
  return pool
    .map((f) => ({ f, s: rankFood({ name: f.name, localNames: parseList(f.localNames), sourceId: f.sourceId, mine: f.createdById === userId }, q, tokens) }))
    .sort((a, b) => b.s - a.s || a.f.name.localeCompare(b.f.name))
    .map((x) => x.f);
}
