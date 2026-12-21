import type { Prisma, User } from "@prisma/client";
import { prisma } from "./db";
import { addDays, lastNDays } from "./dates";
import { parseList, parseNullableList } from "./json";
import { aggregateNutrients, pickNutrients, round, scaleNutrients } from "./nutrition/calc";
import { GENERAL_REFERENCE } from "./nutrition/reference";
import { type WaterBasis, asWaterBasis } from "./nutrition/waterGoal";
import { type Diet, type MealType, MEAL_TYPES, NUTRIENT_KEYS, type NutrientValues, isDiet, isMealType } from "./nutrition/types";
import { VARIETY_WINDOW_DAYS } from "./engine/config";
import { analyseGaps, assessCompleteness, type Targets } from "./engine/gaps";
import type { Candidate, History, UserPrefs } from "./engine/swap";
import type { DaySummary } from "./engine/weekly";

/** Foods a user may see: the shared catalogue plus their own custom foods/recipes. */
export function visibleFoodsWhere(userId: string): Prisma.FoodWhereInput {
  return { OR: [{ createdById: null }, { createdById: userId }] };
}

export function userPrefs(user: User): UserPrefs {
  return {
    diet: (isDiet(user.dietPattern) ? user.dietPattern : "vegetarian") as Diet,
    dislikes: parseList(user.dislikes),
    allergies: parseList(user.allergies),
    availableIngredients: parseList(user.availableIngredients),
  };
}

export interface TargetInfo {
  targets: Targets;
  waterMl: number;
  basis: TargetBasis;
  /** Where the water goal comes from (it can be personal on its own). */
  waterBasis: WaterBasis;
}

export type TargetBasis = "general_reference" | "user_set" | "personalised";
export const BASIS_LABEL: Record<TargetBasis, string> = {
  personalised: "personalised for you",
  user_set: "set by you",
  general_reference: "general reference values",
};

export async function getTargets(userId: string): Promise<TargetInfo> {
  const g = await prisma.nutritionGoal.findUnique({ where: { userId } });
  if (!g) {
    const { waterMl, ...rest } = GENERAL_REFERENCE;
    return { targets: { ...rest }, waterMl, basis: "general_reference", waterBasis: "general_reference" };
  }
  return {
    targets: {
      energyKcal: g.energyKcal,
      proteinG: g.proteinG,
      carbsG: g.carbsG,
      fatG: g.fatG,
      fibreG: g.fibreG,
      ironMg: g.ironMg,
      calciumMg: g.calciumMg,
    },
    waterMl: g.waterMl,
    basis: g.basis === "user_set" || g.basis === "personalised" ? g.basis : "general_reference",
    waterBasis: asWaterBasis(g.waterBasis),
  };
}

const itemNutrients = (i: Record<string, unknown>): NutrientValues => pickNutrients(i as Partial<NutrientValues>);

export async function getDay(userId: string, date: string) {
  const [logs, water, targetInfo] = await Promise.all([
    prisma.mealLog.findMany({
      where: { userId, date },
      include: { items: { orderBy: { createdAt: "asc" } } },
    }),
    prisma.hydrationLog.findMany({ where: { userId, date }, orderBy: { createdAt: "asc" } }),
    getTargets(userId),
  ]);

  const meals = MEAL_TYPES.map((mealType) => {
    const log = logs.find((l) => l.mealType === mealType);
    const items = log?.items ?? [];
    return { mealType, logId: log?.id ?? null, items, agg: aggregateNutrients(items.map(itemNutrients)) };
  });
  const allItems = meals.flatMap((m) => m.items);
  const agg = aggregateNutrients(allItems.map(itemNutrients));
  const loggedMealTypes = meals.filter((m) => m.items.length > 0).map((m) => m.mealType);
  const completeness = assessCompleteness(loggedMealTypes, agg);
  const gaps = analyseGaps(agg, targetInfo.targets, completeness);
  const waterTotal = water.reduce((s, w) => s + w.ml, 0);

  return { date, meals, agg, loggedMealTypes, completeness, gaps, water, waterTotal, ...targetInfo };
}

