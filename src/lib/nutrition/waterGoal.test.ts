import { describe, expect, it } from "vitest";
import { computePlan, personalWater, type BodyInput } from "./personal";
import { nextWaterGoal } from "./waterGoal";

const base: BodyInput = { weightKg: 62, heightCm: 165, goalWeightKg: 60, age: 30, sex: "female", activityLevel: "moderate", weightGoal: "maintain", specialNeeds: false };

describe("personal water goal", () => {
  it("is 30 ml per kg plus the activity extra, rounded to 50 ml", () => {
    expect(personalWater(62, "moderate")).toEqual({ ml: 2350, baseMl: 1860, activityMl: 500, limited: null });
    expect(personalWater(80, "sedentary").ml).toBe(2400);
    expect(personalWater(55, "very").ml).toBe(2400);
  });

  it("differs between people with different weights and activity", () => {
    const a = computePlan({ ...base, weightKg: 50, activityLevel: "light" }).water.ml;
    const b = computePlan({ ...base, weightKg: 90, activityLevel: "very" }).water.ml;
    expect(a).toBe(1750);
    expect(b).toBe(3450);
  });

  it("stays within 1.5–4 L", () => {
    expect(personalWater(30, "sedentary")).toMatchObject({ ml: 1500, limited: "min" });
    expect(personalWater(140, "extreme")).toMatchObject({ ml: 4000, limited: "max" });
  });

  it("matches the water target in the full plan", () => {
    const p = computePlan(base);
    expect(p.targets?.waterMl).toBe(p.water.ml);
  });
});

describe("when the water goal follows body details", () => {
  const ok = computePlan(base);
  const guidance = computePlan({ ...base, specialNeeds: true });

  it("saving body info applies the personal goal, even over a typed-in one", () => {
    expect(nextWaterGoal("apply", { waterMl: 3000, waterBasis: "user_set" }, ok)).toEqual({ waterMl: 2350, waterBasis: "personalised" });
    expect(nextWaterGoal("apply", null, ok)).toEqual({ waterMl: 2350, waterBasis: "personalised" });
  });

  it("a weight update only changes a goal that is already personal", () => {
    expect(nextWaterGoal("if-personalised", { waterMl: 2000, waterBasis: "personalised" }, ok)).toEqual({ waterMl: 2350, waterBasis: "personalised" });
    expect(nextWaterGoal("if-personalised", { waterMl: 3000, waterBasis: "user_set" }, ok)).toBeNull();
    expect(nextWaterGoal("if-personalised", { waterMl: 2000, waterBasis: "general_reference" }, ok)).toBeNull();
  });

  it("sets no personal goal when professional advice is needed", () => {
    expect(nextWaterGoal("apply", { waterMl: 2350, waterBasis: "personalised" }, guidance)).toEqual({ waterMl: 2000, waterBasis: "general_reference" });
    expect(nextWaterGoal("apply", { waterMl: 1800, waterBasis: "user_set" }, guidance)).toBeNull();
  });

  it("does nothing without body details", () => {
    expect(nextWaterGoal("apply", null, null)).toBeNull();
  });
});
