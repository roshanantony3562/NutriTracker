import { round, scaleNutrients } from "./calc";
import { NUTRIENT_KEYS, type NutrientValues, emptyNutrients } from "./types";

export interface RecipeIngredientInput {
  grams: number;
  referenceQty: number;
  nutrients: NutrientValues; // per referenceQty
}

export interface RecipeComputation {
  totals: NutrientValues;
  totalRawGrams: number;
  yieldGrams: number;
  per100: NutrientValues;
  servingGrams: number;
  perServing: NutrientValues;
}

/**
 * Compute recipe nutrition from its ingredients.
 * Conservative rule: if ANY ingredient lacks a nutrient, the recipe value for that
 * nutrient is unknown (null) — a partial sum would understate it.
 */
export function computeRecipe(
  ingredients: RecipeIngredientInput[],
  servings: number,
  yieldGrams?: number | null,
): RecipeComputation {
  if (ingredients.length === 0) throw new Error("A recipe needs at least one ingredient");
  if (!Number.isInteger(servings) || servings < 1) throw new Error("Servings must be a whole number ≥ 1");

  const totals = emptyNutrients(0) as NutrientValues;
  let totalRawGrams = 0;
  for (const ing of ingredients) {
    if (!(ing.grams > 0)) throw new Error("Ingredient quantity must be positive");
    totalRawGrams += ing.grams;
    const scaled = scaleNutrients(ing.nutrients, ing.referenceQty, ing.grams);
    for (const k of NUTRIENT_KEYS) {
      const cur = totals[k];
      const v = scaled[k];
      totals[k] = cur === null || v === null ? null : cur + v;
    }
  }
  for (const k of NUTRIENT_KEYS) totals[k] = totals[k] === null ? null : round(totals[k] as number);

  const finalYield = yieldGrams && yieldGrams > 0 ? yieldGrams : totalRawGrams;
  const per100 = scaleNutrients(totals, finalYield, 100);
  const servingGrams = round(finalYield / servings);
  const perServing = scaleNutrients(totals, servings, 1);

  return { totals, totalRawGrams: round(totalRawGrams), yieldGrams: round(finalYield), per100, servingGrams, perServing };
}

/** Recipe allergens: union of ingredient allergens; unknown if any ingredient is unknown. */
export function combineAllergens(lists: (string[] | null)[]): string[] | null {
  const set = new Set<string>();
  for (const l of lists) {
    if (l === null) return null;
    l.forEach((a) => set.add(a));
  }
  return [...set].sort();
}