export type DayData = Awaited<ReturnType<typeof getDay>>;

const foodInclude = {
  nutrients: true,
  servings: { orderBy: [{ isDefault: "desc" as const }, { grams: "asc" as const }] },
} satisfies Prisma.FoodInclude;

type FoodWithNutrients = Prisma.FoodGetPayload<{ include: typeof foodInclude }>;

export function toCandidate(f: FoodWithNutrients): Candidate | null {
  const serving = f.servings[0];
  if (!serving || !f.nutrients) return null;
  const per = pickNutrients(f.nutrients);
  return {
    id: f.id,
    name: f.name,
    localNames: parseList(f.localNames),
    category: f.category,
    diet: (isDiet(f.diet) ? f.diet : "non_vegetarian") as Diet,
    allergens: parseNullableList(f.allergens),
    ingredients: parseList(f.ingredients),
    ingredientsComplete: f.ingredientsComplete,
    mealTypes: parseList(f.mealTypes).filter(isMealType) as MealType[],
    prepMinutes: f.prepMinutes,
    servingLabel: serving.label,
    servingGrams: serving.grams,
    nutrients: scaleNutrients(per, f.nutrients.referenceQty, serving.grams),
    source: f.source,
  };
}

export async function getCandidates(userId: string): Promise<Candidate[]> {
  const foods = await prisma.food.findMany({
    // Only foods tagged with meal slots are meal candidates; raw imported reference foods have none.
    where: { AND: [visibleFoodsWhere(userId), { kind: { in: ["food", "recipe", "product"] } }, { NOT: { mealTypes: "[]" } }] },
    include: foodInclude,
  });
  return foods.map(toCandidate).filter((c): c is Candidate => c !== null);
}

export async function getHistory(userId: string, date: string): Promise<History> {
  const from = addDays(date, -VARIETY_WINDOW_DAYS);
  const [recent, feedback] = await Promise.all([
    prisma.mealLogItem.findMany({
      where: { mealLog: { userId, date: { gte: from, lte: date } }, foodId: { not: null } },
      select: { foodId: true },
    }),
    prisma.userFeedback.findMany({
      where: { userId },
      include: { suggestion: { include: { food: { select: { category: true } } } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);
  return {
    recentFoodIds: recent.map((r) => r.foodId as string),
    acceptedCategories: feedback.filter((f) => f.action === "accepted").map((f) => f.suggestion.food.category),
    rejectedFoodIds: feedback.filter((f) => f.action === "rejected").map((f) => f.suggestion.foodId),
  };
}

export async function getWeek(userId: string, endDate: string): Promise<DaySummary[]> {
  const dates = lastNDays(endDate, 7);
  const [logs, water] = await Promise.all([
    prisma.mealLog.findMany({ where: { userId, date: { in: dates } }, include: { items: true } }),
    prisma.hydrationLog.groupBy({ by: ["date"], where: { userId, date: { in: dates } }, _sum: { ml: true } }),
  ]);
  return dates.map((date) => {
    const dayLogs = logs.filter((l) => l.date === date);
    const items = dayLogs.flatMap((l) => l.items);
    const agg = aggregateNutrients(items.map(itemNutrients));
    return {
      date,
      mealTypes: dayLogs.filter((l) => l.items.length > 0).map((l) => l.mealType).filter(isMealType) as MealType[],
      itemCount: items.length,
      totals: agg.totals,
      waterMl: water.find((w) => w.date === date)?._sum.ml ?? 0,
    };
  });
}

export function fmtNutrient(v: number | null, unitKey: (typeof NUTRIENT_KEYS)[number]): string {
  if (v === null) return "unknown";
  if (unitKey === "energyKcal" || v >= 100) return String(Math.round(v));
  return String(round(v, 1));
}
