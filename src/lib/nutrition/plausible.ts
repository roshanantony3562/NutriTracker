import type { NutrientValues } from "./types";

/**
 * Says what is physically impossible about nutrition values for `amount` g or ml of a food, or null when they can be right.
 * Protein, carbs and fat can't weigh more than the food, and nothing holds more energy than pure fat (9 kcal per g).
 * The margins allow for label rounding; 1 ml of a syrup can weigh up to about 1.5 g.
 */
export function impossibleNutrition(n: Pick<NutrientValues, "energyKcal" | "proteinG" | "carbsG" | "fatG" | "fibreG">, amount: number, unit: "g" | "ml" = "g"): string | null {
  const grams = amount * (unit === "ml" ? 1.5 : 1);
  const macros = Math.max((n.proteinG ?? 0) + (n.carbsG ?? 0) + (n.fatG ?? 0), n.fibreG ?? 0);
  if (macros > grams * 1.05 + 1) return `${Math.round(macros * 10) / 10} g of nutrients can't fit in ${amount} ${unit} of food.`;
  if ((n.energyKcal ?? 0) > grams * 9.2 + 5) return `${amount} ${unit} of food can't hold ${Math.round(n.energyKcal ?? 0).toLocaleString("en-IN")} kcal.`;
  return null;
}
