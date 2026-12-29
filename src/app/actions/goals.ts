"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { GENERAL_REFERENCE } from "@/lib/nutrition/reference";
import type { FormState } from "./auth";

/** A number within a range, with an error a person can act on. */
const between = (label: string, min: number, max: number, unit: string) => {
  const message = `${label} must be between ${min.toLocaleString("en-IN")} and ${max.toLocaleString("en-IN")} ${unit}`;
  return z.coerce.number({ message }).min(min, message).max(max, message);
};
const optional = (label: string, max: number) => z.preprocess((v) => (v === "" || v === null || v === undefined ? null : v), between(label, 0, max, "mg").nullable());

const goalSchema = z.object({
  energyKcal: z.coerce
    .number({ message: "Enter your energy target in kcal" })
    .min(1000, "Energy targets below 1000 kcal aren't supported here — please seek professional guidance")
    .max(5000, "Energy must be at most 5,000 kcal"),
  proteinG: between("Protein", 10, 300, "g"),
  carbsG: between("Carbohydrates", 20, 800, "g"),
  fatG: between("Fat", 10, 250, "g"),
  fibreG: between("Fibre", 5, 100, "g"),
  ironMg: optional("Iron", 100),
  calciumMg: optional("Calcium", 3000),
  waterMl: between("Water", 500, 6000, "ml").int("Enter water in whole millilitres"),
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
