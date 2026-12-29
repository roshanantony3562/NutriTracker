import { privateJson, readLimited, tooMany } from "@/lib/apiResponse";
import { getSession } from "@/lib/auth";
import { mealFinder } from "@/lib/catalogue/query";
import { parseMealText } from "@/lib/engine/parse";
import { parseLimiter } from "@/lib/sharedLimiter";

/** Deterministic, local parsing of a typed/dictated meal description. No third-party AI is called. */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return privateJson({ error: "Not signed in" }, 401);
  const wait = await parseLimiter.take(session.userId);
  if (wait > 0) return tooMany(wait);
  const raw = await readLimited(req, 8 * 1024);
  if (raw === null) return privateJson({ error: "Request too large" }, 413);
  let body: { text?: unknown } | null = null;
  try {
    body = JSON.parse(raw) as { text?: unknown } | null;
  } catch {
    /* not JSON: treated as empty below */
  }
  const text = typeof body?.text === "string" ? body.text.slice(0, 500) : "";
  if (!text.trim()) return privateJson({ phrases: [] });
  return privateJson({ phrases: parseMealText(text, await mealFinder(session.userId)) });
}
