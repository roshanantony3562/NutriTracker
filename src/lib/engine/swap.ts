import { round } from "../nutrition/calc";
import { type Diet, type MealType, type NutrientKey, type NutrientValues, MEAL_LABEL, NUTRIENT_META } from "../nutrition/types";
import { BALANCE_NUTRIENTS, DAY_PLAN, FACTOR_LABEL, type FactorKey, MEAL_SHARE, RANKING_WEIGHTS, SWAP_NUTRIENTS } from "./config";
import type { GapResult, Targets } from "./gaps";

export interface Candidate {
  id: string;
  name: string;
  localNames: string[];
  category: string;
  diet: Diet;
  /** null = allergen data unknown */
  allergens: string[] | null;
  ingredients: string[];
  ingredientsComplete: boolean;
  mealTypes: MealType[];
  prepMinutes: number | null;
  servingLabel: string;
  servingGrams: number;
  /** Nutrients for ONE default serving. */
  nutrients: NutrientValues;
  source: string;
}

export interface UserPrefs {
  diet: Diet;
  dislikes: string[];
  allergies: string[];
  availableIngredients: string[];
}

export interface History {
  /** Food ids eaten in the recent window (repeats allowed). */
  recentFoodIds: string[];
  /** Categories of previously accepted suggestions. */
  acceptedCategories: string[];
  /** Food ids of previously rejected suggestions (repeats allowed). */
  rejectedFoodIds: string[];
}

/** What the day's log says so far. Optional: without it the engine ranks on gaps alone. */
export interface DayContext {
  /** Energy logged today; null when nothing (or no energy data) is logged. */
  eatenKcal: number | null;
  /** Meal slots with nothing logged yet (the slot being planned is usually one of them). */
  openSlots: MealType[];
  /** Foods already eaten today: suggesting them again is avoided. */
  eatenTodayIds: string[];
}

export interface SwapInput {
  gaps: GapResult[];
  targets: Targets;
  mealType: MealType;
  prefs: UserPrefs;
  candidates: Candidate[];
  history: History;
  /** target energy − logged energy; null when unknown. */
  remainingEnergyKcal: number | null;
  day?: DayContext;
  weights?: Record<FactorKey, number>;
  limit?: number;
}

export interface Factor {
  value: number; // 0–1
  weight: number;
  weighted: number;
  reason: string;
}

export interface ScoredSuggestion {
  candidate: Candidate;
  score: number;
  factors: Record<FactorKey, Factor>;
  explanation: string[];
  missingData: string[];
  /** One plain sentence: why this option, in terms of today's log. */
  why: string;
}

export interface Exclusion {
  id: string;
  name: string;
  reason: string;
}

/**
 * gap     – the log shows a nutrient possibly below target: aim to fill it
 * balance – no clear gap (or little eaten yet): a balanced, filling meal
 * light   – the energy target is already met: low-energy, fibre-rich options
 */
export type PlanMode = "gap" | "balance" | "light";

export interface MealPlanTarget {
  mode: PlanMode;
  list: { key: NutrientKey; deficit: number }[];
  /** Energy this meal should roughly bring (remaining energy split across open slots); null when unknown. */
  mealEnergyKcal: number | null;
  preferLight: boolean;
  /** "little" when under a quarter of the energy target has been logged. */
  intake: "unknown" | "little" | "some" | "met";
}

export interface SwapResult {
  mode: PlanMode;
  targetNutrients: { key: NutrientKey; deficit: number }[];
  mealEnergyKcal: number | null;
  suggestions: ScoredSuggestion[];
  excluded: Exclusion[];
  consideredCount: number;
  notes: string[];
}

const DIET_RANK: Record<Diet, number> = { vegan: 0, vegetarian: 1, eggetarian: 2, non_vegetarian: 3 };

export function dietAllows(user: Diet, food: Diet): boolean {
  return DIET_RANK[food] <= DIET_RANK[user];
}

const norm = (s: string) => s.trim().toLowerCase();

function textOf(c: Candidate): string {
  return [c.name, ...c.localNames, ...c.ingredients].map(norm).join(" | ");
}

