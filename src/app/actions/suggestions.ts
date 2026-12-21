"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { getCandidates, getDay, getHistory, userPrefs } from "@/lib/data";
import { isIsoDate, isLoggableDate } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { recommendSwaps } from "@/lib/engine/swap";
import { pickNutrients, scaleNutrients } from "@/lib/nutrition/calc";
import { MEAL_TYPES } from "@/lib/nutrition/types";
import type { ActionResult } from "./meals";

const genSchema = z.object({ date: z.string().refine(isIsoDate), mealType: z.enum(MEAL_TYPES) });

/** Run the Nutrition Gap → Smart Swap pipeline and store the ranked, explained results. */
export async function generateSuggestions(input: z.input<typeof genSchema>): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = genSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request" };
  const { date, mealType } = parsed.data;

  const [day, candidates, history] = await Promise.all([getDay(user.id, date), getCandidates(user.id), getHistory(user.id, date)]);
  const eaten = day.agg.itemCount > 0 ? day.agg.totals.energyKcal : 0;
  const remainingEnergyKcal = day.targets.energyKcal && eaten !== null ? day.targets.energyKcal - eaten : null;

  // The engine reads the actual day: energy eaten and left, open meal slots, foods already eaten today.
  const result = recommendSwaps({
    gaps: day.gaps,
    targets: day.targets,
    mealType,
    prefs: userPrefs(user),
    candidates,
    history,
    remainingEnergyKcal,
    day: {
      eatenKcal: eaten,
      openSlots: MEAL_TYPES.filter((m) => !day.loggedMealTypes.includes(m)),
      eatenTodayIds: day.meals.flatMap((m) => m.items.map((i) => i.foodId)).filter((id): id is string => id !== null),
    },
    limit: 6,
  });

  await prisma.mealSuggestion.deleteMany({ where: { userId: user.id, date, mealType, status: "pending" } });
  await prisma.mealSuggestion.createMany({
    data: result.suggestions.map((s, i) => ({
      userId: user.id,
      date,
      mealType,
      foodId: s.candidate.id,
      servingLabel: s.candidate.servingLabel,
      grams: s.candidate.servingGrams,
      score: s.score,
      factors: JSON.stringify(s.factors),
      explanation: JSON.stringify(s.explanation),
      missingData: JSON.stringify(s.missingData),
      gapNutrients: JSON.stringify({
        mode: result.mode,
        targets: result.targetNutrients,
        mealEnergyKcal: result.mealEnergyKcal,
        why: s.why,
        notes: result.notes,
        excluded: result.excluded.slice(0, 20),
        considered: result.consideredCount,
      }),
      mode: result.mode,
      rank: i + 1,
    })),
  });
  revalidatePath("/radar");
  if (result.suggestions.length === 0) {
    return { ok: false, error: "No options passed your filters for this meal. Review your dislikes or allergy list in Profile." };
  }
  return { ok: true };
}

export async function acceptSuggestion(id: string): Promise<ActionResult> {
  const user = await requireUser();
  // Only a pending option can be accepted; re-accepting a logged one would let it be logged twice.
  const s = await prisma.mealSuggestion.findFirst({ where: { id, userId: user.id, status: "pending" } });
  if (!s) return { ok: false, error: "This option is no longer available. Refresh the suggestions." };
  await prisma.$transaction([
    prisma.mealSuggestion.update({ where: { id }, data: { status: "accepted" } }),
    prisma.userFeedback.create({ data: { userId: user.id, suggestionId: id, action: "accepted" } }),
    // Other pending options for the same slot are dismissed without being counted as rejections.
    prisma.mealSuggestion.deleteMany({ where: { userId: user.id, date: s.date, mealType: s.mealType, status: "pending" } }),
  ]);
  revalidatePath("/", "layout");
  return { ok: true, message: "Added to today's plan" };
}

const rejectSchema = z.object({ id: z.string().min(1), reason: z.string().max(200).optional() });

/** Reject → record feedback → regenerate so the user sees an alternative. */
export async function rejectSuggestion(input: z.input<typeof rejectSchema>): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = rejectSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request" };
  const s = await prisma.mealSuggestion.findFirst({ where: { id: parsed.data.id, userId: user.id, status: "pending" } });
  if (!s) return { ok: false, error: "This option is no longer available. Refresh the suggestions." };
  await prisma.$transaction([
    prisma.mealSuggestion.update({ where: { id: s.id }, data: { status: "rejected" } }),
    prisma.userFeedback.create({ data: { userId: user.id, suggestionId: s.id, action: "rejected", reason: parsed.data.reason || null } }),
  ]);
  return generateSuggestions({ date: s.date, mealType: s.mealType as (typeof MEAL_TYPES)[number] });
}

