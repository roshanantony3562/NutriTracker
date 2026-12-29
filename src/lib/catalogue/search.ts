/**
 * Catalogue search helpers (pure, unit-tested). `fuzzy.ts` finds the matching foods for the words of
 * `searchTokens` and orders them with `rankFood`.
 */
import type { Prisma } from "@prisma/client";
import { BROWSE_BY_KEY } from "./taxonomy";

const STOP = new Set(["a", "an", "and", "the", "of", "with", "in", "on", "or", "for", "to", "style"]);

/** Lower-cased search words (max 5), stop words dropped. "Chicken curry with rice" → ["chicken", "curry", "rice"]. */
export function searchTokens(q: string): string[] {
  return q
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0 && !STOP.has(t))
    .slice(0, 5);
}

/** Restrict to one of the 22 browse groups (a cuisine or a food group). Unknown keys filter nothing. */
export function groupWhere(group: string | null | undefined): Prisma.FoodWhereInput {
  const g = group ? BROWSE_BY_KEY[group] : undefined;
  if (!g) return {};
  return g.kind === "cuisine" ? { region: { in: g.values } } : { category: { in: g.values } };
}

/** The same restriction as `groupWhere`, for foods already in memory. */
export function inGroup(f: { region: string | null; category: string }, group: string | null | undefined): boolean {
  const g = group ? BROWSE_BY_KEY[group] : undefined;
  if (!g) return true;
  return g.kind === "cuisine" ? f.region !== null && g.values.includes(f.region) : g.values.includes(f.category);
}

export interface RankInput {
  name: string;
  localNames: string[];
  sourceId: string | null;
  mine: boolean;
}

const wordStart = (text: string, t: string) => new RegExp(`(^|[^a-z0-9])${t.replace(/[^a-z0-9]/g, "")}`).test(text);

/**
 * Higher = better. Exact and prefix matches on the name or a regional name come first; then
 * names where every word starts a word; the user's own foods and the hand-curated regional
 * catalogue get a boost so "puttu" or "sambar" are not buried under thousands of USDA rows;
 * shorter, plainer names win ties ("Banana, raw" before "Banana bread, with nuts, homemade").
 */
export function rankFood(f: RankInput, q: string, tokens: string[]): number {
  const query = q.trim().toLowerCase();
  const name = f.name.toLowerCase();
  const locals = f.localNames.map((l) => l.toLowerCase());
  const curated = !f.sourceId || f.sourceId.startsWith("curated:");
  let s = 0;
  if (query) {
    if (name === query || (curated && locals.includes(query))) s += 1000;
    // Dozens of USDA rows share one Indian name ("aloo"): keep them under the dishes, "Aloo gobi" first.
    else if (locals.includes(query)) s += 700;
    else if (name.startsWith(query) || locals.some((l) => l.startsWith(query))) s += 600;
  }
  if (tokens.length) {
    const hay = [name, ...locals].join(" | ");
    const starts = tokens.filter((t) => wordStart(hay, t)).length;
    s += (starts / tokens.length) * 300;
    if (wordStart(name.split(/[,(]/)[0], tokens[0])) s += 120; // first token in the main name part
  }
  if (f.mine) s += 250;
  if (curated) s += 200;
  s -= Math.min(name.length, 120) * 1.5;
  s -= (name.match(/,/g)?.length ?? 0) * 8;
  return s;
}

/** Short provenance tag shown on a search row. */
export function sourceTag(verified: boolean, mine: boolean): "Yours" | "Verified source" | "Estimate" {
  if (mine) return "Yours";
  return verified ? "Verified source" : "Estimate";
}
