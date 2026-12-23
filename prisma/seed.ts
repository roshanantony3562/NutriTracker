/* Seed: curated catalogue, one recipe, an admin account and a demo user with sample logs.
 * Run: npm run db:seed   (DESTRUCTIVE: wipes all tables first — local demo database only)
 */
import { PrismaClient } from "@prisma/client";
import { CATALOGUE_SOURCE, SEED_FOODS, SEED_RECIPE } from "../src/data/catalogue";
import { scaleNutrients, servingToGrams } from "../src/lib/nutrition/calc";
import { computeRecipe } from "../src/lib/nutrition/recipe";
import { GENERAL_REFERENCE } from "../src/lib/nutrition/reference";
import type { MealType, NutrientValues } from "../src/lib/nutrition/types";
import { addDays, todayIso } from "../src/lib/dates";
import { assertLocalDatabase } from "../scripts/local-db";
import { hashPassword } from "../src/lib/password";

const prisma = new PrismaClient();

function per100ToValues(n: (number | null)[]): NutrientValues {
  const [energyKcal, proteinG, carbsG, fatG, fibreG, ironMg, calciumMg] = n;
  return { energyKcal, proteinG, carbsG, fatG, fibreG, ironMg, calciumMg } as NutrientValues;
}

async function main() {
  assertLocalDatabase("the seed script (it wipes every table)");
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed: this wipes the database and creates logins with published passwords.");
  // Wipe (child tables first)
  await prisma.userFeedback.deleteMany();
  await prisma.mealSuggestion.deleteMany();
  await prisma.mealLogItem.deleteMany();
  await prisma.mealLog.deleteMany();
  await prisma.hydrationLog.deleteMany();
  await prisma.reminder.deleteMany();
  await prisma.foodReport.deleteMany();
  await prisma.recipeIngredient.deleteMany();
  await prisma.recipe.deleteMany();
  await prisma.product.deleteMany();
  await prisma.foodServing.deleteMany();
  await prisma.foodNutrient.deleteMany();
  await prisma.food.deleteMany();
  await prisma.nutritionGoal.deleteMany();
  await prisma.user.deleteMany();

  const idByKey = new Map<string, string>();
  const per100ByKey = new Map<string, NutrientValues>();

  for (const f of SEED_FOODS) {
    const values = per100ToValues(f.per100);
    per100ByKey.set(f.key, values);
    const food = await prisma.food.create({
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
        costInr: f.cost ?? null,
        prepMinutes: f.prep ?? null,
        region: f.region ?? null,
        source: CATALOGUE_SOURCE,
        verified: false,
        nutrients: {
          create: { referenceQty: 100, referenceUnit: f.unit ?? "g", ...values, source: CATALOGUE_SOURCE },
        },
        servings: {
          create: f.servings.map(([label, grams], i) => ({ label, grams, isDefault: i === 0 })),
        },
      },
    });
    idByKey.set(f.key, food.id);
  }

  // Recipe
  const comp = computeRecipe(
    SEED_RECIPE.ingredients.map(([key, grams]) => ({ grams, referenceQty: 100, nutrients: per100ByKey.get(key)! })),
    SEED_RECIPE.servings,
    SEED_RECIPE.yieldGrams,
  );
  const recipeFood = await prisma.food.create({
    data: {
      name: SEED_RECIPE.name,
      localNames: JSON.stringify(SEED_RECIPE.local),
      category: "recipe",
      kind: "recipe",
      diet: "vegan",
      allergens: JSON.stringify([]),
      ingredients: JSON.stringify(["black chickpeas", "onion", "tomato", "coconut", "coconut oil"]),
      ingredientsComplete: true,
      mealTypes: JSON.stringify(SEED_RECIPE.meals),
      costInr: SEED_RECIPE.cost,
      prepMinutes: SEED_RECIPE.prep,
      region: "kerala",
      source: "Calculated from recipe ingredients (catalogue estimates)",
      nutrients: { create: { referenceQty: 100, ...comp.per100, source: "Calculated from recipe ingredients" } },
      servings: { create: [{ label: "1 serving", grams: comp.servingGrams, isDefault: true }, { label: "100 g", grams: 100 }] },
      recipe: {
        create: {
          servings: SEED_RECIPE.servings,
          yieldGrams: SEED_RECIPE.yieldGrams,
          notes: "Soak chickpeas overnight; pressure cook; simmer with roasted coconut masala.",
          ingredients: { create: SEED_RECIPE.ingredients.map(([key, grams]) => ({ foodId: idByKey.get(key)!, grams })) },
        },
      },
    },
  });
  idByKey.set("recipe_kadala", recipeFood.id);

  // Users
  const goal = { ...GENERAL_REFERENCE, basis: "general_reference" };
  await prisma.user.create({
    data: {
      email: "admin@nutritrack.local",
      passwordHash: await hashPassword(process.env.SEED_ADMIN_PASSWORD || "admin1234"),
      name: "Catalogue Admin",
      role: "admin",
      onboarded: true,
      goal: { create: goal },
    },
  });
  const demo = await prisma.user.create({
    data: {
      email: "demo@nutritrack.local",
      passwordHash: await hashPassword("demo1234"),
      name: "Anu (demo)",
      dietPattern: "eggetarian",
      dislikes: JSON.stringify(["bitter gourd"]),
      allergies: JSON.stringify([]),
      budgetPerMealInr: 80,
      wellnessGoal: "more_protein",
      onboarded: true,
      goal: { create: goal },
      reminders: {
        create: [
          { type: "water", time: "11:00", label: "Water check", enabled: false, quietStart: "22:00", quietEnd: "07:00" },
          { type: "meal", time: "13:00", label: "Log lunch", enabled: false, quietStart: "22:00", quietEnd: "07:00" },
        ],
      },
    },
  });

  // Sample logs for the past 6 days + today's breakfast
  const today = todayIso();
  type Entry = [MealType, string, number, number?]; // meal, foodKey, qty, servingIndex
  const plans: Entry[][] = [
    [["breakfast", "idli", 1], ["breakfast", "sambar", 1], ["lunch", "mattarice", 1], ["lunch", "sambar", 1], ["lunch", "thoran", 1], ["dinner", "chapati", 2], ["dinner", "dal", 1]],
    [["breakfast", "puttu", 1], ["breakfast", "kadala", 1], ["lunch", "mattarice", 1], ["lunch", "fishcurry", 1], ["dinner", "dosa", 2], ["snack", "nendran", 1]],
    [["breakfast", "appam", 2], ["breakfast", "stew", 1], ["lunch", "mattarice", 1], ["lunch", "avial", 1], ["lunch", "curd", 1]],
    [["breakfast", "upma", 1], ["lunch", "whiterice", 1], ["lunch", "rasam", 1], ["lunch", "thoran", 1], ["dinner", "chapati", 2], ["dinner", "eggroast", 1], ["snack", "pazhampori", 1]],
    [["breakfast", "idli", 1], ["breakfast", "chutney", 1], ["lunch", "mattarice", 1], ["lunch", "sambar", 1], ["dinner", "kanji", 1], ["dinner", "cherupayar", 1]],
    [["breakfast", "dosa", 2], ["breakfast", "sambar", 1], ["lunch", "vegbiryani", 1], ["dinner", "parotta", 2], ["dinner", "eggroast", 1]],
    [["breakfast", "puttu", 1], ["breakfast", "kadala", 1], ["breakfast", "tea", 1]],
  ];
  for (let i = 0; i < plans.length; i++) {
    const date = addDays(today, i - (plans.length - 1));
    for (const [meal, key, qty, sIdx] of plans[i]) {
      const f = SEED_FOODS.find((x) => x.key === key)!;
      const [label, gramsPer] = f.servings[sIdx ?? 0];
      const grams = servingToGrams(qty, gramsPer);
      const n = scaleNutrients(per100ByKey.get(key)!, 100, grams);
      const log = await prisma.mealLog.upsert({
        where: { userId_date_mealType: { userId: demo.id, date, mealType: meal } },
        update: {},
        create: { userId: demo.id, date, mealType: meal },
      });
      await prisma.mealLogItem.create({
        data: { mealLogId: log.id, foodId: idByKey.get(key)!, foodName: f.name, servingLabel: label, servingQty: qty, grams, ...n, estimated: true, source: CATALOGUE_SOURCE },
      });
    }
    const water = i === plans.length - 1 ? [250] : [250, 500, 250, 500].slice(0, 2 + (i % 3));
    for (const ml of water) await prisma.hydrationLog.create({ data: { userId: demo.id, date, ml } });
  }

  console.log(`Seeded ${SEED_FOODS.length + 1} foods, 2 users, ${plans.length} days of demo logs.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
