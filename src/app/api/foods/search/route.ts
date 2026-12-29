import type { NextRequest } from "next/server";
import { privateJson } from "@/lib/apiResponse";
import { getSession } from "@/lib/auth";
import { catalogueWhere, FOOD_LIST_SELECT, searchFoods } from "@/lib/catalogue/query";
import { searchTokens, sourceTag } from "@/lib/catalogue/search";
import { prisma } from "@/lib/db";
import { parseList } from "@/lib/json";

const PAGE = 30;

/**
 * FR-02: search by name, regional alias, food group or cuisine.
 *   q      free text (all words must match; other spellings and typing errors are accepted, see fuzzy.ts)
 *   group  one of the 22 browse keys (src/lib/catalogue/taxonomy.ts)
 *   offset paging, 30 per page
 *   kind   "ingredient" restricts to recipe ingredients
 */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return privateJson({ error: "Not signed in" }, 401);

  const sp = req.nextUrl.searchParams;
  const q = (sp.get("q") ?? "").trim().slice(0, 60);
  const opts = { group: sp.get("group"), kind: sp.get("kind") };
  const offset = Math.min(Math.max(0, Number.parseInt(sp.get("offset") ?? "0", 10) || 0), 600);

  let rows;
  let hasMore: boolean;
  let didYouMean: string[] = [];
  let highlight: string[] = [];
  if (searchTokens(q).length) {
    const found = await searchFoods(session.userId, q, { ...opts, offset, limit: PAGE });
    ({ rows, didYouMean, highlight } = found);
    hasMore = found.total > offset + PAGE;
  } else {
    // Browsing: user's own and hand-curated foods first (NULL / "curated:" sort before "usda-…").
    const page = await prisma.food.findMany({
      where: catalogueWhere(session.userId, opts),
      select: FOOD_LIST_SELECT,
      orderBy: [{ sourceId: { sort: "asc", nulls: "first" } }, { name: "asc" }, { id: "asc" }],
      skip: offset,
      take: PAGE + 1,
    });
    hasMore = page.length > PAGE;
    rows = page.slice(0, PAGE);
  }

  // Per-100 figures for the list line; null stays null (unknown is never zero).
  const per100 = (v: number | null | undefined, ref: number) => (v === null || v === undefined || !ref ? null : Math.round((v / ref) * 1000) / 10);
  return privateJson({
    results: rows.map(({ nutrients: n, servings, createdById, ...rest }) => {
      const { sourceId, ...f } = rest;
      void sourceId; // internal key, not sent to the client
      const mine = createdById === session.userId;
      return {
        ...f,
        localNames: parseList(f.localNames),
        mine,
        sourceTag: sourceTag(f.verified, mine),
        defaultServing: servings[0] ?? null,
        per100: n
          ? {
              energyKcal: per100(n.energyKcal, n.referenceQty),
              proteinG: per100(n.proteinG, n.referenceQty),
              carbsG: per100(n.carbsG, n.referenceQty),
              fatG: per100(n.fatG, n.referenceQty),
              unit: n.referenceUnit,
            }
          : null,
      };
    }),
    hasMore,
    didYouMean,
    highlight,
    nextOffset: offset + rows.length,
  });
}
