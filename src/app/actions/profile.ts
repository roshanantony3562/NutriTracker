"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { destroySession, requireUser, signIn } from "@/lib/auth";
import { clearBodyData } from "@/lib/body";
import { prisma } from "@/lib/db";
import { isId } from "@/lib/ids";
import { csvToList } from "@/lib/json";
import { GENERAL_REFERENCE } from "@/lib/nutrition/reference";
import { DIETS } from "@/lib/nutrition/types";
import { hashPassword, newPasswordSchema, verifyPassword } from "@/lib/password";
import { loginLimiters } from "@/lib/sharedLimiter";
import type { FormState } from "./auth";

const prefsSchema = z.object({
  name: z.string().trim().max(60).optional(),
  dietPattern: z.enum(DIETS),
  dislikes: z.string().max(500).optional(),
  allergies: z.string().max(500).optional(),
  availableIngredients: z.string().max(1000).optional(),
  wellnessGoal: z.enum(["balanced", "more_protein", "more_fibre", "energy_awareness"]),
  aiConsent: z.string().optional(),
  onboarding: z.string().optional(),
});

export async function savePreferences(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = prefsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  // Weight and body information are collected on the next step (/body), not here.
  await prisma.user.update({
    where: { id: user.id },
    data: {
      name: d.name || null,
      dietPattern: d.dietPattern,
      dislikes: JSON.stringify(csvToList(d.dislikes)),
      allergies: JSON.stringify(csvToList(d.allergies)),
      availableIngredients: JSON.stringify(csvToList(d.availableIngredients)),
      wellnessGoal: d.wellnessGoal,
      aiConsent: d.aiConsent === "on",
      onboarded: true,
    },
  });
  revalidatePath("/", "layout");
  if (d.onboarding) redirect("/body?setup=1");
  return { ok: "Preferences saved" };
}

/* ------------------------------------------------------------------ */
/* Per-section editors (Profile & Settings). Each validates and writes  */
/* only its own fields, and only for the signed-in user.                */
/* ------------------------------------------------------------------ */

const sectionSchemas = {
  personal: z.object({
    name: z.string().trim().max(60).optional(),
    weightFeatures: z.string().optional(),
  }),
  food: z.object({
    dietPattern: z.enum(DIETS),
    wellnessGoal: z.enum(["balanced", "more_protein", "more_fibre", "energy_awareness"]),
    availableIngredients: z.string().max(1000).optional(),
  }),
  restrictions: z.object({
    dislikes: z.string().max(500).optional(),
    allergies: z.string().max(500).optional(),
  }),
  privacy: z.object({ aiConsent: z.string().optional() }),
  water: z.object({ waterMl: z.coerce.number().int("Use whole millilitres").min(500, "Choose at least 500 ml").max(6000, "Choose at most 6000 ml") }),
} as const;

export type ProfileSection = keyof typeof sectionSchemas;

export async function saveProfileSection(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const section = formData.get("section");
  if (typeof section !== "string" || !Object.hasOwn(sectionSchemas, section)) return { error: "Unknown settings section" };
  const raw = Object.fromEntries(formData);

  switch (section as ProfileSection) {
    case "personal": {
      const p = sectionSchemas.personal.safeParse(raw);
      if (!p.success) return { error: p.error.issues[0].message };
      const weightFeatures = p.data.weightFeatures === "on";
      await prisma.user.update({
        where: { id: user.id },
        // Data minimisation: weight is deleted when weight features are off.
        // Weight itself is edited on /body and /weight so it always lands in the weight history.
        data: { name: p.data.name || null, weightFeatures, ...(weightFeatures ? {} : { weightKg: null }) },
      });
      // Turning weight features off also deletes weight history and body information.
      if (!weightFeatures) await clearBodyData(user.id);
      break;
    }
    case "food": {
      const p = sectionSchemas.food.safeParse(raw);
      if (!p.success) return { error: p.error.issues[0].message };
      await prisma.user.update({
        where: { id: user.id },
        data: { dietPattern: p.data.dietPattern, wellnessGoal: p.data.wellnessGoal, availableIngredients: JSON.stringify(csvToList(p.data.availableIngredients)) },
      });
      break;
    }
    case "restrictions": {
      const p = sectionSchemas.restrictions.safeParse(raw);
      if (!p.success) return { error: p.error.issues[0].message };
      await prisma.user.update({
        where: { id: user.id },
        data: { dislikes: JSON.stringify(csvToList(p.data.dislikes)), allergies: JSON.stringify(csvToList(p.data.allergies)) },
      });
      break;
    }
    case "privacy": {
      const p = sectionSchemas.privacy.safeParse(raw);
      if (!p.success) return { error: p.error.issues[0].message };
      await prisma.user.update({ where: { id: user.id }, data: { aiConsent: p.data.aiConsent === "on" } });
      break;
    }
    case "water": {
      const p = sectionSchemas.water.safeParse(raw);
      if (!p.success) return { error: p.error.issues[0].message };
      // Only the water target changes; other targets and their basis stay as they are.
      await prisma.nutritionGoal.upsert({
        where: { userId: user.id },
        update: { waterMl: p.data.waterMl, waterBasis: "user_set" },
        create: { ...GENERAL_REFERENCE, waterMl: p.data.waterMl, basis: "general_reference", waterBasis: "user_set", userId: user.id },
      });
      break;
    }
  }
  revalidatePath("/", "layout");
  return { ok: "Saved" };
}

