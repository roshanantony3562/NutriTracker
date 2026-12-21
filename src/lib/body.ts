/**
 * Body profile + weight history service. Every function takes the signed-in user's id
 * (from requireUser) and only reads or writes that user's rows.
 * The numbers themselves come from computePlan in ./nutrition/personal (the only calculator).
 */
import type { BodyProfile } from "@prisma/client";
import { prisma } from "./db";
import { GENERAL_REFERENCE } from "./nutrition/reference";
import { type BodyInput, type PersonalPlan, computePlan, isActivity, isSex, isWeightGoal } from "./nutrition/personal";
import { asWaterBasis, nextWaterGoal } from "./nutrition/waterGoal";

export function bodyInput(weightKg: number, p: BodyProfile): BodyInput {
  return {
    weightKg,
    heightCm: p.heightCm,
    goalWeightKg: p.goalWeightKg,
    age: p.age,
    sex: isSex(p.sex) ? p.sex : "unspecified",
    activityLevel: isActivity(p.activityLevel) ? p.activityLevel : "sedentary",
    weightGoal: isWeightGoal(p.weightGoal) ? p.weightGoal : "maintain",
    specialNeeds: p.specialNeeds,
  };
}

export interface BodyState {
  profile: BodyProfile | null;
  weightKg: number | null;
  plan: PersonalPlan | null;
}

/** Profile + current plan for a user. `plan` is null until both a profile and a weight exist. */
export async function getBodyState(userId: string): Promise<BodyState> {
  const [user, profile] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { weightKg: true } }),
    prisma.bodyProfile.findUnique({ where: { userId } }),
  ]);
  const weightKg = user?.weightKg ?? null;
  return { profile, weightKg, plan: profile && weightKg ? computePlan(bodyInput(weightKg, profile)) : null };
}

/**
 * Writes the calculated targets to NutritionGoal.
 * Energy and macros (basis "personalised"):
 * - mode "apply": always (the person just saved their body info or asked for it).
 * - mode "if-personalised": only when the current targets are already personalised, so a weight
 *   update never silently replaces targets the person typed in themselves.
 * Water has its own basis and follows the same two modes (see nextWaterGoal), so it can stay
 * personal even when the calorie targets are set by hand.
 * Iron and calcium are left as they are. When targets can't be generated (special needs, under 18)
 * personalised targets fall back to the general reference values.
 */
export async function applyPersonalTargets(userId: string, mode: "apply" | "if-personalised"): Promise<PersonalPlan | null> {
  const [{ plan }, goal] = await Promise.all([getBodyState(userId), prisma.nutritionGoal.findUnique({ where: { userId } })]);
  if (!plan) return null;

  let data: Record<string, number | string> = {};
  const caloriesFollow = mode === "apply" || !goal || goal.basis === "personalised";
  if (caloriesFollow) {
    if (plan.targets) data = { ...withoutWater(plan.targets), basis: "personalised" };
    else if (!goal || goal.basis === "personalised") data = { ...withoutWater(GENERAL_REFERENCE), basis: "general_reference" };
  }
  const water = nextWaterGoal(mode, goal ? { waterMl: goal.waterMl, waterBasis: asWaterBasis(goal.waterBasis) } : null, plan);
  if (water) data = { ...data, ...water };
  if (Object.keys(data).length === 0) return plan;

  await prisma.nutritionGoal.upsert({
    where: { userId },
    update: data,
    create: { ...GENERAL_REFERENCE, basis: "general_reference", ...data, userId },
  });
  return plan;
}

function withoutWater<T extends { waterMl: number }>(t: T): Omit<T, "waterMl"> {
  const copy: Partial<T> = { ...t };
  delete copy.waterMl;
  return copy as Omit<T, "waterMl">;
}
/** User.weightKg mirrors the most recent weight entry (by date). */
export async function syncCurrentWeight(userId: string): Promise<number | null> {
  const latest = await prisma.weightEntry.findFirst({ where: { userId }, orderBy: [{ date: "desc" }, { updatedAt: "desc" }] });
  const weightKg = latest?.weightKg ?? null;
  await prisma.user.update({ where: { id: userId }, data: { weightKg } });
  return weightKg;
}

/** Removes everything weight-related (used when weight features are switched off). */
export async function clearBodyData(userId: string) {
  const goal = await prisma.nutritionGoal.findUnique({ where: { userId } });
  await prisma.$transaction([
    prisma.weightEntry.deleteMany({ where: { userId } }),
    prisma.bodyProfile.deleteMany({ where: { userId } }),
    // Targets worked out from the deleted details go back to the general reference values.
    ...(goal && (goal.basis === "personalised" || goal.waterBasis === "personalised")
      ? [
          prisma.nutritionGoal.update({
            where: { userId },
            data: {
              ...(goal.basis === "personalised" ? { ...withoutWater(GENERAL_REFERENCE), basis: "general_reference" } : {}),
              ...(goal.waterBasis === "personalised" ? { waterMl: GENERAL_REFERENCE.waterMl, waterBasis: "general_reference" } : {}),
            },
          }),
        ]
      : []),
  ]);
}
