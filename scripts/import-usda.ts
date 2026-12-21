/**
 * Import USDA FoodData Central (public domain, CC0) into the local catalogue.
 *
 *   npm run import:usda -- <dir-with-unzipped-csv-folders>
 *
 * Expects the unzipped bulk CSV downloads from https://fdc.nal.usda.gov/download-datasets:
 *   - FoodData_Central_sr_legacy_food_csv_2018-04      (SR Legacy: lab-analysed reference foods → "verified source")
 *   - FoodData_Central_survey_food_csv_2024-10-31      (FNDDS survey foods: recipe-based dishes → "estimate")
 *
 * Rules kept from the rest of the app:
 *   - nutrient values are copied as published, per 100 g; a nutrient USDA doesn't list stays NULL (unknown), never 0
 *   - allergens are NULL (unknown) for every imported food, so they are never treated as allergy-safe
 *   - diet is inferred conservatively from the name/group; when unclear it is "unknown" (treated as non-vegetarian)
 *   - imported foods have no meal types, so the suggestion engine does not rank raw ingredients as meals
 *   - re-running is safe: rows are keyed by `Food.sourceId` and existing ones are skipped
 */
import { createReadStream, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { inferCuisine, inferDiet } from "../src/lib/catalogue/taxonomy";

const prisma = new PrismaClient();
const root = process.argv[2];
if (!root || !existsSync(root)) {
  console.error("Usage: npm run import:usda -- <folder containing the unzipped USDA CSV folders>");
  process.exit(1);
}

function findDir(prefix: string): string | null {
  const stack = [root];
  while (stack.length) {
    const d = stack.pop()!;
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      const p = join(d, e.name);
      if (e.name.startsWith(prefix)) return p;
      stack.push(p);
    }
  }
  return null;
}

/** Minimal RFC-4180 line parser (quoted fields, "" escapes). USDA rows never span lines. */
function parseLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

async function eachRow(file: string, fn: (r: Record<string, string>) => void) {
  const rl = createInterface({ input: createReadStream(file, "utf8"), crlfDelay: Infinity });
  let header: string[] | null = null;
  for await (const line of rl) {
    if (!line) continue;
    const cells = parseLine(line.replace(/^﻿/, ""));
    if (!header) {
      header = cells;
      continue;
    }
    const r: Record<string, string> = {};
    header.forEach((h, i) => (r[h] = cells[i] ?? ""));
    fn(r);
  }
}

// USDA nutrient ids (SR Legacy uses 4-digit ids, the FNDDS file uses the 3-digit nutrient numbers).
const NUTRIENT_MAP: Record<string, "energyKcal" | "proteinG" | "carbsG" | "fatG" | "fibreG" | "ironMg" | "calciumMg"> = {
  "1008": "energyKcal", "208": "energyKcal",
  "1003": "proteinG", "203": "proteinG",
  "1005": "carbsG", "205": "carbsG",
  "1004": "fatG", "204": "fatG",
  "1079": "fibreG", "291": "fibreG",
  "1089": "ironMg", "303": "ironMg",
  "1087": "calciumMg", "301": "calciumMg",
};
// Fallback energy ids when "Energy" (1008) is absent.
const ENERGY_FALLBACK = new Set(["2047", "2048"]);

type Nut = Partial<Record<(typeof NUTRIENT_MAP)[string], number>>;

interface Row {
  sourceId: string;
  name: string;
  category: string;
  region: string;
  diet: string;
  verified: boolean;
  source: string;
  nutrients: Nut;
  servings: { label: string; grams: number }[];
}

// SR Legacy food_category id → app food group. null = skip (baby food, branded, QC samples).
const SR_GROUP: Record<string, string | null> = {
  "1": "dairy_egg", "2": "ingredient", "3": null, "4": "ingredient", "5": "meat_poultry", "6": "soup_sauce", "7": "meat_poultry",
  "8": "grain_cereal", "9": "fruit", "10": "meat_poultry", "11": "vegetable", "12": "nuts_seeds", "13": "meat_poultry", "14": "beverage",
  "15": "seafood", "16": "legume", "17": "meat_poultry", "18": "bread", "19": "snack_dessert", "20": "grain_cereal", "21": "fast_food",
  "22": "mixed_dish", "23": "snack_dessert", "24": "mixed_dish", "25": "mixed_dish", "26": null, "27": null, "28": "beverage",
};

