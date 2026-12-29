"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import type { Prisma, User } from "@prisma/client";
import { visibleFoodsWhere } from "@/lib/data";
import { prisma } from "@/lib/db";
import { isId } from "@/lib/ids";
import { parseNullableList } from "@/lib/json";
import { pickNutrients } from "@/lib/nutrition/calc";
import { combineAllergens, computeRecipe } from "@/lib/nutrition/recipe";
import { impossibleNutrition } from "@/lib/nutrition/plausible";
import { DIETS, MEAL_TYPES } from "@/lib/nutrition/types";
import type { ActionResult } from "./meals";

const DIET_ORDER = ["vegan", "vegetarian", "eggetarian", "non_vegetarian"] as const;

const GRAMS = "Enter the weight of every ingredient in grams";

const recipeSchema = z.object({
  name: z.string().trim().min(2, "Name the recipe").max(80),
  servings: z.coerce.number({ message: "Enter 1 to 50 servings" }).int("Enter whole servings").min(1, "Enter 1 to 50 servings").max(50, "Enter 1 to 50 servings"),
  yieldGrams: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number({ message: "Enter the cooked weight in grams" }).positive("Enter the cooked weight in grams").max(20000, "The cooked weight can be at most 20,000 g").nullable()),
  mealTypes: z.array(z.enum(MEAL_TYPES)).default([]),
  prepMinutes: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number({ message: "Enter the prep time in minutes" }).int("Enter the prep time in whole minutes").min(0, "Enter the prep time in minutes").max(600, "Prep time can be at most 600 minutes").nullable()),
  notes: z.string().max(500).optional(),
  ingredients: z
    .array(z.object({ foodId: z.string().min(1), grams: z.coerce.number({ message: GRAMS }).positive(GRAMS).max(10000, "An ingredient can weigh at most 10,000 g") }))
    .min(1, "Add at least one ingredient")
    .max(30, "A recipe can have up to 30 ingredients"),
});

/** Checks the form and works out everything that is stored for a recipe, except whose it is. */
async function buildRecipe(user: User, input: unknown, recipeFoodId?: string) {
  const parsed = recipeSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (d.ingredients.some((i) => i.foodId === recipeFoodId)) return { ok: false as const, error: "A recipe can't be its own ingredient" };

  const foods = await prisma.food.findMany({
    where: { AND: [{ id: { in: d.ingredients.map((i) => i.foodId) } }, visibleFoodsWhere(user.id)] },
    include: { nutrients: true },
  });
  const byId = new Map(foods.map((f) => [f.id, f]));
  if (d.ingredients.some((i) => !byId.get(i.foodId)?.nutrients)) return { ok: false as const, error: "One of the ingredients has no nutrition data" };

  const comp = computeRecipe(
    d.ingredients.map((i) => {
      const n = byId.get(i.foodId)!.nutrients!;
      return { grams: i.grams, referenceQty: n.referenceQty, nutrients: pickNutrients(n) };
    }),
    d.servings,
    d.yieldGrams,
  );
  if (d.yieldGrams && impossibleNutrition(comp.totals, d.yieldGrams)) return { ok: false as const, error: "The cooked weight is too low for these ingredients. Check it, or leave it blank" };
  const ingFoods = d.ingredients.map((i) => byId.get(i.foodId)!);
  // An ingredient with an unrecognised diet counts as non-vegetarian (most restrictive), never as vegan.
  const dietRank = (d: string) => {
    const i = DIET_ORDER.indexOf(d as (typeof DIET_ORDER)[number]);
    return i === -1 ? DIET_ORDER.length - 1 : i;
  };
  const diet = DIET_ORDER[Math.max(...ingFoods.map((f) => dietRank(f.diet)))];
  const allergens = combineAllergens(ingFoods.map((f) => parseNullableList(f.allergens)));

  return {
    ok: true as const,
    food: {
      name: d.name,
      diet,
      allergens: allergens === null ? null : JSON.stringify(allergens),
      ingredients: JSON.stringify(ingFoods.map((f) => f.name.toLowerCase())),
      ingredientsComplete: allergens !== null,
      mealTypes: JSON.stringify(d.mealTypes),
      prepMinutes: d.prepMinutes,
    },
    nutrients: { referenceQty: 100, ...comp.per100, source: "Calculated from recipe ingredients" },
    servings: [
      { label: "1 serving", grams: comp.servingGrams, isDefault: true },
      { label: "100 g", grams: 100 },
    ],
    recipe: { servings: d.servings, yieldGrams: d.yieldGrams, notes: d.notes || null },
    ingredients: d.ingredients.map((i) => ({ foodId: i.foodId, grams: i.grams })),
  };
}

export async function createRecipe(input: z.input<typeof recipeSchema>): Promise<ActionResult & { foodId?: string }> {
  const user = await requireUser();
  const b = await buildRecipe(user, input);
  if (!b.ok) return b;
  const food = await prisma.food.create({
    data: {
      ...b.food,
      category: "recipe",
      kind: "recipe",
      source: "Calculated from your recipe ingredients (catalogue estimates)",
      createdById: user.id,
      nutrients: { create: b.nutrients },
      servings: { create: b.servings },
      recipe: { create: { userId: user.id, ...b.recipe, ingredients: { create: b.ingredients } } },
    },
  });
  revalidatePath("/log");
  return { ok: true, foodId: food.id };
}

const notYours = { ok: false as const, error: "You can only change foods you added yourself" };

