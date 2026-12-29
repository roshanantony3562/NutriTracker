"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { forgetSearchIndex } from "@/lib/catalogue/query";
import { prisma } from "@/lib/db";
import { isId } from "@/lib/ids";
import type { FormState } from "./auth";

const optN = z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().min(0).max(5000).nullable());

const foodSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2).max(100),
  source: z.string().trim().min(3).max(200),
  verified: z.string().optional(),
  costInr: optN,
  energyKcal: optN,
  proteinG: optN,
  carbsG: optN,
  fatG: optN,
  fibreG: optN,
  ironMg: optN,
  calciumMg: optN,
});

export async function adminUpdateFood(_: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = foodSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, name, source, verified, costInr, ...nutrients } = parsed.data;
  const food = await prisma.food.findFirst({ where: { id, createdById: null } });
  if (!food) return { error: "Only shared catalogue foods can be edited here" };
  await prisma.food.update({
    where: { id },
    data: {
      name,
      source,
      costInr,
      verified: verified === "on",
      nutrients: { upsert: { create: { ...nutrients, source }, update: { ...nutrients, source } } },
    },
  });
  forgetSearchIndex();
  revalidatePath("/admin");
  return { ok: "Saved. Existing user logs keep their original snapshot values." };
}

export async function adminResolveReport(id: string) {
  await requireAdmin();
  if (!isId(id)) return;
  await prisma.foodReport.updateMany({ where: { id }, data: { status: "resolved", resolvedAt: new Date() } });
  revalidatePath("/admin");
}