/** Hard constraints. Returns a reason string when the candidate must be excluded. */
export function hardExclusion(c: Candidate, prefs: UserPrefs): string | null {
  if (!dietAllows(prefs.diet, c.diet)) return `Not compatible with your ${prefs.diet.replace("_", "-")} preference`;

  const text = textOf(c);
  const disliked = prefs.dislikes.map(norm).filter(Boolean).find((d) => text.includes(d));
  if (disliked) return `Contains something you listed as disliked ("${disliked}")`;

  const allergies = prefs.allergies.map(norm).filter(Boolean);
  if (allergies.length > 0) {
    if (c.allergens === null || !c.ingredientsComplete) {
      return "Allergen/ingredient data is incomplete, so it can't be treated as safe for your declared allergies";
    }
    const hit = allergies.find((a) => c.allergens!.map(norm).includes(a) || text.includes(a));
    if (hit) return `Contains or may contain "${hit}", which you declared as an allergy`;
  }
  return null;
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function fmtAmount(n: number, key: NutrientKey): string {
  const v = key === "energyKcal" || n >= 100 ? Math.round(n) : round(n, 1);
  return `${v} ${NUTRIENT_META[key].unit}`;
}

/** Energy this meal should roughly bring: what's left of the target, split over the open slots by typical share. */
export function mealEnergyShare(remainingKcal: number | null, mealType: MealType, openSlots: MealType[]): number | null {
  if (remainingKcal === null) return null;
  if (remainingKcal <= 0) return 0;
  const slots = openSlots.includes(mealType) ? openSlots : [...openSlots, mealType];
  const total = slots.reduce((s, m) => s + MEAL_SHARE[m], 0);
  return round(remainingKcal * (MEAL_SHARE[mealType] / total), 0);
}

/** Decide which nutrients to aim for and how much is "missing", using the day's log when given. */
export function chooseTargets(
  gaps: GapResult[],
  targets: Targets,
  mealType: MealType,
  day?: DayContext,
  remainingEnergyKcal: number | null = null,
): MealPlanTarget {
  const energyTarget = targets.energyKcal ?? null;
  const intake: MealPlanTarget["intake"] =
    !day || energyTarget === null
      ? "unknown"
      : remainingEnergyKcal !== null && remainingEnergyKcal <= DAY_PLAN.energyMetKcal
        ? "met"
        : day.eatenKcal === null || day.eatenKcal < energyTarget * DAY_PLAN.lowIntakeShare
          ? "little"
          : "some";
  const mealEnergyKcal = day ? mealEnergyShare(remainingEnergyKcal, mealType, day.openSlots) : null;
  const preferLight = intake === "met";

  const below = gaps
    .filter((g) => g.status === "below" && g.deficit !== null && g.deficit > 0 && SWAP_NUTRIENTS.includes(g.key))
    // Once the energy target is met, never chase an energy "gap".
    .filter((g) => !(preferLight && g.key === "energyKcal"))
    .map((g) => ({ key: g.key, deficit: g.deficit as number }));
  if (below.length > 0) return { mode: "gap", list: below, mealEnergyKcal, preferLight, intake };

  if (preferLight) {
    // Enough energy already: favour fibre (and protein if a target exists) per typical meal share.
    const share = MEAL_SHARE[mealType];
    const list = (["fibreG"] as NutrientKey[])
      .map((key) => ({ key, deficit: round((targets[key] ?? 0) * share, 1) }))
      .filter((t) => t.deficit > 0);
    return { mode: "light", list, mealEnergyKcal, preferLight, intake };
  }

  const share = MEAL_SHARE[mealType];
  const list = BALANCE_NUTRIENTS.map((key) => ({ key, deficit: round((targets[key] ?? 0) * share, 1) })).filter((t) => t.deficit > 0);
  return { mode: "balance", list, mealEnergyKcal, preferLight, intake };
}

function whySentence(c: Candidate, plan: MealPlanTarget, gapKeys: NutrientKey[], eatenToday: boolean): string {
  const n = c.nutrients;
  const bits: string[] = [];
  const top = gapKeys.find((k) => n[k] !== null && (n[k] as number) > 0);
  if (plan.mode === "gap" && top) {
    bits.push(`${fmtAmount(n[top] as number, top)} ${NUTRIENT_META[top].label.toLowerCase()} per serving, and your log looks possibly low in ${NUTRIENT_META[top].label.toLowerCase()} today`);
  } else if (plan.mode === "light") {
    const fib = n.fibreG;
    bits.push(
      `You've reached your energy target, so this is a lighter option${n.energyKcal !== null ? ` (${Math.round(n.energyKcal)} kcal)` : ""}${fib !== null && fib >= 2 ? ` with ${fmtAmount(fib, "fibreG")} fibre` : ""}`,
    );
  } else if (plan.intake === "little") {
    bits.push(`Little is logged so far today, so this is a balanced, filling option${n.proteinG !== null ? ` with ${fmtAmount(n.proteinG, "proteinG")} protein` : ""}`);
  } else {
    const p = n.proteinG;
    const f = n.fibreG;
    bits.push(`A balanced pick${p !== null ? ` with ${fmtAmount(p, "proteinG")} protein` : ""}${f !== null ? ` and ${fmtAmount(f, "fibreG")} fibre` : ""}`);
  }
  if (plan.mealEnergyKcal && n.energyKcal !== null && !plan.preferLight) {
    bits.push(`about ${Math.round(n.energyKcal)} of the ~${plan.mealEnergyKcal} kcal left for this meal`);
  }
  if (eatenToday) bits.push("note: you already had it today");
  return bits.join("; ") + ".";
}

export function scoreCandidate(c: Candidate, input: SwapInput, plan: MealPlanTarget | { key: NutrientKey; deficit: number }[]): ScoredSuggestion {
  // Accept a bare target list for backward compatibility with older callers/tests.
  const p: MealPlanTarget = Array.isArray(plan) ? { mode: "gap", list: plan, mealEnergyKcal: null, preferLight: false, intake: "unknown" } : plan;
  const targetList = p.list;
  const w = input.weights ?? RANKING_WEIGHTS;
  const missingData: string[] = [];

  // 1. Goal contribution
  const parts: string[] = [];
  let goalSum = 0;
  for (const t of targetList) {
    const amt = c.nutrients[t.key];
    if (amt === null) {
      missingData.push(`${NUTRIENT_META[t.key].label} value is unknown for this item, so it counts as no contribution.`);
      continue;
    }
    const share = clamp01(amt / t.deficit);
    goalSum += share;
    parts.push(`${Math.round(share * 100)}% of the ${NUTRIENT_META[t.key].label.toLowerCase()} gap (${fmtAmount(amt, t.key)} of ~${fmtAmount(t.deficit, t.key)})`);
  }
  let goal = targetList.length ? goalSum / targetList.length : 0;
  let goalReason = parts.length ? `Covers ${parts.join("; ")}.` : "No usable nutrient data for the targeted nutrients.";
  const energy = c.nutrients.energyKcal;

  // Day-aware energy fit (only when the day's log was supplied).
  if (input.day && p.mealEnergyKcal !== null && energy !== null) {
    let fit: number;
    if (p.preferLight) {
      fit = clamp01(1 - energy / DAY_PLAN.lightKcal);
      goalReason += ` Energy target already met: lighter options score higher (${Math.round(energy)} kcal per serving).`;
    } else if (p.mealEnergyKcal > 0) {
      fit = clamp01(1 - Math.abs(energy - p.mealEnergyKcal) / p.mealEnergyKcal);
      goalReason += ` ${Math.round(energy)} kcal against ~${p.mealEnergyKcal} kcal left for this meal.`;
    } else fit = 0;
    goal = (1 - DAY_PLAN.energyFitShare) * goal + DAY_PLAN.energyFitShare * fit;
  }
  if (input.remainingEnergyKcal !== null && energy !== null && energy > Math.max(input.remainingEnergyKcal, 0) + 100) {
    goal *= 0.7;
    goalReason += ` Reduced by 30% because one serving (${Math.round(energy)} kcal) would go past your remaining energy target.`;
  }

  // 2. Preference
  const timesRejected = input.history.rejectedFoodIds.filter((id) => id === c.id).length;
  const acceptedCat = input.history.acceptedCategories.includes(c.category);
  const preference = clamp01(0.7 + (acceptedCat ? 0.15 : 0) - 0.35 * timesRejected + (input.prefs.diet === c.diet ? 0.15 : 0));
  const prefBits = ["Matches your dietary pattern and has none of your disliked foods"];
  if (input.prefs.diet === c.diet) prefBits.push("exactly matches your diet type");
  if (acceptedCat) prefBits.push("you have accepted similar suggestions before");
  if (timesRejected) prefBits.push(`you rejected it ${timesRejected} time(s) before`);
  const preferenceReason = prefBits.join("; ") + ".";

  // 3. Practicality: prep time (+ available ingredients if provided)
  let prep: number;
  let pracReason: string;
  if (c.prepMinutes === null) {
    prep = 0.5;
    pracReason = "Preparation time unknown.";
  } else {
    prep = c.prepMinutes <= 10 ? 1 : c.prepMinutes <= 20 ? 0.8 : c.prepMinutes <= 40 ? 0.5 : 0.3;
    pracReason = `About ${c.prepMinutes} min to prepare.`;
  }
  let practicality = prep;
  const avail = input.prefs.availableIngredients.map(norm).filter(Boolean);
  if (avail.length && c.ingredients.length) {
    const have = c.ingredients.filter((i) => avail.some((a) => norm(i).includes(a) || a.includes(norm(i)))).length;
    const ratio = have / c.ingredients.length;
    practicality = 0.5 * prep + 0.5 * ratio;
    pracReason += ` You have ${have} of ${c.ingredients.length} listed ingredients.`;
  }

  // 4. Variety: recent days, and never the same food twice in one day if avoidable.
  const eatenToday = input.day?.eatenTodayIds.includes(c.id) ?? false;
  const recent = input.history.recentFoodIds.filter((id) => id === c.id).length;
  const variety = eatenToday ? 0 : recent === 0 ? 1 : recent === 1 ? 0.5 : 0;
  const varietyReason = eatenToday ? "Already eaten today." : recent === 0 ? "Not eaten in the last few days." : `Eaten ${recent} time(s) in the last few days.`;

  const values: Record<FactorKey, [number, string]> = {
    goal: [goal, goalReason],
    preference: [preference, preferenceReason],
    practicality: [practicality, pracReason],
    variety: [variety, varietyReason],
  };
  const factors = Object.fromEntries(
    (Object.keys(values) as FactorKey[]).map((k) => {
      const value = round(values[k][0], 3);
      return [k, { value, weight: w[k], weighted: round(value * w[k], 4), reason: values[k][1] }];
    }),
  ) as Record<FactorKey, Factor>;

  const score = round(
    (Object.keys(factors) as FactorKey[]).reduce((s, k) => s + factors[k].weighted, 0),
    3,
  );

  // Explanation built directly from the factors, so it always matches the score.
  const explanation = (Object.keys(factors) as FactorKey[]).map(
    (k) => `${FACTOR_LABEL[k]} (${Math.round(w[k] * 100)}% weight, scored ${Math.round(factors[k].value * 100)}/100): ${factors[k].reason}`,
  );
  if (c.allergens === null || !c.ingredientsComplete) {
    missingData.push("Ingredient/allergen list is incomplete — not verified allergy-safe.");
  }

  const why = whySentence(c, p, targetList.map((t) => t.key), eatenToday);
  return { candidate: c, score, factors, explanation, missingData, why };
}

/** Full deterministic pipeline: target selection → hard filters → scoring → ranking. */
export function recommendSwaps(input: SwapInput): SwapResult {
  const plan = chooseTargets(input.gaps, input.targets, input.mealType, input.day, input.remainingEnergyKcal);
  const notes: string[] = [];
  if (plan.mode === "balance") {
    notes.push(
      plan.intake === "little"
        ? `Little has been logged today, so options are ranked as balanced, filling ${MEAL_LABEL[input.mealType].toLowerCase()} choices (protein and fibre${plan.mealEnergyKcal ? `, about ${plan.mealEnergyKcal} kcal` : ""}).`
        : `No clear gap was flagged from the logged data, so options are ranked for general balance (protein and fibre for a typical ${MEAL_LABEL[input.mealType].toLowerCase()}).`,
    );
  } else if (plan.mode === "light") {
    notes.push("Your logged energy has reached today's target, so lighter, fibre-rich options are ranked first.");
  } else if (plan.preferLight) {
    notes.push("Your logged energy has reached today's target, so lighter options that still fill the gap rank higher.");
  }

  const excluded: Exclusion[] = [];
  const eligible: Candidate[] = [];
  let consideredCount = 0;
  for (const c of input.candidates) {
    if (!c.mealTypes.includes(input.mealType)) continue;
    consideredCount++;
    const reason = hardExclusion(c, input.prefs);
    if (reason) excluded.push({ id: c.id, name: c.name, reason });
    else eligible.push(c);
  }

  // Foods already eaten today go after every fresh option (still shown if nothing else fits).
  const eatenToday = new Set(input.day?.eatenTodayIds ?? []);
  const scored = eligible
    .map((c) => scoreCandidate(c, input, plan))
    .sort(
      (a, b) =>
        Number(eatenToday.has(a.candidate.id)) - Number(eatenToday.has(b.candidate.id)) ||
        b.score - a.score ||
        a.candidate.name.localeCompare(b.candidate.name),
    );

  const limit = input.limit ?? 3;
  if (scored.length < 2) notes.push("Fewer than two options passed your filters. Consider reviewing your dislikes or allergy list.");
  return {
    mode: plan.mode,
    targetNutrients: plan.list,
    mealEnergyKcal: plan.mealEnergyKcal,
    suggestions: scored.slice(0, limit),
    excluded,
    consideredCount,
    notes,
  };
}
