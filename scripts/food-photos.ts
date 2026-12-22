/**
 * Food photo audit + fix: give foods a photo of *that exact food*, verified by Gemini, or none.
 *
 *   npm run photos:audit                 curated foods + every food in a meal log or suggestion
 *   npm run photos:audit -- --limit 20   stop after 20 foods (the run resumes from the cache)
 *   npm run photos:audit -- --redo       ignore earlier decisions and check every food again
 *   npm run photos:audit -- --audit-existing   re-audit already accepted photos with the strict second check
 *
 * Human review: scripts/food-photos.review.json lists photos a person rejected per food; they are
 * removed and never accepted for that food again.
 *
 * For each food:
 *   1. Gemini writes Wikimedia Commons search phrases for the exact food / variety.
 *   2. Commons is searched; only real photos (JPEG/PNG/WebP, ≥ 400 px) under an open licence
 *      (CC0, public domain, CC BY, CC BY-SA) are kept, with author + licence recorded.
 *   3. Gemini looks at each candidate image (the bytes we would ship) and answers whether its main
 *      subject is exactly this food. Only "exact" with confidence ≥ 0.8 goes on, to a second,
 *      adversarial audit (main subject? right variety/form? no text, people or several dishes?).
 *      Only a photo that passes both is accepted.
 *   4. Accepted photos are cropped to 640×480 into public/food/items/, credited in
 *      public/food/items/provenance.json, and mapped by food name in
 *      src/lib/catalogue/foodPhotos.ts. Foods with no verified photo get no entry: the app then
 *      shows its icon placeholder, never a look-alike.
 *
 * Nutrient values and food rows are never touched; this only reads the catalogue.
 * Decisions are cached in scripts/food-photos.cache.json so a run can stop and resume.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { GoogleGenAI } from "@google/genai";
import sharp from "sharp";
import { GEMINI_MODEL } from "../src/lib/ai/gemini";
import { prisma } from "../src/lib/db";
import { parseList } from "../src/lib/json";
import { foodPhotoKey } from "../src/lib/catalogue/foodPhotoKey";

const ROOT = process.cwd();
const OUT_DIR = join(ROOT, "public", "food", "items");
const CACHE = join(ROOT, "scripts", "food-photos.cache.json");
const MAP_FILE = join(ROOT, "src", "lib", "catalogue", "foodPhotos.ts");
const PROVENANCE = join(OUT_DIR, "provenance.json");
const REPORT = join(ROOT, "docs", "FOOD_PHOTO_AUDIT.md");
const UA = "Vital-image-audit/1.0 (local development script)";
const MIN_CONFIDENCE = 0.8;
const MAX_CANDIDATES = 8;

const args = process.argv.slice(2);
const LIMIT = Number(args[args.indexOf("--limit") + 1]) || Infinity;
const REDO = args.includes("--redo");
const AUDIT_EXISTING = args.includes("--audit-existing");

/* ------------------------------------------------------------------ */
/* Types + cache                                                        */
/* ------------------------------------------------------------------ */

interface FoodRow {
  name: string;
  localNames: string[];
  category: string;
  region: string | null;
}
interface Verdict {
  candidate: string;
  verdict: "exact" | "similar" | "different" | "unclear";
  confidence: number;
  shows: string;
}
interface Credit {
  origin: string;
  source: string;
  title: string;
  author: string;
  license: string;
  licenseUrl: string;
}
interface Decision {
  name: string;
  category: string;
  status: "verified" | "placeholder";
  file?: string;
  credit?: Credit;
  queries: string[];
  verdicts: Verdict[];
  checkedAt: string;
}
type Cache = Record<string, Decision>;

const cache: Cache = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, "utf8")) : {};
const saveCache = () => writeFileSync(CACHE, JSON.stringify(cache, null, 1));

