/**
 * Personalised daily targets: the one place these numbers are calculated.
 * Pure functions (no database), so the same code serves the server actions, the pages and the tests.
 *
 * Methods
 *  - BMI = weight (kg) / height (m)². A screening number only, never a diagnosis.
 *  - BMR: Mifflin-St Jeor (1990): 10·kg + 6.25·cm − 5·age + s, s = +5 (male), −161 (female).
 *    "Prefer not to say" uses the midpoint (−78).
 *  - TDEE = BMR × activity factor (1.2 / 1.375 / 1.55 / 1.725 / 1.9).
 *  - Goal: lose = TDEE − min(500, 20% of TDEE); gain = TDEE + 10% of TDEE (250–400 kcal);
 *    maintain = TDEE. A loss target never goes below BMR or the sex floor (1,200 / 1,500 kcal).
 *  - Protein 1.0 g/kg (1.2 g/kg when losing or gaining), using the weight at BMI 25 as the reference
 *    weight when BMI is above 25; held within 10–30% of energy.
 *  - Fat 25% of energy (inside the 20–35% acceptable range); carbohydrate is the remainder.
 *  - Fibre 14 g per 1,000 kcal (IOM adequate intake), 20–40 g.
 *  - Water 30 ml per kg plus an activity allowance, 1.5–4 L.
 * Users with special nutritional needs or under 18 get no generated targets (see `computePlan`).
 */

export const SEXES = ["female", "male", "unspecified"] as const;
export type Sex = (typeof SEXES)[number];
export const SEX_LABEL: Record<Sex, string> = { female: "Female", male: "Male", unspecified: "Prefer not to say" };

export const ACTIVITY_LEVELS = ["sedentary", "light", "moderate", "very", "extreme"] as const;
export type ActivityLevel = (typeof ACTIVITY_LEVELS)[number];
export const ACTIVITY: Record<ActivityLevel, { label: string; hint: string; factor: number; waterBonusMl: number }> = {
  sedentary: { label: "Sedentary", hint: "Mostly sitting, little or no exercise", factor: 1.2, waterBonusMl: 0 },
  light: { label: "Lightly active", hint: "Light exercise or walking 1–3 days a week", factor: 1.375, waterBonusMl: 250 },
  moderate: { label: "Moderately active", hint: "Moderate exercise 3–5 days a week", factor: 1.55, waterBonusMl: 500 },
  very: { label: "Very active", hint: "Hard exercise 6–7 days a week", factor: 1.725, waterBonusMl: 750 },
  extreme: { label: "Extremely active", hint: "Physical job plus hard daily training", factor: 1.9, waterBonusMl: 1000 },
};

export const WEIGHT_GOALS = ["lose", "maintain", "gain"] as const;
export type WeightGoal = (typeof WEIGHT_GOALS)[number];
export const WEIGHT_GOAL_LABEL: Record<WeightGoal, string> = { lose: "Lose weight", maintain: "Maintain weight", gain: "Gain weight" };

/** Accepted input ranges (validated again in the server action). */
export const LIMITS = {
  weightKg: { min: 25, max: 300 },
  heightCm: { min: 120, max: 230 },
  age: { min: 13, max: 100 },
} as const;

export const ADULT_AGE = 18;

export interface BodyInput {
  weightKg: number;
  heightCm: number;
  goalWeightKg: number;
  age: number;
  sex: Sex;
  activityLevel: ActivityLevel;
  weightGoal: WeightGoal;
  specialNeeds: boolean;
}

export interface PersonalTargets {
  energyKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fibreG: number;
  waterMl: number;
}

export type Flag = { level: "warn" | "info"; text: string };

export type BmiBand = "under" | "healthy" | "over" | "obese";
export const BMI_BAND_LABEL: Record<BmiBand, string> = {
  under: "Below 18.5",
  healthy: "18.5 – 24.9",
  over: "25 – 29.9",
  obese: "30 or above",
};

