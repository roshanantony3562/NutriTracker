import { CircleAlert, CircleCheck, Plus } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OwnFoodActions } from "@/components/OwnFoodActions";
import { ReportFood } from "@/components/ReportFood";
import { FoodThumb, NUTRIENT_STYLE, PageHeader, SectionHead, SourceBadge, fmt } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { visibleFoodsWhere } from "@/lib/data";
import { prisma } from "@/lib/db";
import { diaryQuery } from "@/lib/diary";
import { parseList, parseNullableList } from "@/lib/json";
import { pickNutrients, scaleNutrients } from "@/lib/nutrition/calc";
import { DIET_LABEL, MEAL_LABEL, NUTRIENT_KEYS, NUTRIENT_META, type NutrientKey, isDiet, isMealType } from "@/lib/nutrition/types";

export default async function FoodPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ date?: string; meal?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const diary = diaryQuery(await searchParams);
  const food = await prisma.food.findFirst({
    where: { AND: [{ id }, visibleFoodsWhere(user.id)] },
    include: {
      nutrients: true,
      servings: { orderBy: [{ isDefault: "desc" }, { grams: "asc" }] },
      recipe: { include: { ingredients: { orderBy: { id: "asc" }, include: { food: { include: { nutrients: true } } } } } },
      product: true,
    },
  });
  if (!food) notFound();

  const per = pickNutrients(food.nutrients);
  const refQty = food.nutrients?.referenceQty ?? 100;
  const unit = food.nutrients?.referenceUnit ?? "g";
  const def = food.servings[0];
  const perServing = def ? scaleNutrients(per, refQty, def.grams) : null;
  const per100 = scaleNutrients(per, refQty, 100);
  const allergens = parseNullableList(food.allergens);
  const local = parseList(food.localNames);
  const meals = parseList(food.mealTypes).filter(isMealType);
  const ingredients = parseList(food.ingredients);
  const diet = food.kind === "product" && !food.createdById && food.diet === "non_vegetarian" ? "Diet: unknown" : isDiet(food.diet) ? DIET_LABEL[food.diet] : food.diet;

  const facts: { ok: boolean; text: React.ReactNode }[] = [
    { ok: true, text: <>Household measures: {food.servings.map((s) => `${s.label} = ${s.grams} ${unit}`).join(" · ")}</> },
    ...(meals.length ? [{ ok: true, text: <>Typically eaten at {meals.map((m) => MEAL_LABEL[m].toLowerCase()).join(", ")}</> }] : []),
    ...(food.prepMinutes !== null ? [{ ok: true, text: <>Preparation: about {food.prepMinutes} min</> }] : []),
    {
      ok: allergens !== null,
      text:
        allergens === null ? (
          <>Allergens unknown, not verified as allergy-safe</>
        ) : allergens.length ? (
          <>Allergens: {allergens.join(", ")}</>
        ) : (
          <>No allergens listed in catalogue data (not a guarantee)</>
        ),
    },
    ...(ingredients.length
      ? [{ ok: food.ingredientsComplete, text: <>Main ingredients: {ingredients.join(", ")}{!food.ingredientsComplete && " (list may be incomplete)"}</> }]
      : []),
    ...(food.product ? [{ ok: true, text: <>Barcode {food.product.barcode}{food.product.brand ? ` · ${food.product.brand}` : ""}</> }] : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Food Details" back={`/log${diary}`} />

      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <section className="card overflow-hidden lg:self-start">
          <div className="relative">
            <FoodThumb category={food.category} kind={food.kind} name={food.name} banner priority />
            <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#121214]/85 via-[#121214]/25 to-transparent" aria-hidden />
            <div className="absolute inset-x-0 bottom-0 px-5 pb-8 text-left text-white">
              <h2 className="text-heading font-bold leading-tight [text-shadow:0_1px_8px_rgb(0_0_0/0.35)]">{food.name}</h2>
              {local.length > 0 && <p className="mt-0.5 line-clamp-2 text-small text-white/85">Also called {local.join(", ")}</p>}
            </div>
          </div>
          <div className="px-5 pb-5 text-center">
            <p className="relative z-10 mx-auto -mt-5 inline-flex items-baseline gap-1 rounded-full bg-white px-5 py-2 shadow-[0_10px_22px_-12px_rgb(28_28_31/0.55)] ring-1 ring-line">
              {per100.energyKcal === null ? (
                <span className="text-ui font-semibold text-muted">Calories unknown</span>
              ) : (
                <>
                  <b className="text-heading font-extrabold leading-none tracking-[-0.03em] text-kcal">{Math.round(per100.energyKcal)}</b>
                  <span className="text-small font-medium text-muted">kcal per 100 {unit}</span>
                </>
              )}
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              <SourceBadge verified={food.verified} source={food.source} />
              <span className="tag tag-muted">{diet}</span>
              <span className="tag tag-muted">{food.category.replace(/_/g, " ")}</span>
              {food.createdById && <span className="tag tag-accent">Your entry</span>}
            </div>
            <ul className="mt-5 grid grid-cols-4 gap-2">
              {(["energyKcal", "proteinG", "carbsG", "fatG"] as NutrientKey[]).map((k) => {
                const s = NUTRIENT_STYLE[k];
                const I = s.icon;
                const v = per100[k];
                return (
                  <li key={k} className="flex flex-col items-center rounded-2xl px-1 py-3" style={{ background: s.tint }}>
                    <I size={22} strokeWidth={2.2} style={{ color: s.color }} aria-hidden />
                    <span className="mt-1 text-caption text-muted">{s.short}</span>
                    <b className="text-body font-semibold">{v === null ? "?" : k === "energyKcal" ? Math.round(v) : `${fmt(v, k)} g`}</b>
                  </li>
                );
              })}
            </ul>
            <p className="hint">Per 100 {unit}. &ldquo;?&rdquo; means unknown, not zero.</p>
            <div className="mt-5 flex flex-col gap-2">
              <Link href={`/log${diary ? `${diary}&` : "?"}food=${food.id}`} className="btn-primary w-full">
                <Plus size={18} strokeWidth={2.6} /> Add to Diary
              </Link>
              {food.createdById === user.id && <OwnFoodActions id={food.id} name={food.name} diary={diary} />}
              {!food.createdById && (
                <div className="flex justify-center">
                  <ReportFood foodId={food.id} />
                </div>
              )}
            </div>
          </div>
        </section>

        <div className="space-y-6">
          <section className="card p-5">
            <SectionHead>About this food</SectionHead>
            <ul className="space-y-2.5">
              {facts.map((f, i) => (
                <li key={i} className="flex gap-2.5 text-ui leading-snug">
                  {f.ok ? (
                    <CircleCheck size={19} strokeWidth={2.2} className="mt-px shrink-0 text-success" aria-hidden />
                  ) : (
                    <CircleAlert size={19} strokeWidth={2.2} className="mt-px shrink-0 text-warn" aria-hidden />
                  )}
                  <span>{f.text}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="card overflow-x-auto p-5">
            <SectionHead>Nutrition (estimated)</SectionHead>
            <table className="w-full text-ui">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="py-2 font-medium">Nutrient</th>
                  <th className="py-2 text-right font-medium">Per 100 {unit}</th>
                  {def && (
                    <th className="py-2 text-right font-medium">
                      Per {def.label} ({def.grams} {unit})
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {NUTRIENT_KEYS.map((k) => (
                  <tr key={k} className="border-b border-line/70 last:border-0">
                    <td className="py-2">
                      <span className="inline-flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: NUTRIENT_STYLE[k].color }} aria-hidden />
                        {NUTRIENT_META[k].label}
                      </span>
                    </td>
                    <td className="py-2 text-right">{per100[k] === null ? <span className="text-muted">unknown</span> : `${fmt(per100[k] as number, k)} ${NUTRIENT_META[k].unit}`}</td>
                    {perServing && (
                      <td className="py-2 text-right">
                        {perServing[k] === null ? <span className="text-muted">unknown</span> : `${fmt(perServing[k] as number, k)} ${NUTRIENT_META[k].unit}`}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="hint mt-3">Source: {food.nutrients?.source ?? food.source}. &ldquo;unknown&rdquo; means no data, not zero.</p>
          </section>

          {food.recipe && (
            <section className="card overflow-x-auto p-5">
              <SectionHead>Recipe breakdown</SectionHead>
              <p className="mb-2 text-sm text-muted">
                Makes {food.recipe.servings} serving(s)
                {food.recipe.yieldGrams ? `, about ${food.recipe.yieldGrams} g cooked` : ""}. One serving ≈ {def?.grams} g.
              </p>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <th className="py-1.5 font-medium">Ingredient</th>
                    <th className="py-1.5 text-right font-medium">Amount</th>
                    <th className="py-1.5 text-right font-medium">Energy</th>
                    <th className="py-1.5 text-right font-medium">Protein</th>
                  </tr>
                </thead>
                <tbody>
                  {food.recipe.ingredients.map((ri) => {
                    const n = ri.food.nutrients ? scaleNutrients(pickNutrients(ri.food.nutrients), ri.food.nutrients.referenceQty, ri.grams) : null;
                    return (
                      <tr key={ri.id} className="border-b border-line/70 last:border-0">
                        <td className="py-1.5">
                          <span className="flex items-center gap-2">
                            <FoodThumb category={ri.food.category} kind={ri.food.kind} name={ri.food.name} size={26} rounded="rounded-lg" />
                            {ri.food.name}
                          </span>
                        </td>
                        <td className="py-1.5 text-right">{ri.grams} g</td>
                        <td className="py-1.5 text-right">{n?.energyKcal == null ? "unknown" : `${Math.round(n.energyKcal)} kcal`}</td>
                        <td className="py-1.5 text-right">{n?.proteinG == null ? "unknown" : `${fmt(n.proteinG, "proteinG")} g`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {food.recipe.notes && <p className="mt-2 text-xs text-muted">Notes: {food.recipe.notes}</p>}
              <p className="mt-2 text-xs text-muted">Totals are divided by the cooked yield and serving count. If any ingredient lacks a nutrient, the recipe value is shown as unknown.</p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