/** Human review (scripts/food-photos.review.json): photos a person rejected for a food are never used for it. */
const REVIEW_FILE = join(ROOT, "scripts", "food-photos.review.json");
const review: Record<string, { rejected: string[]; reason: string }> = existsSync(REVIEW_FILE)
  ? Object.fromEntries(
      Object.entries(JSON.parse(readFileSync(REVIEW_FILE, "utf8")) as Record<string, { rejected: string[]; reason: string }>).filter(([k]) => !k.startsWith("_")),
    )
  : {};
const rejectedFor = (name: string) => new Set(review[foodPhotoKey(name)]?.rejected ?? []);

// A cached acceptance that a reviewer rejected is void: drop the file and check the food again.
for (const [k, d] of Object.entries(cache)) {
  if (d.status === "verified" && d.credit && rejectedFor(d.name).has(d.credit.title)) {
    if (d.file && existsSync(join(OUT_DIR, d.file))) rmSync(join(OUT_DIR, d.file));
    delete cache[k];
  }
}

/* ------------------------------------------------------------------ */
/* Gemini                                                               */
/* ------------------------------------------------------------------ */

const key = process.env.GEMINI_API_KEY?.trim();
if (!key) throw new Error("GEMINI_API_KEY is not set in .env");
const ai = new GoogleGenAI({ apiKey: key, httpOptions: { timeout: 60_000 } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Gemini call with patient retries for rate limits and brief outages. */
async function gemini(contents: Parameters<typeof ai.models.generateContent>[0]["contents"], schema: object, system: string): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents,
        config: { systemInstruction: system, temperature: 0, maxOutputTokens: 600, responseMimeType: "application/json", responseJsonSchema: schema },
      });
      return JSON.parse(res.text ?? "{}");
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (attempt >= 6 || (status && status < 500 && status !== 429)) throw e;
      const wait = status === 429 ? 20_000 * (attempt + 1) : 3_000 * (attempt + 1);
      console.warn(`  gemini ${status ?? "error"}, retrying in ${wait / 1000}s`);
      await sleep(wait);
    }
  }
}

