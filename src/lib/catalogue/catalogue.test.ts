import { describe, expect, it } from "vitest";
import { SEED_FOODS } from "@/data/catalogue";
import { EXTRA_FOODS as FIRST_EXTRA } from "@/data/catalogue-extra";
import { KERALA_FOODS } from "@/data/catalogue-kerala";
import { aggregateNutrients, isPartial, scaleNutrients } from "../nutrition/calc";
import { emptyNutrients, type NutrientValues } from "../nutrition/types";
import { type RankInput, groupWhere, inGroup, rankFood, searchTokens, sourceTag } from "./search";
import { BROWSE_GROUPS, inferCuisine, inferDiet } from "./taxonomy";

describe("browse groups", () => {
  it("offers the 22 requested cuisines and food groups, each unique", () => {
    expect(BROWSE_GROUPS).toHaveLength(22);
    expect(new Set(BROWSE_GROUPS.map((g) => g.key)).size).toBe(22);
    for (const label of ["Indian", "Kerala", "South Indian", "North Indian", "Chinese", "Japanese", "Korean", "Italian", "Mexican", "American", "Middle Eastern", "European", "Fruits", "Vegetables", "Seafood", "Beverages", "Fast food"]) {
      expect(BROWSE_GROUPS.map((g) => g.label)).toContain(label);
    }
  });
  it("maps a cuisine to the region column and a group to the category column", () => {
    expect(groupWhere("kerala")).toEqual({ region: { in: ["kerala"] } });
    expect(groupWhere("fruits")).toEqual({ category: { in: ["fruit"] } });
    expect(groupWhere("not-a-group")).toEqual({});
    expect(groupWhere(null)).toEqual({});
  });
});

describe("searchTokens / inGroup", () => {
  it("lower-cases, strips punctuation and stop words", () => {
    expect(searchTokens("Chicken Curry, with Rice!")).toEqual(["chicken", "curry", "rice"]);
    expect(searchTokens("  ")).toEqual([]);
    expect(searchTokens("crème brûlée")).toEqual(["creme", "brulee"]);
  });
  it("restricts foods in memory exactly like the database filter", () => {
    expect(inGroup({ region: "kerala", category: "curry" }, "kerala")).toBe(true);
    expect(inGroup({ region: null, category: "curry" }, "kerala")).toBe(false);
    expect(inGroup({ region: "kerala", category: "fruit" }, "fruits")).toBe(true);
    expect(inGroup({ region: null, category: "curry" }, null)).toBe(true);
  });
});

describe("rankFood", () => {
  const usda = (name: string): RankInput => ({ name, localNames: [], sourceId: "usda-sr:1", mine: false });
  const curated = (name: string, localNames: string[] = []): RankInput => ({ name, localNames, sourceId: "curated:x", mine: false });
  const rank = (q: string, foods: RankInput[]) => [...foods].sort((a, b) => rankFood(b, q, searchTokens(q)) - rankFood(a, q, searchTokens(q))).map((f) => f.name);

  it("puts an exact name match first", () => {
    expect(rank("banana", [usda("Banana bread, with nuts, homemade"), usda("Bananas, raw"), usda("Banana")])[0]).toBe("Banana");
  });
  it("matches regional names as strongly as the main name", () => {
    expect(rank("noolappam", [usda("Noodles, egg, cooked"), curated("Idiyappam (string hoppers)", ["Noolappam"])])[0]).toBe("Idiyappam (string hoppers)");
  });
  it("lifts hand-curated regional dishes above generic imports that merely contain the word", () => {
    const order = rank("rice", [
      usda("Beverages, rice milk, unsweetened"),
      usda("Cereals ready-to-eat, rice, crisped"),
      curated("Kerala matta rice (cooked)"),
      usda("Rice, white, long-grain, regular, enriched, cooked"),
    ]);
    expect(order.indexOf("Kerala matta rice (cooked)")).toBeLessThan(order.indexOf("Beverages, rice milk, unsweetened"));
    expect(order.indexOf("Kerala matta rice (cooked)")).toBeLessThan(order.indexOf("Cereals ready-to-eat, rice, crisped"));
    expect(order.indexOf("Kerala matta rice (cooked)")).toBeLessThanOrEqual(1); // name-prefix match may lead
  });
  it("puts Indian dishes above the many USDA rows that share an Indian name", () => {
    const potato = { ...usda("Potato, NFS"), localNames: ["Aloo"] };
    expect(rank("aloo", [potato, curated("Aloo gobi"), curated("Potato", ["Aloo"])])).toEqual(["Potato", "Aloo gobi", "Potato, NFS"]);
    // An Indian name still beats a USDA food that only contains the word.
    expect(rank("maida", [usda("Bread, made with maida"), { ...usda("Wheat flour, white, all-purpose, bleached"), localNames: ["Maida"] }])[0]).toContain("all-purpose");
  });

  it("ranks the user's own food high", () => {
    expect(rank("oats", [usda("Oats"), { name: "Oats with my nuts", localNames: [], sourceId: null, mine: true }])[0]).toBe("Oats with my nuts");
  });
  it("labels provenance without calling estimates verified", () => {
    expect(sourceTag(true, false)).toBe("Verified source");
    expect(sourceTag(false, false)).toBe("Estimate");
    expect(sourceTag(true, true)).toBe("Yours");
  });
});