/** Turn an accepted (planned) suggestion into an actual log entry once eaten. */
export async function logPlannedSuggestion(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const s = await prisma.mealSuggestion.findFirst({
    where: { id, userId: user.id, status: "accepted" },
    include: { food: { include: { nutrients: true } } },
  });
  if (!s) return { ok: false, error: "Planned item not found" };
  if (!isLoggableDate(s.date)) return { ok: false, error: "You can only log food for today or earlier" };
  // Claim the row first so a double tap can't log the planned item twice.
  const { count } = await prisma.mealSuggestion.updateMany({ where: { id: s.id, status: "accepted" }, data: { status: "logged" } });
  if (!count) return { ok: true, message: "Already logged" };
  const n = s.food.nutrients;
  const nutrients = n ? scaleNutrients(pickNutrients(n), n.referenceQty, s.grams) : pickNutrients(null);
  const log = await prisma.mealLog.upsert({
    where: { userId_date_mealType: { userId: user.id, date: s.date, mealType: s.mealType } },
    update: {},
    create: { userId: user.id, date: s.date, mealType: s.mealType },
  });
  await prisma.$transaction([
    prisma.mealLogItem.create({
      data: {
        mealLogId: log.id,
        foodId: s.foodId,
        foodName: s.food.name,
        servingLabel: s.servingLabel,
        servingQty: 1,
        grams: s.grams,
        ...nutrients,
        estimated: !s.food.verified,
        source: n?.source ?? s.food.source,
      },
    }),
  ]);
  revalidatePath("/", "layout");
  return { ok: true, message: "Logged" };
}

/**
 * "Log This Meal": log a suggested option straight into its meal slot (counts as accepted feedback).
 * Only pending options can be logged here; the status guard stops a double tap logging it twice.
 */
export async function logSuggestionNow(id: string): Promise<ActionResult> {
  const user = await requireUser();
  const s = await prisma.mealSuggestion.findFirst({
    where: { id, userId: user.id, status: "pending" },
    include: { food: { include: { nutrients: true } } },
  });
  if (!s) return { ok: false, error: "This option is no longer available. Refresh the suggestions." };
  if (!isLoggableDate(s.date)) return { ok: false, error: "You can only log food for today or earlier" };
  // Claim the row first: of two concurrent taps, only one changes pending → logged.
  const { count } = await prisma.mealSuggestion.updateMany({ where: { id: s.id, status: "pending" }, data: { status: "logged" } });
  if (!count) return { ok: true, message: "Already logged" };
  const n = s.food.nutrients;
  const nutrients = n ? scaleNutrients(pickNutrients(n), n.referenceQty, s.grams) : pickNutrients(null);
  const log = await prisma.mealLog.upsert({
    where: { userId_date_mealType: { userId: user.id, date: s.date, mealType: s.mealType } },
    update: {},
    create: { userId: user.id, date: s.date, mealType: s.mealType },
  });
  await prisma.$transaction([
    prisma.mealLogItem.create({
      data: {
        mealLogId: log.id,
        foodId: s.foodId,
        foodName: s.food.name,
        servingLabel: s.servingLabel,
        servingQty: 1,
        grams: s.grams,
        ...nutrients,
        estimated: !s.food.verified,
        source: n?.source ?? s.food.source,
      },
    }),
    prisma.userFeedback.create({ data: { userId: user.id, suggestionId: s.id, action: "accepted" } }),
    // The slot is now eaten: the remaining options for it are dismissed (not counted as rejections).
    prisma.mealSuggestion.deleteMany({ where: { userId: user.id, date: s.date, mealType: s.mealType, status: "pending" } }),
  ]);
  revalidatePath("/", "layout");
  return { ok: true, message: `${s.food.name} logged` };
}

export async function removePlanned(id: string): Promise<ActionResult> {
  const user = await requireUser();
  await prisma.mealSuggestion.deleteMany({ where: { id, userId: user.id, status: "accepted" } });
  revalidatePath("/", "layout");
  return { ok: true };
}