function describe(f: FoodRow): string {
  return [
    `Food: ${f.name}`,
    f.localNames.length ? `Also called: ${f.localNames.join(", ")}` : "",
    `Food group: ${f.category.replace(/_/g, " ")}`,
    f.region ? `Cuisine / region: ${f.region}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

async function searchPhrases(f: FoodRow): Promise<string[]> {
  const out = (await gemini(
    describe(f),
    {
      type: "object",
      properties: { queries: { type: "array", maxItems: 4, items: { type: "string" } } },
      required: ["queries"],
    },
    `You help find a photo of one exact food on Wikimedia Commons. Give 2 to 4 short search phrases (2-4 words, English or the common local name in Latin script) that would find a photo whose main subject is exactly this food, including its variety or style when it matters (for example "Nendran banana", "Kerala fish curry", "puttu kadala"). No generic phrases like "food" or "Indian dish".`,
  )) as { queries?: unknown };
  const list = Array.isArray(out.queries) ? out.queries.filter((q): q is string => typeof q === "string" && q.trim().length > 1) : [];
  return [...new Set(list.map((q) => q.trim()))].slice(0, 4);
}

const VERIFY_SYSTEM = `You verify food photos for a nutrition app. A photo may be shown next to a food ONLY if its main subject is exactly that food.

Answer with one verdict:
- "exact": the main subject is clearly this food, and the same variety / style when the name specifies one (a Nendran banana must look like Nendran - long, thick, angular plantain - not a Cavendish; "Kerala fish curry" must be a fish curry, not any curry; "Idli" must show idli).
- "similar": a related food, a different variety, a dish where this food is only a small part, or the raw ingredient when a cooked dish is named (or the reverse).
- "different": another food, or not food.
- "unclear": too small, blurred, dark, cluttered, a collage, mostly people, text, packaging or a diagram.

Be strict: when unsure between exact and similar, answer similar. Confidence is your certainty in the verdict, 0 to 1. "shows" is a few words naming what the photo shows.`;

async function verify(f: FoodRow, image: Buffer, candidate: string): Promise<Verdict> {
  const out = (await gemini(
    [{ role: "user", parts: [{ inlineData: { mimeType: "image/jpeg", data: image.toString("base64") } }, { text: `${describe(f)}\n\nDoes this photo show exactly this food?` }] }],
    {
      type: "object",
      properties: {
        verdict: { type: "string", enum: ["exact", "similar", "different", "unclear"] },
        confidence: { type: "number" },
        shows: { type: "string" },
      },
      required: ["verdict", "confidence", "shows"],
      propertyOrdering: ["verdict", "confidence", "shows"],
    },
    VERIFY_SYSTEM,
  )) as Partial<Verdict>;
  const verdict = (["exact", "similar", "different", "unclear"] as const).includes(out.verdict as Verdict["verdict"]) ? (out.verdict as Verdict["verdict"]) : "unclear";
  const confidence = typeof out.confidence === "number" ? Math.max(0, Math.min(1, out.confidence)) : 0;
  return { candidate, verdict, confidence, shows: String(out.shows ?? "").slice(0, 120) };
}

/**
 * Second, adversarial check for a photo the first pass called "exact". Specific yes/no questions
 * catch what a single verdict missed in review (a Cavendish accepted as Nendran, a labelled
 * diagram, a thali plate, a vendor's stall). Every answer must be the safe one.
 */
async function audit(f: FoodRow, image: Buffer): Promise<{ pass: boolean; why: string }> {
  const out = (await gemini(
    [
      {
        role: "user",
        parts: [
          { inlineData: { mimeType: "image/jpeg", data: image.toString("base64") } },
          {
            text: `${describe(f)}\n\nA previous check said this photo shows exactly this food. Audit that claim critically. First describe precisely what is in the photo, then answer each question.`,
          },
        ],
      },
    ],
    {
      type: "object",
      properties: {
        description: { type: "string", description: "Precisely what the photo shows: the food, its form (raw, cooked, dish), variety and anything else visible." },
        mainSubjectIsThisFood: { type: "boolean", description: "Is this exact food the single main subject, filling most of the frame?" },
        varietyAndFormMatch: { type: "boolean", description: "Do the variety/style and form match the name exactly (e.g. Nendran vs other bananas, mackerel vs sardine, roasted vs boiled, cooked dish vs raw ingredient)? True if the name specifies none and the food matches." },
        hasTextLabelsOrDiagram: { type: "boolean", description: "Are there visible words, labels, arrows, prize cards, watermarks or diagram markings?" },
        peopleOrSceneDominate: { type: "boolean", description: "Do people, a shop, stall or market scene dominate the photo more than the food?" },
        severalDifferentDishes: { type: "boolean", description: "Does it show a plate or table of several different dishes, where this food is not clearly the main one?" },
      },
      required: ["description", "mainSubjectIsThisFood", "varietyAndFormMatch", "hasTextLabelsOrDiagram", "peopleOrSceneDominate", "severalDifferentDishes"],
      propertyOrdering: ["description", "mainSubjectIsThisFood", "varietyAndFormMatch", "hasTextLabelsOrDiagram", "peopleOrSceneDominate", "severalDifferentDishes"],
    },
    "You are a strict photo auditor for a nutrition app. Wrongly approving a photo of a different food or variety is much worse than rejecting a good one. When in doubt, answer in the way that rejects the photo.",
  )) as Record<string, unknown>;
  const fails = [
    out.mainSubjectIsThisFood !== true && "not the main subject",
    out.varietyAndFormMatch !== true && "variety/form differs",
    out.hasTextLabelsOrDiagram !== false && "text/labels",
    out.peopleOrSceneDominate !== false && "people/scene dominate",
    out.severalDifferentDishes !== false && "several dishes",
  ].filter(Boolean);
  return { pass: fails.length === 0, why: fails.length ? fails.join(", ") : String(out.description ?? "").slice(0, 120) };
}

/* ------------------------------------------------------------------ */
/* Wikimedia Commons                                                    */
/* ------------------------------------------------------------------ */

interface Candidate {
  title: string;
  page: string;
  thumb: string;
  credit: Credit;
}

const ALLOWED_LICENSE = /^(cc0|cc[- ]by(-sa)?[- ][0-9.]+|cc[- ]by(-sa)?|public domain|pd\b.*)/i;
const BAD_TITLE = /\b(map|logo|banknote|stamp|coin|diagram|chart|poster|menu|label|packag|advert|drawing|illustration|painting|sketch|icon|flag|seal|currency|svg)\b/i;
const strip = (html: string) => html.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

async function commonsSearch(q: string): Promise<Candidate[]> {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  for (const [k, v] of Object.entries({
    action: "query",
    format: "json",
    generator: "search",
    gsrnamespace: "6",
    gsrsearch: `${q} filetype:bitmap`,
    gsrlimit: "12",
    prop: "imageinfo",
    iiprop: "url|extmetadata|size|mime",
    iiurlwidth: "800",
  }))
    url.searchParams.set(k, v);
  let res: Response;
  for (let attempt = 0; ; attempt++) {
    res = await fetch(url, { headers: { "User-Agent": UA } });
    if (res.ok) break;
    // Commons rate-limits bursts: back off and try again rather than give up on the food.
    if (attempt >= 5 || (res.status !== 429 && res.status < 500)) throw new Error(`Commons search ${res.status}`);
    const wait = Number(res.headers.get("retry-after")) * 1000 || 10_000 * (attempt + 1);
    console.warn(`  commons ${res.status}, waiting ${Math.round(wait / 1000)}s`);
    await sleep(wait);
  }
  const data = (await res.json()) as { query?: { pages?: Record<string, { title: string; index?: number; imageinfo?: Record<string, unknown>[] }> } };
  const pages = Object.values(data.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const out: Candidate[] = [];
  for (const p of pages) {
    const ii = p.imageinfo?.[0] as
      | { mime?: string; width?: number; height?: number; thumburl?: string; descriptionurl?: string; extmetadata?: Record<string, { value?: string }> }
      | undefined;
    if (!ii?.thumburl || !/^image\/(jpeg|png|webp)$/.test(ii.mime ?? "")) continue;
    if ((ii.width ?? 0) < 400 || (ii.height ?? 0) < 300) continue;
    if (BAD_TITLE.test(p.title)) continue;
    const m = ii.extmetadata ?? {};
    const license = strip(m.LicenseShortName?.value ?? "");
    if (!ALLOWED_LICENSE.test(license)) continue;
    out.push({
      title: p.title.replace(/^File:/, ""),
      page: ii.descriptionurl ?? `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title)}`,
      thumb: ii.thumburl,
      credit: {
        origin: "Wikimedia Commons",
        source: ii.descriptionurl ?? "",
        title: p.title.replace(/^File:/, ""),
        author: strip(m.Artist?.value ?? "Unknown").slice(0, 160) || "Unknown",
        license,
        licenseUrl: m.LicenseUrl?.value ?? "",
      },
    });
  }
  return out;
}

async function download(url: string): Promise<Buffer> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (attempt >= 3 || (res.status !== 429 && res.status < 500)) throw new Error(`download ${res.status}`);
    await sleep(2000 * (attempt + 1));
  }
}

/** The exact bytes we would ship: 640×480, cropped on the most interesting region. */
const toShipped = (img: Buffer) => sharp(img).rotate().resize(640, 480, { fit: "cover", position: sharp.strategy.attention }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();

/* ------------------------------------------------------------------ */
/* One food                                                             */
/* ------------------------------------------------------------------ */

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);

async function processFood(f: FoodRow): Promise<Decision> {
  const verdicts: Verdict[] = [];
  const queries = await searchPhrases(f).catch(() => [] as string[]);
  const base = f.name.replace(/\(([^)]*)\)/g, " $1 ").replace(/\s+/g, " ").trim();
  const phrases = [...new Set([...queries, base])];

  const seen = new Set<string>();
  const rejected = rejectedFor(f.name);
  const candidates: Candidate[] = [];
  let searched = 0;
  for (const q of phrases) {
    if (candidates.length >= MAX_CANDIDATES) break;
    const found = await commonsSearch(q).then(
      (r) => (searched++, r),
      (e) => {
        console.warn(`  search "${q}" failed: ${(e as Error).message}`);
        return [] as Candidate[];
      },
    );
    for (const c of found.slice(0, 3)) {
      if (candidates.length >= MAX_CANDIDATES || seen.has(c.title) || rejected.has(c.title)) continue;
      seen.add(c.title);
      candidates.push(c);
    }
    await sleep(1200);
  }
  // Every search failed: that's a network problem, not "no photo exists". Don't record a decision.
  if (searched === 0) throw new Error("all Commons searches failed");

  for (const c of candidates) {
    let shipped: Buffer;
    try {
      await sleep(500);
      shipped = await toShipped(await download(c.thumb));
    } catch (e) {
      console.warn(`  skip ${c.title}: ${(e as Error).message}`);
      continue;
    }
    const v = await verify(f, shipped, c.title);
    verdicts.push(v);
    console.log(`  ${v.verdict.padEnd(9)} ${v.confidence.toFixed(2)}  ${c.title}  (${v.shows})`);
    if (v.verdict === "exact" && v.confidence >= MIN_CONFIDENCE) {
      const a = await audit(f, shipped);
      console.log(`  audit     ${a.pass ? "pass" : "FAIL"}  ${a.why}`);
      if (!a.pass) {
        verdicts[verdicts.length - 1] = { ...v, verdict: "similar", shows: `${v.shows} [audit: ${a.why}]`.slice(0, 160) };
        continue;
      }
      const file = `${slug(f.name)}-${createHash("sha1").update(c.title).digest("hex").slice(0, 6)}.jpg`;
      writeFileSync(join(OUT_DIR, file), shipped);
      return { name: f.name, category: f.category, status: "verified", file, credit: c.credit, queries: phrases, verdicts, checkedAt: new Date().toISOString() };
    }
  }
  return { name: f.name, category: f.category, status: "placeholder", queries: phrases, verdicts, checkedAt: new Date().toISOString() };
}

/* ------------------------------------------------------------------ */
/* Outputs                                                              */
/* ------------------------------------------------------------------ */

function writeOutputs() {
  const decisions = Object.values(cache).sort((a, b) => a.name.localeCompare(b.name));
  const verified = decisions.filter((d) => d.status === "verified" && d.file && existsSync(join(OUT_DIR, d.file)));

  const map = Object.fromEntries(verified.map((d) => [foodPhotoKey(d.name), `/food/items/${d.file}`]));
  writeFileSync(
    MAP_FILE,
    `/**\n * GENERATED by scripts/food-photos.ts — do not edit by hand.\n * Food name key (see foodPhotoKey) → a photo whose main subject Gemini verified is exactly that food.\n * Foods not listed have no verified photo and show their icon placeholder.\n */\nexport const FOOD_PHOTO: Readonly<Record<string, string>> = ${JSON.stringify(map, null, 2)};\n`,
  );

  writeFileSync(PROVENANCE, JSON.stringify(Object.fromEntries(verified.map((d) => [d.file, { food: d.name, ...d.credit, resized: "640×480 crop" }])), null, 2));

  const rows = decisions.map((d) => {
    const best = d.verdicts.find((v) => v.candidate === d.credit?.title) ?? d.verdicts[0];
    return `| ${d.name.replace(/\|/g, "/")} | ${d.category} | ${d.status === "verified" ? `✅ [${d.credit?.title}](${d.credit?.source}) — ${d.credit?.license}` : "Placeholder (no verified photo)"} | ${best ? `${best.verdict} ${best.confidence.toFixed(2)}: ${best.shows}` : "no candidates found"} | ${d.verdicts.length} |`;
  });
  mkdirSync(join(ROOT, "docs"), { recursive: true });
  writeFileSync(
    REPORT,
    `# Food photo audit\n\nGenerated by \`scripts/food-photos.ts\` (${new Date().toISOString().slice(0, 10)}).\n\n**Before:** every food showed one of 20 category photos (\`public/food/cat\`), so most foods displayed a different food (every fruit showed apples and bananas, every curry an egg curry).\n\n**Now:** a food shows a photo only when Gemini (${GEMINI_MODEL}) verified that the photo's main subject is exactly that food and variety (verdict "exact", confidence ≥ ${MIN_CONFIDENCE}). Photos come from Wikimedia Commons under open licences (credits in \`public/food/items/provenance.json\`). Every other food shows its icon placeholder.\n\n- Foods checked: ${decisions.length}\n- Verified photos: ${verified.length}\n- Placeholders: ${decisions.length - verified.length}\n- Foods not checked (USDA reference foods never logged or suggested): shown with the placeholder.\n\n| Food | Group | Result | Gemini verdict (accepted or best) | Candidates checked |\n|---|---|---|---|---|\n${rows.join("\n")}\n`,
  );
  console.log(`\nWrote ${verified.length} verified photos of ${decisions.length} foods checked.`);
}

