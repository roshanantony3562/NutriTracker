import { describe, expect, it } from "vitest";
import { aggregateNutrients } from "../nutrition/calc";
import { emptyNutrients, type NutrientValues } from "../nutrition/types";
import { analyseGaps, assessCompleteness, type Targets } from "./gaps";
import { nextMealType } from "./mealType";
import { SEED_FOODS } from "@/data/catalogue";
import { EXTRA_FOODS } from "@/data/catalogue-extra";
import { KERALA_FOODS } from "@/data/catalogue-kerala";
import { buildEntries, buildVocabulary, searchEntries } from "../catalogue/fuzzy";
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
  const entries = buildEntries(
    [...SEED_FOODS, ...EXTRA_FOODS, ...KERALA_FOODS]
      .filter((f) => f.kind !== "ingredient")
      .map((f) => ({ id: f.key, name: f.name, localNames: f.local ?? [], category: f.category, region: f.region ?? null, kind: f.kind ?? "food", sourceId: `curated:${f.key}` })),
  );
  const vocab = buildVocabulary(entries);
  const parse = (text: string) =>
    parseMealText(text, (q) => {
      const { hits, didYouMean } = searchEntries(entries, vocab, q);
      return { foods: hits.map((h) => h.food), corrected: didYouMean[0] };
    });
  const read = (text: string) => parse(text).map((p) => `${p.amount ? p.amount.value + p.amount.unit : p.quantity} ${p.matches[0]?.name}`);

  it("splits phrases and reads quantities", () => {
    expect(read("2 idlis and sambar")).toEqual(["2 Idli", "1 Sambar"]);
    expect(parse("2 idlis and sambar")[1].quantityStated).toBe(false);
    expect(read("one puttu, kadala curry")).toEqual(["1 Puttu (rice)", "1 Kadala curry (black chickpea)"]);
  });
  it("reads halves without splitting on their 'and'", () => {
    expect(read("one and a half cup rice")).toEqual(["1.5 White rice (cooked)"]);
    expect(read("two and half dosa")).toEqual(["2.5 Plain Dosa"]);
    expect(read("half a dosa")).toEqual(["0.5 Plain Dosa"]);
    expect(read("1½ chapathi")).toEqual(["1.5 Chapati"]);
  });
  it("reads amounts in grams and millilitres", () => {
    expect(read("250 g rice, 200ml milk")).toEqual(["250g White rice (cooked)", "200ml Milk (toned)"]);
    expect(parse("90 kg rice")[0].amount).toBeNull();
  });
  it("accepts up to 50 servings", () => {
    expect(read("25 idli")).toEqual(["25 Idli"]);
    expect(parse("60 idli")[0]).toMatchObject({ quantity: 1, quantityStated: false });
  });
  it("finds both foods around 'with', but keeps dishes that contain it", () => {
    expect(read("3 porotta with chicken curry")).toEqual(["3 Kerala Parotta", "1 Chicken curry"]);
    expect(read("kappa and fish curry")).toEqual(["1 Kappa and fish curry"]);
    expect(read("tea with milk")).toEqual(["1 Tea with milk & sugar"]);
  });
  it("corrects spelling, and never calls a guess certain", () => {
    const [p] = parse("bryani");
    expect(p.matches[0].name).toMatch(/biryani/i);
    expect(p.matches[0].confidence).toBeLessThan(1);
  });
  it("returns no match rather than guessing", () => {
    expect(parse("xyzabc")[0].matches).toEqual([]);
    expect(parse(" , and ")).toEqual([]);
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
