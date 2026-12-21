import { describe, expect, it } from "vitest";
import { aggregateNutrients } from "../nutrition/calc";
import { emptyNutrients, type NutrientValues } from "../nutrition/types";
import { RANKING_WEIGHTS } from "./config";
import { analyseGaps, assessCompleteness, type Targets } from "./gaps";
import { nextMealType } from "./mealType";
import { parseMealText } from "./parse";
import { type Candidate, type SwapInput, chooseTargets, dietAllows, hardExclusion, mealEnergyShare, recommendSwaps } from "./swap";
import { weeklySummary } from "./weekly";

const n = (o: Partial<NutrientValues>): NutrientValues => ({ ...emptyNutrients(), ...o });
const targets: Targets = { energyKcal: 2000, proteinG: 50, carbsG: 260, fatG: 65, fibreG: 30, ironMg: 18, calciumMg: 1000 };

const full = (o: Partial<NutrientValues>) => n({ energyKcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fibreG: 0, ironMg: 0, calciumMg: 0, ...o });

describe("weights", () => {
  it("sum to 1", () => {
    expect(Object.values(RANKING_WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });
});

describe("assessCompleteness", () => {
  it("is 'none' with nothing logged", () => {
    expect(assessCompleteness([], aggregateNutrients([])).level).toBe("none");
  });
  it("is 'low' with only breakfast", () => {
    const c = assessCompleteness(["breakfast"], aggregateNutrients([full({ energyKcal: 300 })]));
    expect(c.dayShare).toBe(0.25);
    expect(c.level).toBe("low");
  });
  it("is 'medium' after breakfast + lunch with good data", () => {
    const c = assessCompleteness(["breakfast", "lunch"], aggregateNutrients([full({}), full({})]));
    expect(c.dayShare).toBe(0.6);
    expect(c.level).toBe("medium");
  });
  it("is 'high' for a full day", () => {
    const c = assessCompleteness(["breakfast", "lunch", "dinner", "snack"], aggregateNutrients([full({})]));
    expect(c.dayShare).toBe(1);
    expect(c.level).toBe("high");
  });
});

describe("analyseGaps", () => {
  const day = (items: NutrientValues[], meals: ("breakfast" | "lunch" | "dinner" | "snack")[]) => {
    const agg = aggregateNutrients(items);
    return analyseGaps(agg, targets, assessCompleteness(meals, agg));
  };

  it("does not flag gaps when the day is barely logged", () => {
    const g = day([full({ proteinG: 1 })], ["breakfast"]);
    expect(g.find((x) => x.key === "proteinG")!.status).toBe("insufficient_data");
  });
  it("flags protein below the expected share for the meals logged", () => {
    // breakfast+lunch → 60% of day → expected protein 30 g; logged 12 g
    const g = day([full({ proteinG: 6, energyKcal: 600, carbsG: 80, fatG: 20, fibreG: 9 }), full({ proteinG: 6, energyKcal: 600, carbsG: 80, fatG: 20, fibreG: 9 })], ["breakfast", "lunch"]);
    const p = g.find((x) => x.key === "proteinG")!;
    expect(p.status).toBe("below");
    expect(p.expectedByNow).toBe(30);
    expect(p.deficit).toBe(18);
    expect(p.caveat).toMatch(/not a diagnosis/);
  });
  it("treats missing nutrient data as unknown, not as zero", () => {
    const g = day([n({ energyKcal: 800, proteinG: 20, carbsG: 100, fatG: 20, fibreG: 10 }), n({ energyKcal: 600, proteinG: 15, carbsG: 80, fatG: 20, fibreG: 8 })], ["breakfast", "lunch"]);
    expect(g.find((x) => x.key === "ironMg")!.status).toBe("unknown");
  });
  it("flags energy above expected but not 'excess' protein", () => {
    const g = day([full({ energyKcal: 3000, proteinG: 200, carbsG: 300, fatG: 60, fibreG: 30 })], ["breakfast", "lunch", "dinner", "snack"]);
    expect(g.find((x) => x.key === "energyKcal")!.status).toBe("above");
    expect(g.find((x) => x.key === "proteinG")!.status).toBe("on_track");
  });
  it("reports no_target when no target is set", () => {
    const agg = aggregateNutrients([full({})]);
    const g = analyseGaps(agg, { energyKcal: 2000 }, assessCompleteness(["breakfast", "lunch", "dinner"], agg));
    expect(g.find((x) => x.key === "ironMg")!.status).toBe("no_target");
  });
});

describe("nextMealType", () => {
  it("picks the first unlogged main meal in its window", () => {
    expect(nextMealType([], 8)).toBe("breakfast");
    expect(nextMealType(["breakfast"], 9)).toBe("lunch");
    expect(nextMealType([], 13)).toBe("lunch");
    expect(nextMealType(["breakfast", "lunch"], 18)).toBe("dinner");
    expect(nextMealType(["breakfast", "lunch", "dinner"], 21)).toBe("snack");
  });
});

// ---------------- Smart Swap ----------------
const cand = (o: Partial<Candidate> & { id: string }): Candidate => ({
  name: o.id,
  localNames: [],
  category: "curry",
  diet: "vegan",
  allergens: [],
  ingredients: [],
  ingredientsComplete: true,
  mealTypes: ["lunch"],
  prepMinutes: 15,
  servingLabel: "1 bowl",
  servingGrams: 150,
  nutrients: full({ energyKcal: 200, proteinG: 10, fibreG: 5 }),
  source: "test",
  ...o,
});

function baseInput(candidates: Candidate[], over: Partial<SwapInput> = {}): SwapInput {
  return {
    gaps: [
      { key: "proteinG", logged: 12, target: 50, expectedByNow: 30, ratio: 0.4, status: "below", deficit: 18, partial: false, caveat: "" },
    ],
    targets,
    mealType: "lunch",
    prefs: { diet: "vegetarian", dislikes: [], allergies: ["peanut"], availableIngredients: [] },
    candidates,
    history: { recentFoodIds: [], acceptedCategories: [], rejectedFoodIds: [] },
    remainingEnergyKcal: 1200,
    ...over,
  };
}

describe("hard constraints", () => {
  it("diet hierarchy", () => {
    expect(dietAllows("vegetarian", "vegan")).toBe(true);
    expect(dietAllows("vegetarian", "eggetarian")).toBe(false);
    expect(dietAllows("non_vegetarian", "eggetarian")).toBe(true);
  });
  it("excludes non-matching diet, dislikes and allergens", () => {
    const prefs = { diet: "vegetarian" as const, dislikes: ["bitter gourd"], allergies: ["peanut"], availableIngredients: [] };
    expect(hardExclusion(cand({ id: "fish", diet: "non_vegetarian" }), prefs)).toMatch(/Not compatible/);
    expect(hardExclusion(cand({ id: "x", ingredients: ["Bitter gourd"] }), prefs)).toMatch(/disliked/);
    expect(hardExclusion(cand({ id: "z", allergens: ["peanut"] }), prefs)).toMatch(/allergy/);
    expect(hardExclusion(cand({ id: "z2", ingredients: ["roasted peanut"] }), prefs)).toMatch(/allergy/);
    expect(hardExclusion(cand({ id: "ok" }), prefs)).toBeNull();
  });
  it("treats unknown allergen data as NOT safe when the user declared allergies", () => {
    const prefs = { diet: "vegan" as const, dislikes: [], allergies: ["milk"], availableIngredients: [] };
    expect(hardExclusion(cand({ id: "u", allergens: null }), prefs)).toMatch(/incomplete/);
    expect(hardExclusion(cand({ id: "v", ingredientsComplete: false }), prefs)).toMatch(/incomplete/);
  });
  it("keeps unknown-allergen items when no allergy is declared", () => {
    const prefs = { diet: "vegan" as const, dislikes: [], allergies: [], availableIngredients: [] };
    expect(hardExclusion(cand({ id: "u", allergens: null }), prefs)).toBeNull();
  });
});

describe("recommendSwaps", () => {
  const pool = [
    cand({ id: "dal", nutrients: full({ energyKcal: 170, proteinG: 10, fibreG: 6 }) }),
    cand({ id: "soya", nutrients: full({ energyKcal: 180, proteinG: 15, fibreG: 6 }) }),
    cand({ id: "rasam", nutrients: full({ energyKcal: 50, proteinG: 1.5, fibreG: 1 }) }),
    cand({ id: "fish", diet: "non_vegetarian", nutrients: full({ proteinG: 18 }) }),
    cand({ id: "biryani", allergens: ["peanut"], nutrients: full({ proteinG: 12 }) }),
    cand({ id: "breakfastonly", mealTypes: ["breakfast"] }),
  ];

  it("returns at least two options that satisfy all hard constraints", () => {
    const r = recommendSwaps(baseInput(pool));
    expect(r.mode).toBe("gap");
    expect(r.suggestions.length).toBeGreaterThanOrEqual(2);
    const ids = r.suggestions.map((s) => s.candidate.id);
    expect(ids).not.toContain("fish");
    expect(ids).not.toContain("biryani");
    expect(ids).not.toContain("breakfastonly");
    expect(r.excluded.map((e) => e.id).sort()).toEqual(["biryani", "fish"]);
  });
  it("ranks the higher protein contributor first", () => {
    const r = recommendSwaps(baseInput(pool));
    expect(r.suggestions[0].candidate.id).toBe("soya");
  });
  it("score equals the sum of weighted factors and explanations mirror the factors", () => {
    const r = recommendSwaps(baseInput(pool));
    for (const s of r.suggestions) {
      const sum = Object.values(s.factors).reduce((a, f) => a + f.weighted, 0);
      expect(s.score).toBeCloseTo(sum, 2);
      expect(s.explanation).toHaveLength(Object.keys(RANKING_WEIGHTS).length);
      expect(s.explanation[0]).toContain(`scored ${Math.round(s.factors.goal.value * 100)}/100`);
    }
  });
  it("goal factor = share of deficit covered", () => {
    const r = recommendSwaps(baseInput(pool));
    const soya = r.suggestions.find((s) => s.candidate.id === "soya")!;
    expect(soya.factors.goal.value).toBeCloseTo(15 / 18, 3);
  });
  it("lowers variety for recently eaten foods and preference for rejected ones", () => {
    const r = recommendSwaps(baseInput(pool, { history: { recentFoodIds: ["soya", "soya"], acceptedCategories: [], rejectedFoodIds: ["soya"] } }));
    const soya = r.suggestions.find((s) => s.candidate.id === "soya");
    if (soya) {
      expect(soya.factors.variety.value).toBe(0);
      expect(soya.factors.preference.value).toBeLessThan(0.7);
    }
    expect(r.suggestions[0].candidate.id).not.toBe("soya");
  });
  it("records missing nutrient data instead of guessing", () => {
    const r = recommendSwaps(baseInput([cand({ id: "mystery", nutrients: n({ energyKcal: 100 }) }), ...pool]));
    const m = r.suggestions.find((s) => s.candidate.id === "mystery") ?? null;
    if (m) {
      expect(m.factors.goal.value).toBe(0);
      expect(m.missingData.join(" ")).toMatch(/unknown/);
    }
  });
  it("falls back to balance mode when no gap is flagged", () => {
    const r = recommendSwaps(baseInput(pool, { gaps: [] }));
    expect(r.mode).toBe("balance");
    expect(r.targetNutrients.map((t) => t.key)).toEqual(["proteinG", "fibreG"]);
    expect(r.notes[0]).toMatch(/No clear gap/);
  });
  it("penalises options that overshoot remaining energy", () => {
    const big = cand({ id: "big", nutrients: full({ energyKcal: 900, proteinG: 18 }) });
    const r = recommendSwaps(baseInput([big], { remainingEnergyKcal: 300 }));
    expect(r.suggestions[0].factors.goal.value).toBeCloseTo(0.7, 3);
  });
  it("is deterministic", () => {
    expect(recommendSwaps(baseInput(pool))).toEqual(recommendSwaps(baseInput(pool)));
  });
});

describe("weights after budget removal", () => {
  it("has no budget factor and keeps goal as the largest weight", () => {
    expect(Object.keys(RANKING_WEIGHTS)).not.toContain("budget");
    expect(RANKING_WEIGHTS.goal).toBeGreaterThan(RANKING_WEIGHTS.preference);
  });
});

describe("day-aware suggestions (using the actual log)", () => {
  const meal = (id: string, kcal: number, protein: number, fibre: number, extra: Partial<Candidate> = {}) =>
    cand({ id, mealTypes: ["lunch", "dinner"], nutrients: full({ energyKcal: kcal, proteinG: protein, fibreG: fibre }), ...extra });
  const pool = [
    meal("paneer", 450, 22, 3),
    meal("chana", 380, 15, 11),
    meal("salad", 120, 4, 8),
    meal("rice", 350, 6, 1),
    meal("dosa", 300, 6, 2, { mealTypes: ["breakfast"] }),
  ];
  const day = (eatenKcal: number | null, openSlots: ("breakfast" | "lunch" | "dinner" | "snack")[], eatenTodayIds: string[] = []) => ({ eatenKcal, openSlots, eatenTodayIds });

  it("splits remaining energy across the open slots by typical share", () => {
    // 1200 kcal left, lunch (0.35) and dinner (0.30) open → lunch ≈ 1200 × 0.35/0.65
    expect(mealEnergyShare(1200, "lunch", ["lunch", "dinner"])).toBe(646);
    expect(mealEnergyShare(0, "dinner", ["dinner"])).toBe(0);
    expect(mealEnergyShare(null, "dinner", ["dinner"])).toBeNull();
  });

  it("low protein in the log → protein-rich dinner ranks first and the reason says so", () => {
    const r = recommendSwaps(
      baseInput(pool, {
        mealType: "dinner",
        remainingEnergyKcal: 800,
        day: day(1200, ["dinner", "snack"]),
      }),
    );
    expect(r.mode).toBe("gap");
    expect(r.suggestions[0].candidate.id).toBe("paneer");
    expect(r.suggestions[0].why).toMatch(/protein/);
  });

  it("energy target met but fibre low → light, fibre-rich option first", () => {
    const fibreGap = [{ key: "fibreG" as const, logged: 8, target: 30, expectedByNow: 27, ratio: 0.3, status: "below" as const, deficit: 19, partial: false, caveat: "" }];
    const r = recommendSwaps(baseInput(pool, { gaps: fibreGap, mealType: "dinner", remainingEnergyKcal: 50, day: day(1950, ["dinner"]) }));
    expect(r.suggestions[0].candidate.id).toBe("salad");
    expect(r.notes.join(" ")).toMatch(/reached today's target/);
  });

  it("energy target met and no gap → 'light' mode ranks low-energy options", () => {
    const r = recommendSwaps(baseInput(pool, { gaps: [], mealType: "dinner", remainingEnergyKcal: 0, day: day(2000, ["dinner"]) }));
    expect(r.mode).toBe("light");
    expect(r.targetNutrients.map((t) => t.key)).toEqual(["fibreG"]);
    expect(r.suggestions[0].candidate.id).toBe("salad");
  });

  it("very little eaten → balanced, filling meal (not the lightest item)", () => {
    const r = recommendSwaps(baseInput(pool, { gaps: [], mealType: "lunch", remainingEnergyKcal: 1900, day: day(100, ["lunch", "dinner", "snack"]) }));
    expect(r.mode).toBe("balance");
    expect(r.notes[0]).toMatch(/Little has been logged/);
    expect(r.suggestions[0].candidate.id).not.toBe("salad");
    expect(r.suggestions[0].why).toMatch(/balanced, filling/);
  });

  it("does not repeat a food already eaten today when alternatives exist", () => {
    const base = baseInput(pool, { mealType: "dinner", remainingEnergyKcal: 800, day: day(1200, ["dinner"]) });
    const first = recommendSwaps(base).suggestions[0].candidate.id;
    const again = recommendSwaps({ ...base, day: day(1200, ["dinner"], [first]) });
    expect(again.suggestions[0].candidate.id).not.toBe(first);
    const repeat = again.suggestions.find((s) => s.candidate.id === first);
    if (repeat) expect(repeat.factors.variety.value).toBe(0);
  });

  it("only considers options tagged for the meal being planned", () => {
    const r = recommendSwaps(baseInput(pool, { mealType: "dinner", day: day(500, ["dinner"]) }));
    expect(r.suggestions.map((s) => s.candidate.id)).not.toContain("dosa");
  });

  it("still honours diet and allergy filters with the day context", () => {
    const withMeat = [...pool, meal("chicken", 400, 30, 1, { diet: "non_vegetarian" }), meal("peanutcurry", 400, 18, 6, { allergens: ["peanut"] })];
    const r = recommendSwaps(baseInput(withMeat, { mealType: "dinner", day: day(900, ["dinner"]), limit: 10 }));
    const ids = r.suggestions.map((s) => s.candidate.id);
    expect(ids).not.toContain("chicken");
    expect(ids).not.toContain("peanutcurry");
  });

  it("chooseTargets without day context keeps the original behaviour", () => {
    const t = chooseTargets([], targets, "lunch");
    expect(t.mode).toBe("balance");
    expect(t.mealEnergyKcal).toBeNull();
  });
});

describe("parseMealText", () => {
  const foods = [
    { id: "1", name: "Idli", localNames: ["Iddali"] },
    { id: "2", name: "Sambar", localNames: [] },
    { id: "3", name: "Puttu (rice)", localNames: ["Puttu"] },
    { id: "4", name: "Kadala curry (black chickpea)", localNames: ["Kadala curry"] },
  ];
  it("splits phrases and reads quantities", () => {
    const r = parseMealText("2 idlis and sambar", foods);
    expect(r).toHaveLength(2);
    expect(r[0].quantity).toBe(2);
    expect(r[0].matches[0].id).toBe("1");
    expect(r[1].matches[0].id).toBe("2");
    expect(r[1].quantityStated).toBe(false);
  });
  it("matches regional names", () => {
    const r = parseMealText("one puttu, kadala curry", foods);
    expect(r[0].matches[0].id).toBe("3");
    expect(r[1].matches[0].id).toBe("4");
  });
  it("returns no match rather than guessing", () => {
    expect(parseMealText("pizza", foods)[0].matches).toEqual([]);
  });
});

describe("weeklySummary", () => {
  const day = (date: string, meals: ("breakfast" | "lunch" | "dinner" | "snack")[], o: Partial<NutrientValues>, waterMl = 0) => ({
    date,
    mealTypes: meals,
    itemCount: meals.length,
    totals: full(o),
    waterMl,
  });
  it("counts complete days and goal days", () => {
    const r = weeklySummary(
      [
        day("2026-01-01", ["breakfast", "lunch", "dinner"], { energyKcal: 1800, proteinG: 50, fibreG: 10 }, 2000),
        day("2026-01-02", ["breakfast"], { energyKcal: 300 }),
        day("2026-01-03", [], {}),
      ],
      targets,
      2000,
    );
    expect(r.daysWithLogs).toBe(2);
    expect(r.completeDays).toBe(1);
    expect(r.proteinTargetDays).toBe(1);
    expect(r.fibreTargetDays).toBe(0);
    expect(r.waterGoalDays).toBe(1);
    expect(r.coachSuggestions).toEqual([]);
  });
  it("suggests (never applies) a goal review after 3+ complete low-energy days", () => {
    const days = ["a", "b", "c"].map((d) => day(d, ["breakfast", "lunch", "dinner"], { energyKcal: 1000 }));
    const r = weeklySummary(days, targets, null);
    expect(r.coachSuggestions[0]).toMatch(/Nothing is changed automatically/);
  });
});
