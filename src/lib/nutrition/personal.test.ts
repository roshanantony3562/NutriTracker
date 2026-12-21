import { describe, expect, it } from "vitest";
import { type BodyInput, bmiBand, bmiOf, bmrMifflin, computePlan } from "./personal";

const userA: BodyInput = { weightKg: 50, heightCm: 160, goalWeightKg: 55, age: 22, sex: "female", activityLevel: "moderate", weightGoal: "gain", specialNeeds: false };
const userB: BodyInput = { weightKg: 75, heightCm: 175, goalWeightKg: 65, age: 30, sex: "male", activityLevel: "moderate", weightGoal: "lose", specialNeeds: false };

describe("BMI and BMR", () => {
  it("computes BMI to one decimal and bands it", () => {
    expect(bmiOf(75, 175)).toBe(24.5);
    expect(bmiOf(50, 160)).toBe(19.5);
    expect(bmiBand(18.4)).toBe("under");
    expect(bmiBand(18.5)).toBe("healthy");
    expect(bmiBand(25)).toBe("over");
    expect(bmiBand(30)).toBe("obese");
  });

  it("follows Mifflin-St Jeor", () => {
    expect(bmrMifflin(75, 175, 30, "male")).toBeCloseTo(1698.75, 2);
    expect(bmrMifflin(50, 160, 22, "female")).toBeCloseTo(1229, 2);
    // "Prefer not to say" sits between the two constants.
    expect(bmrMifflin(60, 165, 40, "unspecified")).toBeCloseTo((bmrMifflin(60, 165, 40, "male") + bmrMifflin(60, 165, 40, "female")) / 2, 5);
  });
});

describe("computePlan", () => {
  it("gives the two example users different, sensible targets", () => {
    const a = computePlan(userA);
    const b = computePlan(userB);
    expect(a.status).toBe("ok");
    expect(b.status).toBe("ok");
    expect(a.targets).toEqual({ energyKcal: 2150, proteinG: 60, carbsG: 343, fatG: 60, fibreG: 30, waterMl: 2000 });
    expect(b.targets).toEqual({ energyKcal: 2130, proteinG: 90, carbsG: 310, fatG: 59, fibreG: 30, waterMl: 2750 });
    expect(b.adjustmentKcal).toBe(-500);
    expect(b.weeksToGoal).toBe(22);
    expect(a.remainingKg).toBe(-5);
  });

  it("macros add back up to the energy target", () => {
    for (const u of [userA, userB]) {
      const t = computePlan(u).targets!;
      expect(Math.abs(t.proteinG * 4 + t.carbsG * 4 + t.fatG * 9 - t.energyKcal)).toBeLessThanOrEqual(10);
    }
  });

  it("never sets a loss target below BMR or the minimum floor", () => {
    const small: BodyInput = { weightKg: 48, heightCm: 150, goalWeightKg: 45, age: 60, sex: "female", activityLevel: "sedentary", weightGoal: "lose", specialNeeds: false };
    const p = computePlan(small);
    expect(p.targets!.energyKcal).toBeGreaterThanOrEqual(Math.min(1200, p.tdeeKcal) - 10);
    expect(p.targets!.energyKcal).toBeGreaterThanOrEqual(p.bmrKcal - 10);
    expect(p.floorApplied).toBe(true);
  });

  it("caps the deficit at 500 kcal and the surplus at 400 kcal", () => {
    const big: BodyInput = { ...userB, weightKg: 120, goalWeightKg: 95, activityLevel: "very" };
    expect(computePlan(big).adjustmentKcal).toBe(-500);
    const gain = computePlan({ ...userA, activityLevel: "extreme", weightKg: 90, heightCm: 190, goalWeightKg: 95 });
    expect(gain.adjustmentKcal).toBeLessThanOrEqual(400);
    expect(gain.adjustmentKcal).toBeGreaterThanOrEqual(250);
  });

  it("does not apply a deficit when BMI is below 18.5", () => {
    const p = computePlan({ ...userA, weightKg: 44, goalWeightKg: 42, weightGoal: "lose" });
    expect(p.bmiBand).toBe("under");
    expect(p.appliedGoal).toBe("maintain");
    expect(p.adjustmentKcal).toBe(0);
    expect(p.flags.some((f) => f.level === "warn")).toBe(true);
  });

  it("flags an underweight goal weight", () => {
    const p = computePlan({ ...userB, goalWeightKg: 52 });
    expect(p.goalBmi).toBeLessThan(18.5);
    expect(p.flags.some((f) => f.text.includes("below the 18.5"))).toBe(true);
  });

  it("generates no targets for special needs or under-18s", () => {
    const s = computePlan({ ...userB, specialNeeds: true });
    expect(s.status).toBe("guidance");
    expect(s.targets).toBeNull();
    const teen = computePlan({ ...userA, age: 16 });
    expect(teen.status).toBe("guidance");
    expect(teen.targets).toBeNull();
  });

  it("recalculates when weight changes", () => {
    const before = computePlan(userB).targets!;
    const after = computePlan({ ...userB, weightKg: 70 }).targets!;
    expect(after.energyKcal).toBeLessThan(before.energyKcal);
    expect(after.waterMl).toBeLessThan(before.waterMl);
  });
});
