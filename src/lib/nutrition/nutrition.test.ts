import { describe, expect, it } from "vitest";
import { addNutrients, aggregateNutrients, scaleNutrients, servingToGrams } from "./calc";
import { combineAllergens, computeRecipe } from "./recipe";
import { emptyNutrients, type NutrientValues } from "./types";

const n = (o: Partial<NutrientValues>): NutrientValues => ({ ...emptyNutrients(), ...o });

describe("serving conversion", () => {
  it("multiplies quantity by grams per serving", () => {
    expect(servingToGrams(2, 40)).toBe(80);
    expect(servingToGrams(1.5, 150)).toBe(225);
  });
  it("rejects zero, negative and non-numeric quantities", () => {
    expect(() => servingToGrams(0, 40)).toThrow();
    expect(() => servingToGrams(-1, 40)).toThrow();
    expect(() => servingToGrams(Number.NaN, 40)).toThrow();
    expect(() => servingToGrams(1, 0)).toThrow();
  });
});

describe("scaleNutrients", () => {
  it("scales per-100 g values to the logged weight", () => {
    const per100 = n({ energyKcal: 132, proteinG: 4.5, fibreG: 1.5 });
    const s = scaleNutrients(per100, 100, 80);
    expect(s.energyKcal).toBeCloseTo(105.6);
    expect(s.proteinG).toBeCloseTo(3.6);
    expect(s.fibreG).toBeCloseTo(1.2);
  });
  it("keeps unknown values unknown (null), and known zero as 0", () => {
    const s = scaleNutrients(n({ energyKcal: 100, fibreG: 0, ironMg: null }), 100, 50);
    expect(s.ironMg).toBeNull();
    expect(s.fibreG).toBe(0);
  });
  it("supports non-100 reference quantities", () => {
    expect(scaleNutrients(n({ proteinG: 6 }), 50, 25).proteinG).toBe(3);
  });
});

describe("aggregateNutrients", () => {
  it("sums known values and tracks coverage", () => {
    const r = aggregateNutrients([n({ energyKcal: 100, ironMg: 1 }), n({ energyKcal: 50, ironMg: null })]);
    expect(r.totals.energyKcal).toBe(150);
    expect(r.totals.ironMg).toBe(1);
    expect(r.coverage.ironMg).toEqual({ known: 1, total: 2 });
    expect(r.coverage.energyKcal).toEqual({ known: 2, total: 2 });
  });
  it("returns null (unknown) — not zero — when no item has data", () => {
    const r = aggregateNutrients([n({ energyKcal: 100 })]);
    expect(r.totals.calciumMg).toBeNull();
  });
  it("handles an empty day", () => {
    const r = aggregateNutrients([]);
    expect(r.itemCount).toBe(0);
    expect(r.totals.energyKcal).toBeNull();
  });
  it("addNutrients keeps null only when both are unknown", () => {
    const s = addNutrients(n({ proteinG: 2 }), n({ proteinG: null, fatG: 1 }));
    expect(s.proteinG).toBe(2);
    expect(s.fatG).toBe(1);
    expect(s.ironMg).toBeNull();
  });
});

describe("computeRecipe", () => {
  const chickpea = n({ energyKcal: 360, proteinG: 19, carbsG: 61, fatG: 6, fibreG: 12, ironMg: 4.3, calciumMg: 100 });
  const oil = n({ energyKcal: 884, proteinG: 0, carbsG: 0, fatG: 100, fibreG: 0, ironMg: 0, calciumMg: 0 });

  it("sums ingredients and divides by yield and servings", () => {
    const r = computeRecipe(
      [
        { grams: 200, referenceQty: 100, nutrients: chickpea },
        { grams: 10, referenceQty: 100, nutrients: oil },
      ],
      4,
      800,
    );
    expect(r.totals.energyKcal).toBeCloseTo(720 + 88.4);
    expect(r.totals.proteinG).toBe(38);
    expect(r.perServing.proteinG).toBe(9.5);
    expect(r.servingGrams).toBe(200);
    expect(r.per100.proteinG).toBeCloseTo(4.75);
  });
  it("uses raw ingredient weight when no cooked yield is given", () => {
    const r = computeRecipe([{ grams: 200, referenceQty: 100, nutrients: chickpea }], 2);
    expect(r.yieldGrams).toBe(200);
    expect(r.per100.energyKcal).toBe(360);
  });
  it("marks a nutrient unknown if any ingredient lacks it", () => {
    const r = computeRecipe(
      [
        { grams: 100, referenceQty: 100, nutrients: chickpea },
        { grams: 100, referenceQty: 100, nutrients: n({ energyKcal: 20, ironMg: null }) },
      ],
      1,
    );
    expect(r.totals.ironMg).toBeNull();
    expect(r.totals.energyKcal).toBe(380);
  });
  it("validates servings and ingredients", () => {
    expect(() => computeRecipe([], 1)).toThrow();
    expect(() => computeRecipe([{ grams: 100, referenceQty: 100, nutrients: chickpea }], 0)).toThrow();
  });
  it("combines allergens conservatively", () => {
    expect(combineAllergens([["milk"], ["wheat", "milk"]])).toEqual(["milk", "wheat"]);
    expect(combineAllergens([["milk"], null])).toBeNull();
  });
});
