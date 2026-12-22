import { describe, expect, it } from "vitest";
import { aggregateNutrients } from "../nutrition/calc";
import { emptyNutrients, type NutrientValues } from "../nutrition/types";
import { analyseGaps, assessCompleteness, type Targets } from "./gaps";
import { nextMealType } from "./mealType";
import { parseMealText } from "./parse";
import { weeklySummary } from "./weekly";

const n = (o: Partial<NutrientValues>): NutrientValues => ({ ...emptyNutrients(), ...o });
const targets: Targets = { energyKcal: 2000, proteinG: 50, carbsG: 260, fatG: 65, fibreG: 30, ironMg: 18, calciumMg: 1000 };

const full = (o: Partial<NutrientValues>) => n({ energyKcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fibreG: 0, ironMg: 0, calciumMg: 0, ...o });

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
