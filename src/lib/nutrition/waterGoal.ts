/**
 * When the daily water goal follows the person's body details.
 * The water goal has its own basis, separate from the energy/macro targets, so it can stay
 * personal even when someone types in their own calorie targets.
 */
import type { PersonalPlan } from "./personal";
import { GENERAL_REFERENCE } from "./reference";

export type WaterBasis = "general_reference" | "user_set" | "personalised";
export const WATER_BASES: readonly WaterBasis[] = ["general_reference", "user_set", "personalised"];
export const asWaterBasis = (v: string | null | undefined): WaterBasis => (WATER_BASES as readonly string[]).includes(v ?? "") ? (v as WaterBasis) : "general_reference";

export const WATER_BASIS_LABEL: Record<WaterBasis, string> = {
  personalised: "personalised for you",
  user_set: "set by you",
  general_reference: "general reference value",
};

export interface WaterGoal {
  waterMl: number;
  waterBasis: WaterBasis;
}

/**
 * The water goal to store after body details or weight change, or null to leave it as it is.
 * - "apply" (the person saved their body info or asked for personal targets): use the personal goal.
 * - "if-personalised" (a weight was logged or deleted): only update a goal that is already personal,
 *   so a number the person typed in is never replaced.
 * No personal goal is set for people pointed to professional advice (pregnancy, medical
 * conditions, under 18): some conditions come with fluid limits. A personal goal they had falls
 * back to the general reference value.
 */
export function nextWaterGoal(mode: "apply" | "if-personalised", current: WaterGoal | null, plan: PersonalPlan | null): WaterGoal | null {
  if (!plan) return null;
  const follows = mode === "apply" || !current || current.waterBasis === "personalised";
  if (!follows) return null;
  if (plan.status === "ok") return { waterMl: plan.water.ml, waterBasis: "personalised" };
  if (!current || current.waterBasis === "personalised") return { waterMl: GENERAL_REFERENCE.waterMl, waterBasis: "general_reference" };
  return null;
}
