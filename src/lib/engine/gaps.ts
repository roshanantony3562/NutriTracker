import { type AggregateResult, coverageRatio, isPartial, round } from "../nutrition/calc";
import { CORE_KEYS, NUTRIENT_KEYS, NUTRIENT_META, type MealType, type NutrientKey } from "../nutrition/types";
import { GAP_THRESHOLDS, MEAL_SHARE, OVER_CHECK } from "./config";

export type Targets = Partial<Record<NutrientKey, number | null>>;

export type ConfidenceLevel = "none" | "low" | "medium" | "high";

export interface Completeness {
  mealsLogged: MealType[];
  /** Approximate share of a typical day covered by the logged meal slots (0–1). */
  dayShare: number;
  /** Average share of logged items with data, across core nutrients (0–1). */
  dataCoverage: number;
  level: ConfidenceLevel;
  summary: string;
}

export function assessCompleteness(loggedMealTypes: MealType[], agg: AggregateResult): Completeness {
  const mealsLogged = [...new Set(loggedMealTypes)];
  const dayShare = Math.min(
    1,
    round(
      mealsLogged.reduce((s, m) => s + MEAL_SHARE[m], 0),
      2,
    ),
  );
  const dataCoverage =
    agg.itemCount === 0 ? 0 : round(CORE_KEYS.reduce((s, k) => s + coverageRatio(agg.coverage[k]), 0) / CORE_KEYS.length, 2);

  let level: ConfidenceLevel;
  if (agg.itemCount === 0) level = "none";
  else if (dayShare >= 0.9 && dataCoverage >= 0.9) level = "high";
  else if (dayShare >= 0.6 && dataCoverage >= 0.75) level = "medium";
  else level = "low";

  const pct = Math.round(dayShare * 100);
  const summary =
    level === "none"
      ? "Nothing logged yet for this day."
      : `Logged meals cover roughly ${pct}% of a typical day; ${Math.round(dataCoverage * 100)}% of logged items have core nutrient data.` +
        (level === "low" ? " That is too little to judge possible gaps reliably." : "");

  return { mealsLogged, dayShare, dataCoverage, level, summary };
}

export type GapStatus = "below" | "on_track" | "above" | "unknown" | "insufficient_data" | "no_target";

export interface GapResult {
  key: NutrientKey;
  logged: number | null;
  target: number | null;
  /** Target scaled to the share of the day that has been logged. */
  expectedByNow: number | null;
  ratio: number | null;
  status: GapStatus;
  /** expectedByNow − logged, when status is "below". */
  deficit: number | null;
  partial: boolean;
  caveat: string;
}

/**
 * Compare confirmed logged intake with targets, scaled to how much of the day is logged.
 * Never treats unknown values as zero; never flags anything when data is insufficient.
 */
export function analyseGaps(agg: AggregateResult, targets: Targets, completeness: Completeness): GapResult[] {
  return NUTRIENT_KEYS.map((key): GapResult => {
    const { label, unit } = NUTRIENT_META[key];
    const target = targets[key] ?? null;
    const logged = agg.totals[key];
    const cov = agg.coverage[key];
    const partial = isPartial(cov);
    const base = { key, logged, target, partial };

    if (target === null || target <= 0) {
      return { ...base, expectedByNow: null, ratio: null, status: "no_target", deficit: null, caveat: `No ${label.toLowerCase()} target set.` };
    }
    const expectedByNow = round(target * completeness.dayShare, 1);

    if (completeness.level === "none") {
      return { ...base, expectedByNow, ratio: null, status: "insufficient_data", deficit: null, caveat: "Nothing logged yet." };
    }
    if (logged === null || coverageRatio(cov) < GAP_THRESHOLDS.minNutrientCoverage) {
      return {
        ...base,
        expectedByNow,
        ratio: null,
        status: "unknown",
        deficit: null,
        caveat: `Only ${cov.known} of ${cov.total} logged items have ${label.toLowerCase()} data, so this can't be judged. Unknown is not the same as zero.`,
      };
    }
    const ratio = expectedByNow > 0 ? round(logged / expectedByNow, 2) : null;

    if (completeness.level === "low") {
      return {
        ...base,
        expectedByNow,
        ratio,
        status: "insufficient_data",
        deficit: null,
        caveat: "Too little of the day is logged to suggest a gap.",
      };
    }

    const partialNote = partial ? ` Some items lack ${label.toLowerCase()} data, so the true value may be higher.` : "";

    if (ratio !== null && ratio < GAP_THRESHOLDS.below) {
      const deficit = round(expectedByNow - logged, 1);
      return {
        ...base,
        expectedByNow,
        ratio,
        status: "below",
        deficit,
        caveat:
          `Logged ${label.toLowerCase()} (${fmt(logged)} ${unit}) is below the share of your target expected for the meals logged (${fmt(expectedByNow)} ${unit}). ` +
          `This is a food-log estimate, not a diagnosis.` +
          partialNote,
      };
    }
    if (ratio !== null && ratio > GAP_THRESHOLDS.above && OVER_CHECK.includes(key)) {
      return {
        ...base,
        expectedByNow,
        ratio,
        status: "above",
        deficit: null,
        caveat: `Logged ${label.toLowerCase()} is above the share expected for the meals logged. One day rarely matters — look at weekly patterns.`,
      };
    }
    return { ...base, expectedByNow, ratio, status: "on_track", deficit: null, caveat: `Within the expected range for the meals logged.${partialNote}` };
  });
}

function fmt(n: number): string {
  return n >= 100 ? String(Math.round(n)) : String(round(n, 1));
}
