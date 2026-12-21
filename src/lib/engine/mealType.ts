import type { MealType } from "../nutrition/types";

/**
 * Pick the next meal slot to plan for: the first main meal not yet logged whose
 * time window hasn't passed; otherwise a snack.
 */
export function nextMealType(logged: MealType[], hour: number): MealType {
  const has = new Set(logged);
  if (!has.has("breakfast") && hour < 11) return "breakfast";
  if (!has.has("lunch") && hour < 16) return "lunch";
  if (!has.has("dinner")) return hour < 16 && has.has("lunch") ? "snack" : "dinner";
  return "snack";
}
