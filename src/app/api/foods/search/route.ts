import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { groupWhere, rankFood, searchTokens, sourceTag, tokensWhere } from "@/lib/catalogue/search";
import { visibleFoodsWhere } from "@/lib/data";
import { prisma } from "@/lib/db";
import { parseList } from "@/lib/json";

const PAGE = 30;
/** Candidate rows fetched before ranking; enough for any realistic query on a ~13k-row catalogue. */
const POOL = 400;

/**
 * FR-02: search by name, regional alias, food group or cuisine.
 *   q      free text (all words must match)
 *   group  one of the 22 browse keys (src/lib/catalogue/taxonomy.ts)
 *   offset paging, 30 per page
 *   kind   "ingredient" restricts to recipe ingredients
 */
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const sp = req.nextUrl.searchParams;
  const q = (sp.get("q") ?? "").trim().slice(0, 60);
  const tokens = searchTokens(q);
  const offset = Math.min(Math.max(0, Number.parseInt(sp.get("offset") ?? "0", 10) || 0), 600);
  const where = {
    AND: [
      visibleFoodsWhere(session.userId),
      sp.get("kind") === "ingredient" ? { kind: { in: ["ingredient", "food"] } } : {},
      groupWhere(sp.get("group")),
      tokens.length ? tokensWhere(tokens) : {},
    ],
  };
  const select = {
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
  };

  let rows;
  let hasMore: boolean;
  if (tokens.length) {
    // Rank in memory: SQLite LIKE can't order by relevance. Three bounded pools so a common word
    // ("rice") still surfaces the curated dish and the name-prefix matches among thousands of rows.
    const usda = { sourceId: { startsWith: "usda" } };
    const [own, prefix, rest] = await Promise.all([
      // NULL sourceId = original seed foods and the user's own foods. (NOT LIKE would drop NULLs in SQL.)
      prisma.food.findMany({ where: { AND: [where, { OR: [{ sourceId: null }, { sourceId: { startsWith: "curated:" } }] }] }, select, take: 200 }),
      prisma.food.findMany({ where: { AND: [where, usda, { name: { startsWith: tokens[0] } }] }, select, take: 200 }),
      prisma.food.findMany({ where: { AND: [where, usda] }, select, take: POOL }),
    ]);
    const seen = new Set<string>();
    const pool = [...own, ...prefix, ...rest].filter((f) => (seen.has(f.id) ? false : (seen.add(f.id), true)));
    const ranked = pool
      .map((f) => ({ f, s: rankFood({ name: f.name, localNames: parseList(f.localNames), sourceId: f.sourceId, mine: f.createdById === session.userId }, q, tokens) }))
      .sort((a, b) => b.s - a.s || a.f.name.localeCompare(b.f.name))
      .map((x) => x.f);
    rows = ranked.slice(offset, offset + PAGE);
    hasMore = ranked.length > offset + PAGE;
  } else {
    // Browsing: user's own and hand-curated foods first (NULL / "curated:" sort before "usda-…").
    const page = await prisma.food.findMany({ where, select, orderBy: [{ sourceId: "asc" }, { name: "asc" }], skip: offset, take: PAGE + 1 });
    hasMore = page.length > PAGE;
    rows = page.slice(0, PAGE);
  }

  // Per-100 figures for the list line; null stays null (unknown is never zero).
  const per100 = (v: number | null | undefined, ref: number) => (v === null || v === undefined || !ref ? null : Math.round((v / ref) * 1000) / 10);
  return NextResponse.json({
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
    nextOffset: offset + rows.length,
  });
}
