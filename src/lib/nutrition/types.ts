export const NUTRIENT_KEYS = [
  "energyKcal",
  "proteinG",
  "carbsG",
  "fatG",
  "fibreG",
  "ironMg",
  "calciumMg",
] as const;

export type NutrientKey = (typeof NUTRIENT_KEYS)[number];

/** null = unknown (missing data). 0 = a known zero. Never conflate the two. */
export type NutrientValues = Record<NutrientKey, number | null>;

export const CORE_KEYS: NutrientKey[] = ["energyKcal", "proteinG", "carbsG", "fatG", "fibreG"];
export const MICRO_KEYS: NutrientKey[] = ["ironMg", "calciumMg"];

export const NUTRIENT_META: Record<NutrientKey, { label: string; unit: string }> = {
  energyKcal: { label: "Energy", unit: "kcal" },
  proteinG: { label: "Protein", unit: "g" },
  carbsG: { label: "Carbohydrates", unit: "g" },
  fatG: { label: "Fat", unit: "g" },
  fibreG: { label: "Fibre", unit: "g" },
  ironMg: { label: "Iron", unit: "mg" },
  calciumMg: { label: "Calcium", unit: "mg" },
};

export const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack"] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export const MEAL_LABEL: Record<MealType, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snacks",
};

export const DIETS = ["vegan", "vegetarian", "eggetarian", "non_vegetarian"] as const;
export type Diet = (typeof DIETS)[number];

export const DIET_LABEL: Record<Diet, string> = {
  vegan: "Vegan",
  vegetarian: "Vegetarian",
  eggetarian: "Eggetarian",
  non_vegetarian: "Non-vegetarian",
};

export function emptyNutrients(value: number | null = null): NutrientValues {
  return Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, value])) as NutrientValues;
}

export function isMealType(v: unknown): v is MealType {
  return typeof v === "string" && (MEAL_TYPES as readonly string[]).includes(v);
}

export function isDiet(v: unknown): v is Diet {
  return typeof v === "string" && (DIETS as readonly string[]).includes(v);
}
