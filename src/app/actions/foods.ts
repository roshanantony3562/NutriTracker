"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { visibleFoodsWhere } from "@/lib/data";
import { prisma } from "@/lib/db";
import { parseNullableList } from "@/lib/json";
import { pickNutrients } from "@/lib/nutrition/calc";
import { combineAllergens, computeRecipe } from "@/lib/nutrition/recipe";
import { DIETS, MEAL_TYPES } from "@/lib/nutrition/types";
import type { ActionResult } from "./meals";

const DIET_ORDER = ["vegan", "vegetarian", "eggetarian", "non_vegetarian"] as const;

const recipeSchema = z.object({
  name: z.string().trim().min(2, "Name the recipe").max(80),
  servings: z.coerce.number().int().min(1).max(50),
  yieldGrams: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().positive().max(20000).nullable()),
  mealTypes: z.array(z.enum(MEAL_TYPES)).default([]),
  prepMinutes: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().min(0).max(600).nullable()),
  notes: z.string().max(500).optional(),
  ingredients: z
    .array(z.object({ foodId: z.string().min(1), grams: z.coerce.number().positive().max(10000) }))
    .min(1, "Add at least one ingredient")
    .max(30),
});

export async function createRecipe(input: z.input<typeof recipeSchema>): Promise<ActionResult & { foodId?: string }> {
  const user = await requireUser();
  const parsed = recipeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;

  const foods = await prisma.food.findMany({
    where: { AND: [{ id: { in: d.ingredients.map((i) => i.foodId) } }, visibleFoodsWhere(user.id)] },
    include: { nutrients: true },
  });
  const byId = new Map(foods.map((f) => [f.id, f]));
  if (d.ingredients.some((i) => !byId.get(i.foodId)?.nutrients)) return { ok: false, error: "One of the ingredients has no nutrition data" };

  const comp = computeRecipe(
    d.ingredients.map((i) => {
      const n = byId.get(i.foodId)!.nutrients!;
      return { grams: i.grams, referenceQty: n.referenceQty, nutrients: pickNutrients(n) };
    }),
    d.servings,
    d.yieldGrams,
  );
  const ingFoods = d.ingredients.map((i) => byId.get(i.foodId)!);
  // An ingredient with an unrecognised diet counts as non-vegetarian (most restrictive), never as vegan.
  const dietRank = (d: string) => {
    const i = DIET_ORDER.indexOf(d as (typeof DIET_ORDER)[number]);
    return i === -1 ? DIET_ORDER.length - 1 : i;
  };
  const diet = DIET_ORDER[Math.max(...ingFoods.map((f) => dietRank(f.diet)))];
  const allergens = combineAllergens(ingFoods.map((f) => parseNullableList(f.allergens)));

  const food = await prisma.food.create({
    data: {
      name: d.name,
      category: "recipe",
      kind: "recipe",
      diet,
      allergens: allergens === null ? null : JSON.stringify(allergens),
      ingredients: JSON.stringify(ingFoods.map((f) => f.name.toLowerCase())),
      ingredientsComplete: allergens !== null,
      mealTypes: JSON.stringify(d.mealTypes),
      prepMinutes: d.prepMinutes,
      source: "Calculated from your recipe ingredients (catalogue estimates)",
      createdById: user.id,
      nutrients: { create: { referenceQty: 100, ...comp.per100, source: "Calculated from recipe ingredients" } },
      servings: {
        create: [
          { label: "1 serving", grams: comp.servingGrams, isDefault: true },
          { label: "100 g", grams: 100 },
        ],
      },
      recipe: {
        create: {
          userId: user.id,
          servings: d.servings,
          yieldGrams: d.yieldGrams,
          notes: d.notes || null,
          ingredients: { create: d.ingredients.map((i) => ({ foodId: i.foodId, grams: i.grams })) },
        },
      },
    },
  });
  revalidatePath("/log");
  return { ok: true, foodId: food.id };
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

const optN = z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(0).max(5000).nullable());
const manualSchema = z.object({
  name: z.string().trim().min(2, "Enter the product name").max(100),
  brand: z.string().trim().max(60).optional(),
  type: z.enum(["packaged", "dish", "drink"]).default("packaged"),
  diet: z.enum(DIETS),
  servingSizeG: z.coerce.number().positive("Enter the label serving size").max(2000),
  unit: z.enum(["g", "ml"]),
  energyKcal: optN,
  proteinG: optN,
  carbsG: optN,
  fatG: optN,
  fibreG: optN,
  ironMg: optN,
  calciumMg: optN,
});

/**
 * Manual food entry: values are entered PER SERVING (from a pack label, a recipe card or a
 * restaurant menu) and stored privately for this user; blank fields stay unknown, never zero.
 */
export async function saveManualProduct(input: z.input<typeof manualSchema>): Promise<ActionResult & { foodId?: string }> {
  const user = await requireUser();
  const parsed = manualSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { name, brand, type, diet, servingSizeG, unit, ...perServing } = parsed.data;
  const source = type === "packaged" ? "Entered manually from the product label by the user" : "Entered manually by the user";
  const food = await prisma.food.create({
    data: {
      name: brand ? `${name} (${brand})` : name,
      category: type === "packaged" ? "packaged" : type === "drink" ? "beverage" : "mixed_dish",
      kind: type === "packaged" ? "product" : "food",
      diet,
      allergens: null,
      source,
      createdById: user.id,
      nutrients: { create: { referenceQty: servingSizeG, referenceUnit: unit, ...perServing, source } },
      servings: {
        create: [
          { label: `1 ${type === "packaged" ? "label " : ""}serving (${servingSizeG} ${unit})`, grams: servingSizeG, isDefault: true },
          { label: `100 ${unit}`, grams: 100 },
        ],
      },
    },
  });
  revalidatePath("/log");
  return { ok: true, foodId: food.id };
}