export interface PersonalPlan {
  /** "guidance": targets are not generated; the person is pointed to professional advice. */
  status: "ok" | "guidance";
  guidanceReasons: string[];
  bmi: number;
  bmiBand: BmiBand;
  goalBmi: number;
  bmrKcal: number;
  tdeeKcal: number;
  /** The goal actually applied (a loss request at BMI < 18.5 is applied as maintain). */
  appliedGoal: WeightGoal;
  /** kcal added to (+) or taken from (−) TDEE. */
  adjustmentKcal: number;
  floorApplied: boolean;
  targets: PersonalTargets | null;
  flags: Flag[];
  /** kg still to go toward the goal weight (positive = to lose, negative = to gain). */
  remainingKg: number;
  /** Rough estimate at the applied energy change; null when not meaningful. */
  weeksToGoal: number | null;
  /** How the water goal is built (always worked out; only used as a target when status is "ok"). */
  water: WaterPlan;
}

const round = (v: number, step = 1) => Math.round(v / step) * step;

/** Water: 30 ml per kg of body weight, plus extra for activity; kept within 1.5–4 L and rounded to 50 ml. */
export const WATER_ML_PER_KG = 30;
export const WATER_LIMITS = { min: 1500, max: 4000 } as const;

export interface WaterPlan {
  ml: number;
  /** weight × 30 ml */
  baseMl: number;
  /** extra for the chosen activity level */
  activityMl: number;
  /** set when the 1.5 L floor or 4 L ceiling changed the result */
  limited: "min" | "max" | null;
}

