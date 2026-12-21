"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { GENERAL_REFERENCE } from "@/lib/nutrition/reference";
import type { FormState } from "./auth";

const opt = (max: number) =>
  z.preprocess((v) => (v === "" || v === null || v === undefined ? null : v), z.coerce.number().min(0).max(max).nullable());

const goalSchema = z.object({
  energyKcal: z.coerce.number().min(1000, "Energy targets below 1000 kcal aren't supported here — please seek professional guidance").max(5000),
  proteinG: z.coerce.number().min(10).max(300),
  carbsG: z.coerce.number().min(20).max(800),
  fatG: z.coerce.number().min(10).max(250),
  fibreG: z.coerce.number().min(5).max(100),
  ironMg: opt(100),
  calciumMg: opt(3000),
  waterMl: z.coerce.number().int().min(500).max(6000),
});

/** Goals change ONLY through this explicit user action — never automatically. */
export async function saveGoals(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = goalSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  // An unchanged water goal keeps its own basis (e.g. stays personalised); a new number is the person's own.
  const current = await prisma.nutritionGoal.findUnique({ where: { userId: user.id }, select: { waterMl: true, waterBasis: true } });
  const waterBasis = current && current.waterMl === parsed.data.waterMl ? current.waterBasis : "user_set";
  await prisma.nutritionGoal.upsert({
    where: { userId: user.id },
    update: { ...parsed.data, basis: "user_set", waterBasis },
    create: { ...parsed.data, basis: "user_set", waterBasis, userId: user.id },
  });
  revalidatePath("/", "layout");
  return { ok: "Targets saved" };
}

export async function resetGoals(): Promise<void> {
  const user = await requireUser();
  const data = { ...GENERAL_REFERENCE, basis: "general_reference", waterBasis: "general_reference" };
  await prisma.nutritionGoal.upsert({ where: { userId: user.id }, update: data, create: { ...data, userId: user.id } });
  revalidatePath("/", "layout");
}