const passwordSchema = z
  .object({
    current: z.string().min(1, "Enter your current password").max(1024, "Current password is incorrect"),
    next: newPasswordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, { message: "The new passwords don't match", path: ["confirm"] })
  .refine((v) => v.next !== v.current, { message: "Choose a password different from the current one", path: ["next"] });

/** Change password: re-checks the current password (rate-limited like sign-in). Other devices are
 *  signed out; this one gets a fresh session. */
export async function changePassword(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = passwordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const wait = await loginLimiters.byEmail.take(user.email); // counted first, like sign-in
  if (wait > 0) return { error: `Too many failed attempts. Try again in ${Math.ceil(wait / 60_000)} minute(s).` };
  if (!(await verifyPassword(parsed.data.current, user.passwordHash))) return { error: "Current password is incorrect" };
  await loginLimiters.byEmail.reset(user.email);
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(parsed.data.next), sessionVersion: { increment: 1 } },
  });
  await signIn(updated);
  return { ok: "Password changed. Other devices have been signed out" };
}

const MAX_REMINDERS = 50;
const reminderSchema = z.object({
  id: z.string().optional(),
  type: z.enum(["meal", "water"]),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM"),
  label: z.string().max(60).optional(),
  enabled: z.string().optional(),
  paused: z.string().optional(),
  quietStart: z.string().regex(/^(\d{2}:\d{2})?$/).optional(),
  quietEnd: z.string().regex(/^(\d{2}:\d{2})?$/).optional(),
});

export async function saveReminder(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = reminderSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, ...d } = parsed.data;
  const data = {
    type: d.type,
    time: d.time,
    label: d.label || null,
    enabled: d.enabled === "on",
    paused: d.paused === "on",
    quietStart: d.quietStart || null,
    quietEnd: d.quietEnd || null,
  };
  if (id) {
    const { count } = await prisma.reminder.updateMany({ where: { id, userId: user.id }, data });
    if (!count) return { error: "Reminder not found" };
  } else {
    // Every page loads the reminders, so their number is bounded.
    if ((await prisma.reminder.count({ where: { userId: user.id } })) >= MAX_REMINDERS) return { error: `You can have up to ${MAX_REMINDERS} reminders` };
    await prisma.reminder.create({ data: { ...data, userId: user.id } });
  }
  revalidatePath("/settings", "layout");
  return { ok: "Reminder saved" };
}

export async function deleteReminder(id: string) {
  const user = await requireUser();
  if (!isId(id)) return;
  await prisma.reminder.deleteMany({ where: { id, userId: user.id } });
  revalidatePath("/settings", "layout");
}

/** Delete all food, water, workout and suggestion logs but keep the account (and the fitness profile). */
export async function deleteMyLogs(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  if (formData.get("confirm") !== "DELETE") return { error: 'Type DELETE to confirm' };
  await prisma.$transaction([
    prisma.mealLog.deleteMany({ where: { userId: user.id } }),
    prisma.hydrationLog.deleteMany({ where: { userId: user.id } }),
    prisma.mealSuggestion.deleteMany({ where: { userId: user.id } }),
    // Sessions cascade from their plans; this week's plan is rebuilt on the next visit to /workout.
    prisma.workoutPlan.deleteMany({ where: { userId: user.id } }),
  ]);
  revalidatePath("/", "layout");
  return { ok: "All your logs were deleted" };
}

export async function deleteMyAccount(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  if (formData.get("confirm") !== "DELETE") return { error: "Press and hold the button to delete your account" };
  if (user.role === "admin") return { error: "Admin accounts can't be deleted from here" };
  await prisma.user.delete({ where: { id: user.id } }); // cascades to all personal data
  await destroySession();
  redirect("/signup");
}