/* ------------------------------------------------------------------ */
/* Main                                                                 */
/* ------------------------------------------------------------------ */

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const select = { name: true, localNames: true, category: true, region: true, kind: true } as const;
  const [curated, logged, suggested] = await Promise.all([
    prisma.food.findMany({ where: { createdById: null, OR: [{ sourceId: null }, { sourceId: { startsWith: "curated:" } }] }, select }),
    prisma.food.findMany({ where: { logItems: { some: {} } }, select }),
    prisma.food.findMany({ where: { suggestions: { some: {} } }, select }),
  ]);
  const byKey = new Map<string, FoodRow>();
  for (const f of [...curated, ...logged, ...suggested]) {
    if (f.kind === "product" || f.kind === "recipe") continue;
    const k = foodPhotoKey(f.name);
    if (!byKey.has(k)) byKey.set(k, { name: f.name, localNames: parseList(f.localNames), category: f.category, region: f.region });
  }
  // Hold photos accepted before the audit step to the same standard: audit each; failures are re-checked below.
  if (AUDIT_EXISTING) {
    const accepted = Object.entries(cache).filter(([, d]) => d.status === "verified" && d.file && existsSync(join(OUT_DIR, d.file)));
    console.log(`Auditing ${accepted.length} previously accepted photos…`);
    for (const [k, d] of accepted) {
      const f = byKey.get(k) ?? { name: d.name, localNames: [], category: d.category, region: null };
      const a = await audit(f, readFileSync(join(OUT_DIR, d.file!)));
      console.log(`  ${a.pass ? "pass" : "FAIL"}  ${d.name}: ${a.why}`);
      if (!a.pass) {
        rmSync(join(OUT_DIR, d.file!));
        delete cache[k];
        saveCache();
      }
    }
  }

  const todo = [...byKey.entries()].filter(([k]) => REDO || !cache[k]);
  console.log(`${byKey.size} foods in scope, ${todo.length} to check.`);

  let n = 0;
  for (const [k, f] of todo) {
    if (n++ >= LIMIT) break;
    console.log(`[${n}/${Math.min(todo.length, LIMIT)}] ${f.name}`);
    try {
      cache[k] = await processFood(f);
      saveCache();
    } catch (e) {
      console.error(`  failed: ${(e as Error).message} (will retry next run)`);
    }
  }
  writeOutputs();
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  saveCache();
  await prisma.$disconnect();
  process.exit(1);
});
