import { LogFood, type MealTray } from "@/components/LogFood";
import { PageTitle } from "@/components/ui";
import { isAssistantConfigured } from "@/lib/ai/gemini";
import { requireUser } from "@/lib/auth";
import { getDay } from "@/lib/data";
import { formatDay, hourNow, resolveDate, todayIso } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { nextMealType } from "@/lib/engine/mealType";
import { isPartial } from "@/lib/nutrition/calc";
import { isMealType, MEAL_TYPES, type MealType } from "@/lib/nutrition/types";

export default async function LogPage({ searchParams }: { searchParams: Promise<{ meal?: string; date?: string; food?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const date = resolveDate(sp.date);

  const [day, recentItems] = await Promise.all([
    getDay(user.id, date),
    prisma.mealLogItem.findMany({
      where: { mealLog: { userId: user.id }, foodId: { not: null } },
      orderBy: { createdAt: "desc" },
      select: { foodId: true, foodName: true },
      take: 60,
    }),
  ]);
  const meal: MealType = isMealType(sp.meal) ? sp.meal : nextMealType(day.loggedMealTypes, date === todayIso() ? hourNow() : 12);

  const seen = new Set<string>();
  const recentPicked = recentItems.filter((r) => (seen.has(r.foodId!) ? false : (seen.add(r.foodId!), true))).slice(0, 8);

  // Category + kind for the thumbnails next to recent chips and logged items (one query).
  const thumbIds = [...new Set([...recentPicked.map((r) => r.foodId!), ...day.meals.flatMap((m) => m.items.map((i) => i.foodId).filter((x): x is string => !!x))])];
  const thumbRows = thumbIds.length ? await prisma.food.findMany({ where: { id: { in: thumbIds } }, select: { id: true, category: true, kind: true, nutrients: { select: { referenceUnit: true } } } }) : [];
  const thumb = new Map(thumbRows.map((f) => [f.id, { category: f.category, kind: f.kind, unit: f.nutrients?.referenceUnit }]));

  const recent = recentPicked.map((r) => ({ id: r.foodId!, name: r.foodName, category: thumb.get(r.foodId!)?.category ?? "", kind: thumb.get(r.foodId!)?.kind }));

  // One tray per meal slot: the items already logged plus their combined totals.
  const trays = Object.fromEntries(
    MEAL_TYPES.map((m) => {
      const slot = day.meals.find((x) => x.mealType === m)!;
      const t = slot.agg.totals;
      return [
        m,
        {
          items: slot.items.map((i) => ({
            id: i.id,
            foodId: i.foodId,
            foodName: i.foodName,
            category: (i.foodId && thumb.get(i.foodId)?.category) || "",
            kind: i.foodId ? thumb.get(i.foodId)?.kind : undefined,
            servingLabel: i.servingLabel,
            servingQty: i.servingQty,
            grams: i.grams,
            unit: i.foodId ? thumb.get(i.foodId)?.unit : undefined,
            energyKcal: i.energyKcal,
            proteinG: i.proteinG,
            estimated: i.estimated,
            source: i.source,
          })),
          totals: { energyKcal: t.energyKcal, proteinG: t.proteinG, carbsG: t.carbsG, fatG: t.fatG },
          partial: isPartial(slot.agg.coverage.energyKcal),
        } satisfies MealTray,
      ];
    }),
  ) as Record<MealType, MealTray>;

  const eaten = day.agg.totals.energyKcal;
  const target = day.targets.energyKcal ?? null;

  return (
    <div className="space-y-5">
      <PageTitle title="Log Food" sub={`Logging for ${date === todayIso() ? "today" : formatDay(date)}. Add as many foods as you ate.`} />
      <LogFood
        date={date}
        initialMeal={meal}
        recent={recent}
        trays={trays}
        dayKcal={{ eaten: day.agg.itemCount ? eaten : null, target }}
        initialFoodId={typeof sp.food === "string" && /^[a-z0-9-]{8,40}$/i.test(sp.food) ? sp.food : undefined}
        ai={!isAssistantConfigured() ? "off" : user.aiConsent ? "on" : "needs-consent"}
      />
    </div>
  );
}