describe("inferDiet (conservative)", () => {
  it("flags meat and fish as non-vegetarian", () => {
    expect(inferDiet("Chicken, broilers or fryers, breast, roasted", "meat_poultry")).toBe("non_vegetarian");
    expect(inferDiet("Sushi roll, shrimp", "mixed_dish")).toBe("non_vegetarian");
    expect(inferDiet("Pizza, cheese, with pepperoni", "fast_food")).toBe("non_vegetarian");
  });
  it("does not mistake look-alike words", () => {
    expect(inferDiet("Graham crackers", "snack_dessert")).toBe("unknown"); // not "ham"
    expect(inferDiet("Peanut butter, smooth", "nuts_seeds")).toBe("vegan"); // not dairy butter
    expect(inferDiet("Eggplant, raw", "vegetable")).toBe("vegan"); // not egg
    expect(inferDiet("Veggie burger patty", "legume")).toBe("vegan");
    expect(inferDiet("Soymilk, original", "beverage")).not.toBe("vegetarian");
  });
  it("detects egg and dairy", () => {
    expect(inferDiet("Egg, whole, cooked, scrambled", "dairy_egg")).toBe("eggetarian");
    expect(inferDiet("Cheese, cheddar", "dairy_egg")).toBe("vegetarian");
  });
  it("leaves ambiguous prepared foods unknown instead of guessing vegan", () => {
    expect(inferDiet("Cookies, chocolate chip", "snack_dessert")).toBe("unknown");
    expect(inferDiet("Apples, raw, with skin", "fruit")).toBe("vegan");
  });
});

describe("inferCuisine", () => {
  it("recognises dishes by whole words", () => {
    expect(inferCuisine("Sushi roll, avocado")).toBe("japanese");
    expect(inferCuisine("Kimchi")).toBe("korean");
    expect(inferCuisine("Taco, corn tortilla, beef")).toBe("mexican");
    expect(inferCuisine("Restaurant, Chinese, kung pao chicken")).toBe("chinese");
    expect(inferCuisine("Hummus, home prepared")).toBe("middle_eastern");
    expect(inferCuisine("Lasagna, meatless")).toBe("italian");
  });
  it("does not match inside other words", () => {
    expect(inferCuisine("Rotini, cooked")).not.toBe("indian"); // "roti" inside "rotini"
    expect(inferCuisine("Apples, raw")).toBeNull();
  });
});

