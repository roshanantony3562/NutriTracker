/**
 * Add the curated catalogue extension (src/data/catalogue-extra.ts and catalogue-kerala.ts) to the local database.
 *
 *   npm run import:catalogue
 *
 * Additive and idempotent: each food is keyed by `Food.sourceId = "curated:<key>"`; existing rows and
 * foods whose name already exists in the shared catalogue are skipped. No user data is touched.
 */
import { PrismaClient } from "@prisma/client";
import { CATALOGUE_SOURCE } from "../src/data/catalogue";
import { EXTRA_FOODS } from "../src/data/catalogue-extra";
import { KERALA_FOODS } from "../src/data/catalogue-kerala";

const FOODS = [...EXTRA_FOODS, ...KERALA_FOODS];

const prisma = new PrismaClient();

async function main() {
  const existing = await prisma.food.findMany({ where: { createdById: null }, select: { name: true, sourceId: true } });
  const ids = new Set(existing.map((f) => f.sourceId).filter(Boolean));
  const names = new Set(existing.filter((f) => !f.sourceId?.startsWith("usda")).map((f) => f.name.toLowerCase()));
  let added = 0;
  for (const f of FOODS) {
    const sourceId = `curated:${f.key}`;
    if (ids.has(sourceId) || names.has(f.name.toLowerCase())) continue;
    const [energyKcal, proteinG, carbsG, fatG, fibreG, ironMg, calciumMg] = f.per100;
    await prisma.food.create({
      data: {
        name: f.name,
        localNames: JSON.stringify(f.local ?? []),
        category: f.category,
        kind: f.kind ?? "food",
        diet: f.diet,
        allergens: f.allergens === null ? null : JSON.stringify(f.allergens),
        ingredients: JSON.stringify(f.ingredients),
        ingredientsComplete: f.ingredientsComplete ?? false,
        mealTypes: JSON.stringify(f.meals),
        prepMinutes: f.prep ?? null,
        region: f.region ?? null,
        source: CATALOGUE_SOURCE,
        sourceId,
        verified: false,
        nutrients: {
          create: { referenceQty: 100, referenceUnit: f.unit ?? "g", energyKcal, proteinG, carbsG, fatG, fibreG, ironMg, calciumMg, source: CATALOGUE_SOURCE },
        },
        servings: { create: f.servings.map(([label, grams], i) => ({ label, grams, isDefault: i === 0 })) },
      },
    });
    added++;
  }
  console.log(`Curated extension: ${FOODS.length} defined, ${added} added, ${FOODS.length - added} already present.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
