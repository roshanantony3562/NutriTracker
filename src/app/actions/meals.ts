"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { visibleFoodsWhere } from "@/lib/data";
import { isIsoDate, isLoggableDate } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { isId } from "@/lib/ids";
import { pickNutrients, scaleNutrients, servingToGrams } from "@/lib/nutrition/calc";
import { MEAL_TYPES } from "@/lib/nutrition/types";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

const addSchema = z.object({
  date: z.string().refine(isLoggableDate, "You can only log food for today or earlier"),
  mealType: z.enum(MEAL_TYPES),
  foodId: z.string().min(1),
  servingId: z.string().min(1),
  quantity: z.coerce.number().positive("Quantity must be more than 0").max(50, "Quantity looks too large"),
  /** Idempotency key from the client (one per tap). Optional for older callers. */
  clientKey: z.string().regex(/^[A-Za-z0-9-]{8,64}$/, "Invalid request key").optional(),
});

/** An error whose text is written for the user. Anything else may hold file paths or SQL and is never shown. */
class UserError extends Error {}

const MAX_ITEMS_PER_MEAL = 100;
const MEAL_FULL = `A meal can hold up to ${MAX_ITEMS_PER_MEAL} items`;

/** Resolve food + serving (visible to the user) and compute a nutrient snapshot. */
async function buildItem(userId: string, foodId: string, servingId: string, quantity: number) {
  const food = await prisma.food.findFirst({
    where: { AND: [{ id: foodId }, visibleFoodsWhere(userId)] },
    include: { nutrients: true, servings: true },
  });
  if (!food) throw new UserError("Food not found");
  const serving = food.servings.find((s) => s.id === servingId);
  if (!serving) throw new UserError("Serving not found for this food");
  const grams = servingToGrams(quantity, serving.grams);
  const nutrients = food.nutrients
    ? scaleNutrients(pickNutrients(food.nutrients), food.nutrients.referenceQty, grams)
    : pickNutrients(null);
  return {
    foodId: food.id,
    foodName: food.name,
    servingLabel: serving.label,
    servingQty: quantity,
    grams,
    ...nutrients,
    estimated: !food.verified,
    source: food.nutrients?.source ?? food.source,
  };
}

function isUniqueViolation(e: unknown, field: string): boolean {
  const err = e as { code?: string; meta?: { target?: unknown } };
  if (err?.code !== "P2002") return false;
  const t = err.meta?.target;
  return Array.isArray(t) ? t.includes(field) : typeof t === "string" ? t.includes(field) : false;
}

/** Find-or-create the user's meal log for a slot. Retries once if a parallel request created it first. */
async function upsertMealLog(userId: string, date: string, mealType: string) {
  const args = {
    where: { userId_date_mealType: { userId, date, mealType } },
    update: {},
    create: { userId, date, mealType },
  };
  try {
    return await prisma.mealLog.upsert(args);
  } catch (e) {
    if ((e as { code?: string }).code !== "P2002") throw e;
    return prisma.mealLog.upsert(args);
  }
}

export async function addLogItem(input: z.input<typeof addSchema>): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { date, mealType, foodId, servingId, quantity, clientKey } = parsed.data;
  if (clientKey) {
    // Same key seen before → the first request already saved this item (double tap or retry).
    const dup = await prisma.mealLogItem.findUnique({ where: { clientKey }, select: { mealLog: { select: { userId: true } } } });
    if (dup) return dup.mealLog.userId === user.id ? { ok: true, message: "Already added" } : { ok: false, error: "Invalid request key" };
  }
  try {
    const item = await buildItem(user.id, foodId, servingId, quantity);
    const log = await upsertMealLog(user.id, date, mealType);
    if ((await prisma.mealLogItem.count({ where: { mealLogId: log.id } })) >= MAX_ITEMS_PER_MEAL) throw new UserError(MEAL_FULL);
    await prisma.mealLogItem.create({ data: { ...item, mealLogId: log.id, clientKey: clientKey ?? null } });
  } catch (e) {
    // Two concurrent requests with one key: the unique index lets only the first insert win.
    if (isUniqueViolation(e, "clientKey")) return { ok: true, message: "Already added" };
    return { ok: false, error: e instanceof UserError ? e.message : "Could not save" };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Added to your log" };
}

const updateSchema = z.object({
  itemId: z.string().min(1),
  servingId: z.string().min(1),
  quantity: z.coerce.number().positive("Quantity must be more than 0").max(50, "Quantity looks too large"),
});

export async function updateLogItem(input: z.input<typeof updateSchema>): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const existing = await prisma.mealLogItem.findFirst({
    where: { id: parsed.data.itemId, mealLog: { userId: user.id } },
  });
  if (!existing || !existing.foodId) return { ok: false, error: "Item not found or its food was removed" };
  try {
    const item = await buildItem(user.id, existing.foodId, parsed.data.servingId, parsed.data.quantity);
    await prisma.mealLogItem.update({ where: { id: existing.id }, data: item });
  } catch (e) {
    return { ok: false, error: e instanceof UserError ? e.message : "Could not update" };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteLogItem(itemId: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!isId(itemId)) return { ok: false, error: "Item not found" };
  const { count } = await prisma.mealLogItem.deleteMany({ where: { id: itemId, mealLog: { userId: user.id } } });
  if (!count) return { ok: false, error: "Item not found" };
  // Remove now-empty meal logs so "logged meals" stays accurate.
  await prisma.mealLog.deleteMany({ where: { userId: user.id, items: { none: {} } } });
  revalidatePath("/", "layout");
  return { ok: true };
}

const repeatSchema = z
  .object({
    fromDate: z.string().refine(isIsoDate),
    toDate: z.string().refine(isLoggableDate),
    mealType: z.enum(MEAL_TYPES),
  })
  .refine((v) => v.fromDate < v.toDate, "Can only repeat an earlier day's meal");

/** Copy a previous meal (same slot) into the target day. */
export async function repeatMeal(input: z.input<typeof repeatSchema>): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = repeatSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request" };
  const { fromDate, toDate, mealType } = parsed.data;
  const source = await prisma.mealLog.findUnique({
    where: { userId_date_mealType: { userId: user.id, date: fromDate, mealType } },
    include: { items: true },
  });
  if (!source || source.items.length === 0) return { ok: false, error: "Nothing to repeat" };
  const target = await prisma.mealLog.upsert({
    where: { userId_date_mealType: { userId: user.id, date: toDate, mealType } },
    update: {},
    create: { userId: user.id, date: toDate, mealType },
  });
  // Without this, repeating a meal from day to day could multiply rows without end.
  if ((await prisma.mealLogItem.count({ where: { mealLogId: target.id } })) + source.items.length > MAX_ITEMS_PER_MEAL) return { ok: false, error: MEAL_FULL };
  await prisma.mealLogItem.createMany({
    data: source.items.map((i) => ({
      mealLogId: target.id,
      foodId: i.foodId,
      foodName: i.foodName,
      servingLabel: i.servingLabel,
      servingQty: i.servingQty,
      grams: i.grams,
      energyKcal: i.energyKcal,
      proteinG: i.proteinG,
      carbsG: i.carbsG,
      fatG: i.fatG,
      fibreG: i.fibreG,
      ironMg: i.ironMg,
      calciumMg: i.calciumMg,
      estimated: i.estimated,
      source: i.source,
    })),
  });
  revalidatePath("/", "layout");
  return { ok: true, message: `Repeated ${source.items.length} item(s)` };
}
