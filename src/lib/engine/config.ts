import type { MealType, NutrientKey } from "../nutrition/types";

/** Approximate share of a typical day's intake per meal slot (used to judge "expected by now"). */
export const MEAL_SHARE: Record<MealType, number> = {
  breakfast: 0.25,
  lunch: 0.35,
  dinner: 0.3,
  snack: 0.1,
};

export const GAP_THRESHOLDS = {
  /** logged / expected below this → "possibly below target" */
  below: 0.7,
  /** logged / expected above this → "above target" (only for OVER_CHECK nutrients) */
  above: 1.3,
  /** per-nutrient share of logged items that must have data before we judge it */
  minNutrientCoverage: 0.75,
};

/** Nutrients for which exceeding the target is worth pointing out. */
export const OVER_CHECK: NutrientKey[] = ["energyKcal", "fatG", "carbsG"];