// FNDDS WWEIA category → [food group, default cuisine]. null = skip (infant foods, formula, human milk, uncategorised).
function fnddsGroup(w: number): [string, string | null] | null {
  if (w >= 9002 && w <= 9604) return null;
  if (w === 9999) return null;
  if (w === 1902) return ["beverage", null];
  if (w < 2000) return ["dairy_egg", null];
  if (w === 2402 || w === 2404) return ["seafood", null];
  if (w === 2502) return ["dairy_egg", null];
  if (w < 2800) return ["meat_poultry", null];
  if (w === 2804) return ["nuts_seeds", null];
  if (w < 3000) return ["legume", null];
  if (w === 3104) return ["vegetable", null];
  if (w === 3402 || w === 3404) return ["mixed_dish", "chinese"];
  if (w === 3406) return ["mixed_dish", null];
  if (w >= 3502 && w <= 3506) return ["mixed_dish", "mexican"];
  if (w === 3602) return ["fast_food", "italian"];
  if (w === 3702 || w === 3703 || w === 3704) return ["fast_food", "american"];
  if (w >= 3706 && w <= 3744) return ["fast_food", null];
  if (w >= 3804 && w <= 3808) return ["soup_sauce", null];
  if (w < 4000) return ["mixed_dish", null];
  if (w >= 4202 && w <= 4208) return ["bread", null];
  if (w < 5000) return ["grain_cereal", null];
  if (w < 6000) return ["snack_dessert", null];
  if (w < 6400) return ["fruit", null];
  if (w === 6804) return ["fast_food", "american"];
  if (w < 7000) return ["vegetable", null];
  if (w < 8000) return ["beverage", null];
  if (w <= 8012) return ["ingredient", null];
  if (w < 8800) return ["soup_sauce", null];
  if (w < 9000) return ["ingredient", null];
  if (w === 9802) return ["ingredient", null];
  return ["mixed_dish", null];
}

const num = (s: string) => (s === "" ? null : Number(s));
const fmtAmount = (s: string) => {
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? String(Math.round(n * 100) / 100) : "1";
};

async function loadNutrients(dir: string, ids: Set<string>): Promise<Map<string, Nut>> {
  const out = new Map<string, Nut>();
  const fallback = new Map<string, number>();
  await eachRow(join(dir, "food_nutrient.csv"), (r) => {
    if (!ids.has(r.fdc_id)) return;
    const key = NUTRIENT_MAP[r.nutrient_id];
    const amount = num(r.amount);
    if (amount === null || !Number.isFinite(amount)) return;
    if (key) {
      const n = out.get(r.fdc_id) ?? {};
      n[key] = amount;
      out.set(r.fdc_id, n);
    } else if (ENERGY_FALLBACK.has(r.nutrient_id) && !fallback.has(r.fdc_id)) {
      fallback.set(r.fdc_id, amount);
    }
  });
  for (const [id, kcal] of fallback) {
    const n = out.get(id) ?? {};
    if (n.energyKcal === undefined) n.energyKcal = kcal;
    out.set(id, n);
  }
  return out;
}

async function loadSr(dir: string): Promise<Row[]> {
  const units = new Map<string, string>();
  await eachRow(join(dir, "measure_unit.csv"), (r) => units.set(r.id, r.name));
  const foods: { id: string; name: string; group: string }[] = [];
  await eachRow(join(dir, "food.csv"), (r) => {
    const group = SR_GROUP[r.food_category_id];
    if (!group) return;
    const g = /^fast foods?,/i.test(r.description) ? "fast_food" : group;
    foods.push({ id: r.fdc_id, name: r.description, group: g });
  });
  const ids = new Set(foods.map((f) => f.id));
  const nutrients = await loadNutrients(dir, ids);
  const portions = new Map<string, { label: string; grams: number }[]>();
  await eachRow(join(dir, "food_portion.csv"), (r) => {
    if (!ids.has(r.fdc_id)) return;
    const grams = Number(r.gram_weight);
    if (!(grams > 0)) return;
    const unit = units.get(r.measure_unit_id);
    const base = !unit || unit === "undetermined" ? `${fmtAmount(r.amount)} ${r.modifier || "serving"}` : `${fmtAmount(r.amount)} ${unit}${r.modifier ? `, ${r.modifier}` : ""}`;
    const list = portions.get(r.fdc_id) ?? [];
    if (list.length < 6) list.push({ label: base.trim().slice(0, 80), grams: Math.round(grams * 10) / 10 });
    portions.set(r.fdc_id, list);
  });
  return foods.map((f) => ({
    sourceId: `usda-sr:${f.id}`,
    name: f.name,
    category: f.group,
    region: inferCuisine(f.name) ?? (f.group === "fast_food" ? "american" : "general"),
    diet: inferDiet(f.name, f.group),
    verified: true,
    source: `USDA FoodData Central, SR Legacy (2018), FDC ID ${f.id}. Public domain.`,
    nutrients: nutrients.get(f.id) ?? {},
    servings: portions.get(f.id) ?? [],
  }));
}