export function personalWater(weightKg: number, activityLevel: ActivityLevel): WaterPlan {
  const baseMl = Math.round(weightKg * WATER_ML_PER_KG);
  const activityMl = ACTIVITY[activityLevel].waterBonusMl;
  const raw = baseMl + activityMl;
  return {
    ml: round(Math.min(WATER_LIMITS.max, Math.max(WATER_LIMITS.min, raw)), 50),
    baseMl,
    activityMl,
    limited: raw < WATER_LIMITS.min ? "min" : raw > WATER_LIMITS.max ? "max" : null,
  };
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function bmiOf(weightKg: number, heightCm: number): number {
  const m = heightCm / 100;
  return Math.round((weightKg / (m * m)) * 10) / 10;
}

export function bmiBand(bmi: number): BmiBand {
  if (bmi < 18.5) return "under";
  if (bmi < 25) return "healthy";
  if (bmi < 30) return "over";
  return "obese";
}

/** Mifflin-St Jeor resting energy, kcal/day. */
export function bmrMifflin(weightKg: number, heightCm: number, age: number, sex: Sex): number {
  const s = sex === "male" ? 5 : sex === "female" ? -161 : -78;
  return 10 * weightKg + 6.25 * heightCm - 5 * age + s;
}

const SEX_FLOOR: Record<Sex, number> = { female: 1200, male: 1500, unspecified: 1350 };
const KCAL_PER_KG = 7700;

export function computePlan(input: BodyInput): PersonalPlan {
  const { weightKg, heightCm, goalWeightKg, age, sex, activityLevel, weightGoal } = input;
  const bmi = bmiOf(weightKg, heightCm);
  const band = bmiBand(bmi);
  const goalBmi = bmiOf(goalWeightKg, heightCm);
  const bmr = bmrMifflin(weightKg, heightCm, age, sex);
  const tdee = bmr * ACTIVITY[activityLevel].factor;
  const remainingKg = Math.round((weightKg - goalWeightKg) * 10) / 10;
  const flags: Flag[] = [];

  // Goal weight checks (flags, never diagnoses).
  if (goalBmi < 18.5) flags.push({ level: "warn", text: `A goal of ${goalWeightKg} kg gives a BMI of ${goalBmi}, below the 18.5 often used as the lower end of a healthy range for your height. Please consider a higher goal or talk to a dietitian.` });
  else if (goalBmi >= 30 && weightGoal === "gain") flags.push({ level: "warn", text: `A goal of ${goalWeightKg} kg gives a BMI of ${goalBmi}. Gaining toward that range may not support your health; a professional can help set a goal.` });
  if (weightGoal === "lose" && remainingKg <= 0) flags.push({ level: "info", text: "Your goal weight isn't below your current weight. Check your goal, or choose 'Maintain weight'." });
  if (weightGoal === "gain" && remainingKg >= 0) flags.push({ level: "info", text: "Your goal weight isn't above your current weight. Check your goal, or choose 'Maintain weight'." });
  if (Math.abs(remainingKg) / weightKg > 0.2) flags.push({ level: "info", text: "That's a large change. Steady progress over months is safer; a dietitian can help you plan it." });
  if (bmi >= 40 || bmi < 16) flags.push({ level: "warn", text: "At this BMI, personal advice from a doctor or registered dietitian is strongly recommended alongside these estimates." });

  // Cases where no targets are generated.
  const guidanceReasons: string[] = [];
  if (input.specialNeeds) guidanceReasons.push("You told us you are pregnant or breastfeeding, have a medical condition that affects your diet, or have a history of disordered eating. Your needs are best set with a doctor or registered dietitian.");
  if (age < ADULT_AGE) guidanceReasons.push("These equations are for adults. Under 18, energy needs change with growth, so please ask a doctor or dietitian.");

  // A loss deficit is never applied when BMI is already below 18.5.
  let appliedGoal: WeightGoal = weightGoal;
  if (weightGoal === "lose" && band === "under") {
    appliedGoal = "maintain";
    flags.push({ level: "warn", text: `Your BMI is ${bmi}, below 18.5, so we haven't applied a calorie deficit. Targets are set to maintain your weight.` });
  }

  let energy = tdee;
  let floorApplied = false;
  if (appliedGoal === "lose") {
    const floor = Math.min(Math.max(bmr, SEX_FLOOR[sex]), tdee);
    const wanted = tdee - Math.min(500, tdee * 0.2);
    energy = Math.max(wanted, floor);
    floorApplied = energy > wanted;
    if (tdee - energy < 100) flags.push({ level: "info", text: "Your energy needs leave little room for a safe deficit. More daily activity is a better lever than eating less." });
  } else if (appliedGoal === "gain") {
    energy = tdee + clamp(tdee * 0.1, 250, 400);
  }
  energy = round(energy, 10);
  const adjustmentKcal = round(energy - tdee, 10) || 0; // never -0

  // Macros.
  const refWeight = bmi > 25 ? 25 * (heightCm / 100) ** 2 : weightKg;
  const perKg = appliedGoal === "maintain" ? 1.0 : 1.2;
  const proteinG = round(clamp(refWeight * perKg, (energy * 0.1) / 4, (energy * 0.3) / 4));
  const fatG = round((energy * 0.25) / 9);
  const carbsG = round((energy - proteinG * 4 - fatG * 9) / 4);
  const fibreG = round(clamp((energy / 1000) * 14, 20, 40));
  const water = personalWater(weightKg, activityLevel);
  const waterMl = water.ml;

  const dailyChange = Math.abs(adjustmentKcal);
  const heading = appliedGoal === "lose" ? remainingKg > 0 : appliedGoal === "gain" ? remainingKg < 0 : false;
  const weeksToGoal = heading && dailyChange >= 100 ? Math.ceil((Math.abs(remainingKg) * KCAL_PER_KG) / (dailyChange * 7)) : null;

  const status = guidanceReasons.length ? "guidance" : "ok";
  return {
    status,
    guidanceReasons,
    bmi,
    bmiBand: band,
    goalBmi,
    bmrKcal: Math.round(bmr),
    tdeeKcal: Math.round(tdee),
    appliedGoal,
    adjustmentKcal,
    floorApplied,
    targets: status === "ok" ? { energyKcal: energy, proteinG, carbsG, fatG, fibreG, waterMl } : null,
    flags,
    remainingKg,
    weeksToGoal: status === "ok" ? weeksToGoal : null,
    water,
  };
}

export const isSex = (v: string): v is Sex => (SEXES as readonly string[]).includes(v);
export const isActivity = (v: string): v is ActivityLevel => (ACTIVITY_LEVELS as readonly string[]).includes(v);
export const isWeightGoal = (v: string): v is WeightGoal => (WEIGHT_GOALS as readonly string[]).includes(v);