/** Change one of the user's own recipes. Meals already logged keep the values they were logged with. */
export async function updateRecipe(foodId: string, input: z.input<typeof recipeSchema>): Promise<ActionResult & { foodId?: string }> {
  const user = await requireUser();
  if (!isId(foodId)) return notYours;
  const own = await prisma.food.findFirst({ where: { id: foodId, createdById: user.id, kind: "recipe" }, select: { recipe: { select: { id: true } } } });
  if (!own?.recipe) return notYours;
  const b = await buildRecipe(user, input, foodId);
  if (!b.ok) return b;
  await prisma.food.update({
    where: { id: foodId },
    data: {
      ...b.food,
      nutrients: { update: b.nutrients },
      servings: { deleteMany: {}, create: b.servings },
      recipe: { update: { ...b.recipe, ingredients: { deleteMany: {}, create: b.ingredients } } },
    },
  });
  revalidatePath("/", "layout");
  return { ok: true, foodId };
}

/** Delete one of the user's own foods or recipes. Meals already logged stay in the diary. */
export async function deleteOwnFood(foodId: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!isId(foodId)) return notYours;
  // Deleting an ingredient would silently change the recipe it is in.
  const usedIn = await prisma.recipeIngredient.findFirst({ where: { foodId, food: { createdById: user.id } }, select: { recipe: { select: { food: { select: { name: true } } } } } });
  if (usedIn) return { ok: false, error: `This food is an ingredient of your recipe “${usedIn.recipe.food.name}”. Remove it there first` };
  const { count } = await prisma.food.deleteMany({ where: { id: foodId, createdById: user.id } });
  if (!count) return notYours;
  revalidatePath("/", "layout");
  return { ok: true };
}

const reportSchema = z.object({ foodId: z.string().min(1), message: z.string().trim().min(5, "Describe what looks wrong").max(500) });

export async function reportFood(input: z.input<typeof reportSchema>): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const food = await prisma.food.findFirst({ where: { AND: [{ id: parsed.data.foodId }, visibleFoodsWhere(user.id)] } });
  if (!food) return { ok: false, error: "Food not found" };
  await prisma.foodReport.create({ data: { userId: user.id, ...parsed.data } });
  return { ok: true, message: "Thanks — an administrator will review this entry." };
}

const NUTRIENT_RANGE = "Nutrition values must be numbers from 0 to 5,000";
const optN = z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number({ message: NUTRIENT_RANGE }).min(0, NUTRIENT_RANGE).max(5000, NUTRIENT_RANGE).nullable());
const manualSchema = z.object({
  name: z.string().trim().min(2, "Enter the product name").max(170, "The name is too long"),
  brand: z.string().trim().max(60).optional(),
  type: z.enum(["packaged", "dish", "drink"]).default("packaged"),
  diet: z.enum(DIETS),
  servingSizeG: z.coerce.number({ message: "Enter the serving size" }).positive("Enter the serving size").max(2000, "The serving size can be at most 2,000"),
  unit: z.enum(["g", "ml"]),
  energyKcal: optN,
  proteinG: optN,
  carbsG: optN,
  fatG: optN,
  fibreG: optN,
  ironMg: optN,
  calciumMg: optN,
});

/** Checks the form and works out everything that is stored for a food entered by hand. */
function buildManual(input: unknown) {
  const parsed = manualSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0].message };
  const { name, brand, type, diet, servingSizeG, unit, ...perServing } = parsed.data;
  const wrong = impossibleNutrition(perServing, servingSizeG, unit);
  if (wrong) return { ok: false as const, error: `${wrong} Check the serving size and the values` };
  const source = type === "packaged" ? "Entered manually from the product label by the user" : "Entered manually by the user";
  return {
    ok: true as const,
    food: {
      name: brand ? `${name} (${brand})` : name,
      category: type === "packaged" ? "packaged" : type === "drink" ? "beverage" : "mixed_dish",
      kind: type === "packaged" ? "product" : "food",
      diet,
      source,
    } satisfies Prisma.FoodUpdateInput,
    nutrients: { referenceQty: servingSizeG, referenceUnit: unit, ...perServing, source },
    servings: [
      { label: `1 ${type === "packaged" ? "label " : ""}serving (${servingSizeG} ${unit})`, grams: servingSizeG, isDefault: true },
      { label: `100 ${unit}`, grams: 100 },
    ],
  };
}

/**
 * Manual food entry: values are entered PER SERVING (from a pack label, a recipe card or a
 * restaurant menu) and stored privately for this user; blank fields stay unknown, never zero.
 */
export async function saveManualProduct(input: z.input<typeof manualSchema>): Promise<ActionResult & { foodId?: string }> {
  const user = await requireUser();
  const b = buildManual(input);
  if (!b.ok) return b;
  const food = await prisma.food.create({
    data: { ...b.food, allergens: null, createdById: user.id, nutrients: { create: b.nutrients }, servings: { create: b.servings } },
  });
  revalidatePath("/log");
  return { ok: true, foodId: food.id };
}

/** Change a food the user entered by hand. Meals already logged keep the values they were logged with. */
export async function updateManualProduct(foodId: string, input: z.input<typeof manualSchema>): Promise<ActionResult & { foodId?: string }> {
  const user = await requireUser();
  if (!isId(foodId)) return notYours;
  const own = await prisma.food.findFirst({ where: { id: foodId, createdById: user.id, kind: { not: "recipe" } }, select: { id: true } });
  if (!own) return notYours;
  const b = buildManual(input);
  if (!b.ok) return b;
  await prisma.food.update({
    where: { id: foodId },
    data: { ...b.food, nutrients: { upsert: { create: b.nutrients, update: b.nutrients } }, servings: { deleteMany: {}, create: b.servings } },
  });
  revalidatePath("/", "layout");
  return { ok: true, foodId };
}
