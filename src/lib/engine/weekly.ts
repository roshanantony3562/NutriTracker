import { round } from "../nutrition/calc";
import type { MealType, NutrientValues } from "../nutrition/types";
import { MEAL_SHARE } from "./config";
import type { Targets } from "./gaps";

export interface DaySummary {
  date: string;
  mealTypes: MealType[];
  itemCount: number;
  totals: NutrientValues;
  waterMl: number;
}

export interface WeeklyResult {
  daysWithLogs: number;
  completeDays: number;
  breakfastDays: number;
  avgEnergyCompleteDays: number | null;
  proteinTargetDays: number;
  fibreTargetDays: number;
  waterGoalDays: number;
  insights: string[];
  coachSuggestions: string[];
}

export function dayShare(mealTypes: MealType[]): number {
  return Math.min(1, round([...new Set(mealTypes)].reduce((s, m) => s + MEAL_SHARE[m], 0), 2));
}

/**
 * Weekly patterns and supportive, non-shaming insights (FR-11, FR-12).
 * Goal changes are only ever *suggested*; nothing is applied automatically.
 */
export function weeklySummary(days: DaySummary[], targets: Targets, waterGoalMl: number | null): WeeklyResult {
  const logged = days.filter((d) => d.itemCount > 0);
  const complete = logged.filter((d) => dayShare(d.mealTypes) >= 0.9);
  const breakfastDays = logged.filter((d) => d.mealTypes.includes("breakfast")).length;

  const energies = complete.map((d) => d.totals.energyKcal).filter((v): v is number => v !== null);
  const avgEnergy = energies.length ? round(energies.reduce((a, b) => a + b, 0) / energies.length, 0) : null;

  const meets = (key: "proteinG" | "fibreG") =>
    complete.filter((d) => {
      const t = targets[key];
      const v = d.totals[key];
      return t && v !== null && v >= 0.9 * t;
    }).length;
  const proteinTargetDays = meets("proteinG");
  const fibreTargetDays = meets("fibreG");
  const waterGoalDays = waterGoalMl ? days.filter((d) => d.waterMl >= waterGoalMl).length : 0;

  const insights: string[] = [];
  const n = days.length;
  if (logged.length === 0) {
    insights.push("No meals logged this week yet. Logging even one meal a day helps build a useful picture.");
  } else {
    insights.push(`You logged food on ${logged.length} of ${n} days — ${complete.length} of them look fully logged.`);
    if (breakfastDays < logged.length) insights.push(`Breakfast was logged on ${breakfastDays} of ${logged.length} logged days.`);
    else insights.push("Breakfast was logged on every logged day — nice consistency.");
    if (complete.length > 0) {
      if (targets.proteinG) insights.push(`Protein reached about your target on ${proteinTargetDays} of ${complete.length} fully logged days.`);
      if (targets.fibreG) {
        insights.push(
          fibreTargetDays < complete.length / 2
            ? `Fibre reached your target on ${fibreTargetDays} of ${complete.length} fully logged days. Pulses, whole grains, fruit and vegetables are common fibre sources.`
            : `Fibre reached your target on ${fibreTargetDays} of ${complete.length} fully logged days.`,
        );
      }
    } else {
      insights.push("No day looks fully logged yet, so target comparisons are skipped to avoid misleading numbers.");
    }
  }
  if (waterGoalMl) insights.push(`Water goal reached on ${waterGoalDays} of ${n} days.`);

  const coachSuggestions: string[] = [];
  if (complete.length >= 3 && avgEnergy !== null && targets.energyKcal) {
    const r = avgEnergy / targets.energyKcal;
    if (r < 0.7) {
      coachSuggestions.push(
        `On fully logged days your energy averaged ${avgEnergy} kcal, well under your ${targets.energyKcal} kcal target. Some items may be missing from logs, or the target may not fit you — you could review it. Nothing is changed automatically.`,
      );
    } else if (r > 1.25) {
      coachSuggestions.push(
        `On fully logged days your energy averaged ${avgEnergy} kcal, above your ${targets.energyKcal} kcal target. You could review whether the target still reflects your activity. Nothing is changed automatically.`,
      );
    }
  }

  return {
    daysWithLogs: logged.length,
    completeDays: complete.length,
    breakfastDays,
    avgEnergyCompleteDays: avgEnergy,
    proteinTargetDays,
    fibreTargetDays,
    waterGoalDays,
    insights,
    coachSuggestions,
  };
}
