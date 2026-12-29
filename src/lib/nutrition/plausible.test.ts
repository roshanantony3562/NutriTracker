import { describe, expect, it } from "vitest";
import { impossibleNutrition } from "./plausible";

const n = (energyKcal: number | null, proteinG: number | null = null, carbsG: number | null = null, fatG: number | null = null) => ({ energyKcal, proteinG, carbsG, fatG, fibreG: null });

describe("impossibleNutrition", () => {
  it("refuses values that can't fit in the food", () => {
    expect(impossibleNutrition(n(5000), 10)).toContain("5,000 kcal");
    expect(impossibleNutrition(n(null, 400), 10)).toContain("400 g");
    expect(impossibleNutrition(n(1034, 4, 22, 104.8), 1)).not.toBeNull();
  });
  it("accepts real foods, also pure ones and small servings", () => {
    expect(impossibleNutrition(n(900, 0, 0, 100), 100)).toBeNull(); // oil
    expect(impossibleNutrition(n(400, 0, 100, 0), 100)).toBeNull(); // sugar
    expect(impossibleNutrition(n(45, 0, 0, 5), 5)).toBeNull(); // a teaspoon of ghee
    expect(impossibleNutrition(n(304, 0, 125, 0), 100, "ml")).toBeNull(); // syrup
    expect(impossibleNutrition(n(null), 30)).toBeNull();
  });
});