describe("curated catalogue data", () => {
  const EXTRA_FOODS = [...FIRST_EXTRA, ...KERALA_FOODS];
  const all = [...SEED_FOODS, ...EXTRA_FOODS];
  it("has unique keys and names", () => {
    expect(new Set(all.map((f) => f.key)).size).toBe(all.length);
    expect(new Set(all.map((f) => f.name.toLowerCase())).size).toBe(all.length);
  });
  it("every curated extension food has a serving, meal slots and a cuisine", () => {
    for (const f of EXTRA_FOODS) {
      expect(f.servings.length, f.name).toBeGreaterThan(0);
      expect(f.servings.every(([, g]) => g > 0), f.name).toBe(true);
      expect(f.meals.length, f.name).toBeGreaterThan(0);
      expect(f.region, f.name).toBeTruthy();
    }
  });
  it("energy is consistent with macros (Atwater 4/4/9 within ±25%)", () => {
    for (const f of EXTRA_FOODS) {
      const [kcal, p, c, fat] = f.per100;
      if (kcal < 30) continue; // drinks with near-zero energy: ratios are meaningless
      // Fibre gives 2 to 4 kcal per g, depending on the food: compare with the nearest value in that range.
      const full = 4 * p + 4 * c + 9 * fat;
      const atwater = Math.min(full, Math.max(kcal, full - 2 * (f.per100[4] ?? 0)));
      expect(Math.abs(atwater - kcal) / kcal, `${f.name}: ${kcal} kcal vs ${Math.round(atwater)} from macros`).toBeLessThan(0.25);
    }
  });
  it("animal foods are never labelled vegan or vegetarian", () => {
    for (const f of EXTRA_FOODS) {
      if (/(chicken|mutton|beef|fish|prawn|duck|meen)/i.test(f.ingredients.join(" ") + f.name)) expect(f.diet, f.name).toBe("non_vegetarian");
      if (f.ingredients.some((i) => /\begg\b/i.test(i))) expect(["eggetarian", "non_vegetarian"], f.name).toContain(f.diet);
    }
  });
  it("dairy ingredients imply a milk allergen", () => {
    for (const f of EXTRA_FOODS) {
      if (f.ingredients.some((i) => /\b(milk|curd|ghee|paneer|butter|cream|khoa|chhena)\b/i.test(i) && !/coconut milk|peanut/i.test(i))) expect(f.allergens, f.name).toContain("milk");
    }
  });
  it.each([
    ["sesame", /sesame|gingelly/i],
    ["wheat", /maida|\bwheat\b|puff pastry|parotta|\bbun\b|noodles|vermicelli|soy sauce|malt/i],
    ["peanut", /peanut|groundnut/i],
    ["tree nut", /cashew|almond|pistachio/i],
    ["fish", /\bfish\b|sardine|mackerel|anchovy|tuna|shark|rohu/i],
    ["crustacean", /prawn|crab/i],
  ])("the Kerala foods list the %s allergen when an ingredient has it", (allergen, re) => {
    for (const f of KERALA_FOODS) if (f.ingredients.some((i) => re.test(i))) expect(f.allergens, f.name).toContain(allergen);
  });
});

describe("multi-item meal aggregation", () => {
  const n = (o: Partial<NutrientValues>): NutrientValues => ({ ...emptyNutrients(), ...o });
  it("sums several foods in one meal and keeps unknown separate from zero", () => {
    const idli = scaleNutrients(n({ energyKcal: 132, proteinG: 4.5, fibreG: 1.5 }), 100, 160);
    const sambar = scaleNutrients(n({ energyKcal: 70, proteinG: 3.2, fibreG: 2.5 }), 100, 150);
    const tea = scaleNutrients(n({ energyKcal: 60, proteinG: 1.8, fibreG: null }), 100, 150);
    const meal = aggregateNutrients([idli, sambar, tea]);
    expect(meal.itemCount).toBe(3);
    expect(meal.totals.energyKcal).toBeCloseTo(211.2 + 105 + 90, 1);
    expect(meal.totals.proteinG).toBeCloseTo(7.2 + 4.8 + 2.7, 1);
    expect(meal.coverage.fibreG).toEqual({ known: 2, total: 3 });
    expect(isPartial(meal.coverage.fibreG)).toBe(true); // fibre total is a lower bound
  });
  it("editing one item's quantity changes only that item's share of the total", () => {
    const a = scaleNutrients(n({ energyKcal: 100 }), 100, 100);
    const b1 = scaleNutrients(n({ energyKcal: 200 }), 100, 100);
    const b2 = scaleNutrients(n({ energyKcal: 200 }), 100, 250);
    expect(aggregateNutrients([a, b1]).totals.energyKcal).toBe(300);
    expect(aggregateNutrients([a, b2]).totals.energyKcal).toBe(600);
    expect(aggregateNutrients([a]).totals.energyKcal).toBe(100); // after deleting b
  });
});
