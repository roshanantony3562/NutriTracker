import type { MealType, NutrientKey } from "../nutrition/types";

/**
 * Ranking weights (SRS §7.3). These are configurable PROJECT PARAMETERS,
 * not clinically validated values. They must sum to 1.
 *
 * Dec 2026 change (owner decision): the per-meal budget feature was removed, so its 20% weight
 * was redistributed: goal 35→45, preference 25→30, practicality 10→15, variety unchanged.
 */
export const RANKING_WEIGHTS = {
  goal: 0.45,
  preference: 0.3,
  practicality: 0.15,
  variety: 0.1,
} as const;

export type FactorKey = keyof typeof RANKING_WEIGHTS;

export const FACTOR_LABEL: Record<FactorKey, string> = {
  goal: "Nutrition goal contribution",
  preference: "Preference / diet match",
  practicality: "Practicality",
  variety: "Variety",
};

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

/** Nutrients the swap engine may try to help with. */
export const SWAP_NUTRIENTS: NutrientKey[] = ["proteinG", "fibreG", "ironMg", "calciumMg", "energyKcal"];

/** Used when no clear gap is found: rank for general balance. */
export const BALANCE_NUTRIENTS: NutrientKey[] = ["proteinG", "fibreG"];

/** Days considered "recent" for variety scoring. */
export const VARIETY_WINDOW_DAYS = 3;

/**
 * Day-aware planning thresholds (used when the engine is given the day's log).
 *  - below `lowIntakeShare` of the energy target eaten → "little eaten": rank balanced, filling meals
 *  - remaining energy at or under `energyMetKcal` → "light" mode: low-energy, fibre-rich options
 */
export const DAY_PLAN = {
  lowIntakeShare: 0.25,
  energyMetKcal: 150,
  /** Share of the goal factor given to "fits the energy left for this meal". */
  energyFitShare: 0.2,
  /** A "light" option should stay under this many kcal per serving to score fully. */
  lightKcal: 400,
};