async function loadFndds(dir: string): Promise<Row[]> {
  const wweia = new Map<string, number>();
  await eachRow(join(dir, "survey_fndds_food.csv"), (r) => wweia.set(r.fdc_id, Number(r.wweia_category_number)));
  const foods: { id: string; name: string; group: string; cuisine: string | null }[] = [];
  await eachRow(join(dir, "food.csv"), (r) => {
    const g = fnddsGroup(wweia.get(r.fdc_id) ?? 9999);
    if (!g) return;
    foods.push({ id: r.fdc_id, name: r.description, group: g[0], cuisine: g[1] });
  });
  const ids = new Set(foods.map((f) => f.id));
  const nutrients = await loadNutrients(dir, ids);
  const portions = new Map<string, { label: string; grams: number }[]>();
  await eachRow(join(dir, "food_portion.csv"), (r) => {
    if (!ids.has(r.fdc_id)) return;
    const grams = Number(r.gram_weight);
    const label = r.portion_description.trim();
    if (!(grams > 0) || !label || /quantity not specified/i.test(label)) return;
    const list = portions.get(r.fdc_id) ?? [];
    if (list.length < 6) list.push({ label: label.slice(0, 80), grams: Math.round(grams * 10) / 10 });
    portions.set(r.fdc_id, list);
  });
  return foods.map((f) => ({
    sourceId: `usda-fndds:${f.id}`,
    name: f.name,
    category: f.group,
    region: inferCuisine(f.name) ?? f.cuisine ?? "general",
    diet: inferDiet(f.name, f.group),
    verified: false,
    source: `USDA FoodData Central, FNDDS 2021-2023 survey food, FDC ID ${f.id}. Recipe-based estimate. Public domain.`,
    nutrients: nutrients.get(f.id) ?? {},
    servings: portions.get(f.id) ?? [],
  }));
}

async function save(rows: Row[], label: string) {
  const prior = await prisma.food.findMany({
    where: { sourceId: { in: rows.map((r) => r.sourceId) } },
    select: { id: true, sourceId: true, diet: true, region: true, category: true },
  });
  const existing = new Set(prior.map((f) => f.sourceId));
  // Re-run after a taxonomy change: re-classify existing rows (nutrient values are never touched).
  const byId = new Map(rows.map((r) => [r.sourceId, r]));
  const changed = prior.filter((f) => {
    const r = byId.get(f.sourceId!)!;
    return r.diet !== f.diet || r.region !== f.region || r.category !== f.category;
  });
  for (let i = 0; i < changed.length; i += 400) {
    await prisma.$transaction(
      changed.slice(i, i + 400).map((f) => {
        const r = byId.get(f.sourceId!)!;
        return prisma.food.update({ where: { id: f.id }, data: { diet: r.diet, region: r.region, category: r.category } });
      }),
    );
  }
  if (changed.length) console.log(`${label}: re-classified ${changed.length} existing foods.`);
  // A food with no energy/protein/carbs/fat value at all is not useful for logging; skip it.
  const todo = rows.filter(
    (r) => !existing.has(r.sourceId) && ["energyKcal", "proteinG", "carbsG", "fatG"].some((k) => r.nutrients[k as keyof Nut] !== undefined),
  );
  let done = 0;
  for (let i = 0; i < todo.length; i += 400) {
    const batch = todo.slice(i, i + 400).map((r) => ({ ...r, id: randomUUID() }));
    await prisma.$transaction([
      prisma.food.createMany({
        data: batch.map((r) => ({
          id: r.id,
          name: r.name,
          category: r.category,
          kind: "food",
          diet: r.diet,
          allergens: null,
          ingredients: "[]",
          ingredientsComplete: false,
          mealTypes: "[]",
          region: r.region,
          source: r.source,
          sourceId: r.sourceId,
          verified: r.verified,
        })),
      }),
      prisma.foodNutrient.createMany({
        data: batch.map((r) => ({
          foodId: r.id,
          referenceQty: 100,
          referenceUnit: "g",
          energyKcal: r.nutrients.energyKcal ?? null,
          proteinG: r.nutrients.proteinG ?? null,
          carbsG: r.nutrients.carbsG ?? null,
          fatG: r.nutrients.fatG ?? null,
          fibreG: r.nutrients.fibreG ?? null,
          ironMg: r.nutrients.ironMg ?? null,
          calciumMg: r.nutrients.calciumMg ?? null,
          source: r.source,
        })),
      }),
      prisma.foodServing.createMany({
        data: batch.flatMap((r) => [
          ...r.servings.map((s, j) => ({ foodId: r.id, label: s.label, grams: s.grams, isDefault: j === 0 })),
          { foodId: r.id, label: "100 g", grams: 100, isDefault: r.servings.length === 0 },
        ]),
      }),
    ]);
    done += batch.length;
  }
  console.log(`${label}: ${rows.length} read, ${existing.size} already present, ${done} imported, ${rows.length - existing.size - done} skipped (no macro data).`);
}

async function main() {
  const sr = findDir("FoodData_Central_sr_legacy_food_csv");
  const fndds = findDir("FoodData_Central_survey_food_csv");
  if (!sr && !fndds) throw new Error("No USDA CSV folders found under " + root);
  if (sr) await save(await loadSr(sr), "SR Legacy");
  if (fndds) await save(await loadFndds(fndds), "FNDDS survey foods");
  console.log("Catalogue size now:", await prisma.food.count({ where: { createdById: null } }));
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
