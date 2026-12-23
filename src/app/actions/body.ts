"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { applyPersonalTargets, getBodyState, syncCurrentWeight } from "@/lib/body";
import { addDays, formatDay, isLoggableDate, todayIso } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { isId } from "@/lib/ids";
import { ACTIVITY_LEVELS, LIMITS, SEXES, WEIGHT_GOALS } from "@/lib/nutrition/personal";
import { GENERAL_REFERENCE } from "@/lib/nutrition/reference";
import type { FormState } from "./auth";

const kg = (label: string) =>
  z.coerce
    .number({ message: `Enter your ${label} in kg` })
    .min(LIMITS.weightKg.min, `${label[0].toUpperCase()}${label.slice(1)} must be between ${LIMITS.weightKg.min} and ${LIMITS.weightKg.max} kg`)
    .max(LIMITS.weightKg.max, `${label[0].toUpperCase()}${label.slice(1)} must be between ${LIMITS.weightKg.min} and ${LIMITS.weightKg.max} kg`)
    .transform((v) => Math.round(v * 10) / 10);

const bodySchema = z.object({
  weightKg: kg("current weight"),
  heightCm: z.coerce
    .number({ message: "Enter your height in cm" })
    .min(LIMITS.heightCm.min, `Height must be between ${LIMITS.heightCm.min} and ${LIMITS.heightCm.max} cm`)
    .max(LIMITS.heightCm.max, `Height must be between ${LIMITS.heightCm.min} and ${LIMITS.heightCm.max} cm`)
    .transform((v) => Math.round(v * 10) / 10),
  goalWeightKg: kg("goal weight"),
  age: z.coerce
    .number({ message: "Enter your age in years" })
    .int("Enter your age in whole years")
    .min(LIMITS.age.min, `Age must be between ${LIMITS.age.min} and ${LIMITS.age.max}`)
    .max(LIMITS.age.max, `Age must be between ${LIMITS.age.min} and ${LIMITS.age.max}`),
  sex: z.enum(SEXES, { message: "Choose the option used for the energy equation" }),
  activityLevel: z.enum(ACTIVITY_LEVELS, { message: "Choose your activity level" }),
  weightGoal: z.enum(WEIGHT_GOALS, { message: "Choose your goal" }),
  specialNeeds: z.string().optional(),
  setup: z.string().optional(),
});

/** Save body info (create or edit), record the weight in history if it changed, and apply personalised targets. */
export async function saveBodyProfile(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = bodySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { weightKg, setup, specialNeeds, ...rest } = parsed.data;
  const profile = { ...rest, specialNeeds: specialNeeds === "on" };
  const today = todayIso();

  const latest = await prisma.weightEntry.findFirst({ where: { userId: user.id }, orderBy: [{ date: "desc" }, { updatedAt: "desc" }] });
  await prisma.$transaction([
    prisma.bodyProfile.upsert({ where: { userId: user.id }, update: profile, create: { ...profile, userId: user.id } }),
    prisma.user.update({ where: { id: user.id }, data: { weightFeatures: true, weightKg } }),
    // History: only a changed weight adds a point; the same day updates that day's point.
    ...(latest?.weightKg === weightKg
      ? []
      : [
          prisma.weightEntry.upsert({
            where: { userId_date: { userId: user.id, date: today } },
            update: { weightKg },
            create: { userId: user.id, date: today, weightKg },
          }),
        ]),
  ]);
  await syncCurrentWeight(user.id);
  const plan = await applyPersonalTargets(user.id, "apply");

  revalidatePath("/", "layout");
  if (setup) redirect("/dashboard");
  return {
    ok: plan?.targets
      ? `Saved. Your daily targets are now ${plan.targets.energyKcal.toLocaleString("en-IN")} kcal and ${plan.targets.proteinG} g protein`
      : "Saved. We haven't generated targets; see the note below",
  };
}

const weightSchema = z.object({
  weightKg: kg("weight"),
  date: z.string().refine(isLoggableDate, "Choose today or an earlier date"),
});

/** Add (or correct) the weight for one day. Other days are never touched. */
export async function logWeight(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = weightSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { weightKg, date } = parsed.data;
  if (date < addDays(todayIso(), -3650)) return { error: "Choose a date within the last 10 years" };

  await prisma.weightEntry.upsert({
    where: { userId_date: { userId: user.id, date } },
    update: { weightKg },
    create: { userId: user.id, date, weightKg },
  });
  await prisma.user.update({ where: { id: user.id }, data: { weightFeatures: true } });
  const current = await syncCurrentWeight(user.id);
  const goal = await prisma.nutritionGoal.findUnique({ where: { userId: user.id }, select: { basis: true } });
  const plan = await applyPersonalTargets(user.id, "if-personalised");

  revalidatePath("/", "layout");
  const recalculated = plan?.targets && (!goal || goal.basis === "personalised") && current === weightKg;
  return { ok: `Saved ${weightKg} kg for ${formatDay(date)}${recalculated ? `. Targets recalculated: ${plan!.targets!.energyKcal.toLocaleString("en-IN")} kcal a day` : ""}` };
}

/** Delete one of the user's own weight entries (e.g. a typo). */
export async function deleteWeightEntry(id: string) {
  const user = await requireUser();
  if (!isId(id)) return { ok: false, error: "That entry was not found" };
  const { count } = await prisma.weightEntry.deleteMany({ where: { id, userId: user.id } });
  if (!count) return { ok: false, error: "That entry was not found" };
  await syncCurrentWeight(user.id);
  await applyPersonalTargets(user.id, "if-personalised");
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Use the water goal worked out from the person's weight and activity (other targets are left alone). */
export async function switchToPersonalWater() {
  const user = await requireUser();
  const { plan } = await getBodyState(user.id);
  if (!plan) return { ok: false, error: "Add your body information first" };
  if (plan.status !== "ok") return { ok: false, error: "A personal water goal isn't set for your profile. Please ask a doctor or dietitian" };
  const water = { waterMl: plan.water.ml, waterBasis: "personalised" };
  await prisma.nutritionGoal.upsert({
    where: { userId: user.id },
    update: water,
    create: { ...GENERAL_REFERENCE, basis: "general_reference", ...water, userId: user.id },
  });
  revalidatePath("/", "layout");
  return { ok: true, message: `Water goal set to ${(plan.water.ml / 1000).toLocaleString("en-IN", { maximumFractionDigits: 2 })} L a day` };
}

/** Switch back from hand-set or reference targets to the personalised ones. */
export async function switchToPersonalisedTargets() {
  const user = await requireUser();
  const plan = await applyPersonalTargets(user.id, "apply");
  if (!plan) return { ok: false, error: "Add your body information first" };
  if (!plan.targets) return { ok: false, error: "Personalised targets aren't generated for your profile" };
  revalidatePath("/", "layout");
  return { ok: true, message: "Personalised targets applied" };
}
