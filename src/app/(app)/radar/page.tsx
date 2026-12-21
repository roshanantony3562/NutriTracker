import { ChefHat, CircleCheck, Clock, Droplets, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { generateSuggestions } from "@/app/actions/suggestions";
import { ActionButton } from "@/components/ActionButton";
import { SwapActions } from "@/components/SwapActions";
import { CompletenessStrip, DateSwitcher, EmptyState, FoodThumb, NUTRIENT_STYLE, PageHeader, ProgressRing, STATUS_STYLE, SectionHead, fmt } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { BASIS_LABEL, getDay, userPrefs } from "@/lib/data";
import { hourNow, resolveDate, todayIso } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { FACTOR_LABEL, type FactorKey, RANKING_WEIGHTS } from "@/lib/engine/config";
import { nextMealType } from "@/lib/engine/mealType";
import type { Factor } from "@/lib/engine/swap";
import { parseJson, parseList } from "@/lib/json";
import { pickNutrients, scaleNutrients } from "@/lib/nutrition/calc";
import { REFERENCE_CAVEAT, SAFETY_NOTICE } from "@/lib/nutrition/reference";
import { DIET_LABEL, MEAL_LABEL, MEAL_TYPES, NUTRIENT_META, type NutrientKey, type NutrientValues, isMealType } from "@/lib/nutrition/types";

interface RunMeta {
  mode: "gap" | "balance" | "light";
  targets: { key: NutrientKey; deficit: number }[];
  mealEnergyKcal?: number | null;
  why?: string;
  notes: string[];
  excluded: { id: string; name: string; reason: string }[];
  considered: number;
}

const FACTOR_COLOR: Record<FactorKey, string> = {
  goal: "var(--accent)",
  preference: "var(--protein)",
  practicality: "var(--fat)",
  variety: "var(--kcal)",
};

const MODE_HEAD: Record<RunMeta["mode"], string> = {
  gap: "Aiming at possible gaps:",
  balance: "Ranking for a balanced meal:",
  light: "Energy target reached, favouring lighter options for:",
};

function Macros({ n }: { n: NutrientValues }) {
  return (
    <ul className="grid grid-cols-5 gap-1.5 text-center" aria-label="Nutrients per serving">
      {(["energyKcal", "proteinG", "carbsG", "fatG", "fibreG"] as NutrientKey[]).map((k) => {
        const st = NUTRIENT_STYLE[k];
        const v = n[k];
        return (
          <li key={k} className="rounded-xl px-0.5 py-2" style={{ background: st.tint }}>
            <b className="block text-ui font-semibold leading-tight text-ink">{v === null ? "?" : fmt(v, k)}</b>
            <span className="text-micro text-muted">{k === "energyKcal" ? "kcal" : `g ${st.short.toLowerCase()}`}</span>
          </li>
        );
      })}
    </ul>
  );
}

function Breakdown({ factors, explanation }: { factors: Record<FactorKey, Factor>; explanation: string[] }) {
  return (
    <details className="group rounded-xl bg-bg px-4 py-3 text-sm">
      <summary className="cursor-pointer font-semibold text-accent-deep">Score breakdown</summary>
      <ul className="mt-3 space-y-2" aria-label="Score breakdown">
        {(Object.keys(RANKING_WEIGHTS) as FactorKey[]).map((k) =>
          factors[k] ? (
            <li key={k}>
              <div className="flex justify-between text-small">
                <span>
                  {FACTOR_LABEL[k]} <span className="text-muted">({Math.round(factors[k].weight * 100)}%)</span>
                </span>
                <span className="font-semibold">+{Math.round(factors[k].weighted * 100)} pts</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
                <div className="h-full rounded-full" style={{ width: `${factors[k].value * 100}%`, background: FACTOR_COLOR[k] }} />
              </div>
            </li>
          ) : null,
        )}
      </ul>
      <ul className="mt-3 list-disc space-y-1 pl-4 text-small text-ink">
        {explanation.map((e) => (
          <li key={e}>{e}</li>
        ))}
      </ul>
    </details>
  );
}

export default async function RadarPage({ searchParams }: { searchParams: Promise<{ date?: string; meal?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const date = resolveDate(sp.date);
  const day = await getDay(user.id, date);
  const meal = isMealType(sp.meal) ? sp.meal : nextMealType(day.loggedMealTypes, date === todayIso() ? hourNow() : 12);
  const prefs = userPrefs(user);

  const suggestions = await prisma.mealSuggestion.findMany({
    where: { userId: user.id, date, mealType: meal, status: "pending" },
    include: { food: { include: { nutrients: true } } },
    orderBy: { rank: "asc" },
  });
  const accepted = await prisma.mealSuggestion.findFirst({
    where: { userId: user.id, date, mealType: meal, status: { in: ["accepted", "logged"] } },
    include: { food: { select: { name: true } } },
    orderBy: { updatedAt: "desc" },
  });
  const metaOf = (s: (typeof suggestions)[number]) => parseJson<RunMeta | null>(s.gapNutrients, null);
  const meta = suggestions[0] ? metaOf(suggestions[0]) : null;
  const { completeness, gaps, agg, targets } = day;

  const eaten = agg.itemCount ? agg.totals.energyKcal : 0;
  const left = eaten !== null && targets.energyKcal ? Math.round(targets.energyKcal - eaten) : null;
  const L = (ml: number) => (ml / 1000).toLocaleString("en-IN", { maximumFractionDigits: 1 });
  const ctx: { label: string; value: string }[] = [
    { label: "Eaten", value: eaten === null ? "unknown" : `${fmt(eaten, "energyKcal")} kcal` },
    { label: left !== null && left < 0 ? "Over" : "Left", value: left === null ? "—" : `${Math.abs(left).toLocaleString("en-IN")} kcal` },
    { label: "Protein", value: agg.itemCount && agg.totals.proteinG !== null ? `${fmt(agg.totals.proteinG, "proteinG")}${targets.proteinG ? ` / ${fmt(targets.proteinG, "proteinG")}` : ""} g` : "—" },
    { label: "Fibre", value: agg.itemCount && agg.totals.fibreG !== null ? `${fmt(agg.totals.fibreG, "fibreG")}${targets.fibreG ? ` / ${fmt(targets.fibreG, "fibreG")}` : ""} g` : "—" },
  ];

  const top = suggestions[0];
  const alternatives = suggestions.slice(1);

  return (
    <div className="space-y-6">
      <PageHeader title="Meal Suggestions" sub="What to eat next, based on what you've actually logged today.">
        <div className="flex justify-center md:justify-start">
          <DateSwitcher date={date} basePath="/radar" extraQuery={`&meal=${meal}`} />
        </div>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        {/* ---------------- Smart Swap ---------------- */}
        <section aria-labelledby="swap" className="space-y-5">
          <h2 id="swap" className="sr-only">
            Smart Swap
          </h2>
          <div className="card space-y-4 p-5">
            <div>
              <span className="label">Plan for</span>
              <div className="grid grid-cols-2 gap-2 xs:grid-cols-4">
                {MEAL_TYPES.map((m) => (
                  <Link key={m} href={`/radar?date=${date}&meal=${m}`} aria-current={m === meal ? "true" : undefined} className="pick px-1">
                    {MEAL_LABEL[m]}
                    {day.loggedMealTypes.includes(m) && <CircleCheck size={14} strokeWidth={2.4} className="ml-1 text-success" aria-label="logged" />}
                  </Link>
                ))}
              </div>
            </div>

            <div>
              <span className="label">Today so far</span>
              <ul className="grid grid-cols-2 gap-2 xs:grid-cols-4">
                {ctx.map((c) => (
                  <li key={c.label} className="rounded-xl bg-bg px-3 py-2">
                    <span className="block text-micro text-muted">{c.label}</span>
                    <b className="text-small font-semibold text-ink">{c.value}</b>
                  </li>
                ))}
              </ul>
              <p className="mt-2 flex items-center gap-1.5 text-caption text-muted">
                <Droplets size={14} strokeWidth={2.2} className="text-water" aria-hidden />
                Water {L(day.waterTotal)} / {L(day.waterMl)} L · {day.loggedMealTypes.length} of 4 meals logged
              </p>
            </div>

            <p className="flex items-start gap-2 text-small leading-snug text-muted">
              <SlidersHorizontal size={16} strokeWidth={2.2} className="mt-0.5 shrink-0 text-accent" aria-hidden />
              <span>
                Filters: {DIET_LABEL[prefs.diet]}
                {prefs.dislikes.length ? `, avoiding ${prefs.dislikes.join(", ")}` : ""}
                {prefs.allergies.length ? `, excluding declared allergies (${prefs.allergies.join(", ")})` : ""}.{" "}
                <Link href="/settings/food" className="font-semibold text-accent hover:underline">
                  Change
                </Link>
              </span>
            </p>
            {accepted && (
              <p className="flex items-start gap-2 rounded-xl bg-success-soft px-3.5 py-3 text-ui text-success">
                <CircleCheck size={18} strokeWidth={2.2} className="mt-0.5 shrink-0" />
                <span>
                  {accepted.status === "logged" ? "Logged" : "In your plan"} for {MEAL_LABEL[meal].toLowerCase()}: <strong>{accepted.food.name}</strong>.{" "}
                  <Link href={`/dashboard?date=${date}`} className="font-semibold underline">
                    See the updated day
                  </Link>
                </span>
              </p>
            )}
            <ActionButton
              action={generateSuggestions.bind(null, { date, mealType: meal })}
              className={`${suggestions.length ? "btn-secondary" : "btn-primary"} w-full`}
              pendingLabel="Reading your log…"
            >
              {suggestions.length ? "Refresh suggestions" : `Suggest ${MEAL_LABEL[meal].toLowerCase()}`}
            </ActionButton>
          </div>

          {!top ? (
            <EmptyState
              title="No suggestions yet"
              icon={
                <span className="well h-14 w-14 bg-accent-soft text-accent">
                  <ChefHat size={26} strokeWidth={2} />
                </span>
              }
            >
              Tap “Suggest {MEAL_LABEL[meal].toLowerCase()}”. Options are ranked from today&apos;s log, your diet and your allergy list.
            </EmptyState>
          ) : (
            <>
              {meta && (
                <div className="aside">
                  <p>
                    <strong>{MODE_HEAD[meta.mode] ?? "Ranking:"}</strong>{" "}
                    {meta.targets.map((t) => `${NUTRIENT_META[t.key].label} (~${fmt(t.deficit, t.key)} ${NUTRIENT_META[t.key].unit})`).join(", ") || "general balance"}
                    {meta.mealEnergyKcal ? `; about ${meta.mealEnergyKcal} kcal left for this meal` : ""}
                  </p>
                  {meta.notes.map((n) => (
                    <p key={n} className="mt-1 text-muted">
                      {n}
                    </p>
                  ))}
                </div>
              )}

              {(() => {
                const s = top;
                const factors = parseJson<Record<FactorKey, Factor>>(s.factors, {} as Record<FactorKey, Factor>);
                const missing = parseList(s.missingData);
                const n = s.food.nutrients;
                const serving = n ? scaleNutrients(pickNutrients(n), n.referenceQty, s.grams) : null;
                const why = metaOf(s)?.why;
                return (
                  <article className="card overflow-hidden" aria-labelledby={`s-${s.id}`}>
                    <div className="relative">
                      <FoodThumb category={s.food.category} kind={s.food.kind} name={s.food.name} banner />
                      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1d1424]/65 via-transparent to-[#1d1424]/20" aria-hidden />
                      <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-spice px-3 py-1 text-caption font-bold text-spice-ink shadow-md">
                        Recommended {MEAL_LABEL[meal].toLowerCase()}
                      </span>
                      <span className="absolute -bottom-7 right-4 rounded-full bg-white p-1.5 shadow-[0_10px_20px_-10px_rgb(41_35_49/0.6)]">
                        <ProgressRing value={s.score} size={60} stroke={6} color="var(--cta)" track="var(--kcal-soft)" label={`Match score ${Math.round(s.score * 100)} out of 100`}>
                          <b className="text-lead font-extrabold leading-none text-ink">{Math.round(s.score * 100)}</b>
                          <span className="text-[0.6rem] font-semibold uppercase tracking-wide text-muted">score</span>
                        </ProgressRing>
                      </span>
                    </div>
                    <div className="space-y-4 p-5">
                      <header className="flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <h3 id={`s-${s.id}`} className="text-heading font-semibold leading-snug">
                            <Link href={`/food/${s.foodId}`} className="hover:underline">
                              {s.food.name}
                            </Link>
                          </h3>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-small text-muted">
                            <span>Serving: {s.servingLabel} ({Math.round(s.grams)} g)</span>
                            {s.food.prepMinutes !== null && (
                              <span className="inline-flex items-center gap-1">
                                <Clock size={13} strokeWidth={2.2} aria-hidden />
                                {s.food.prepMinutes} min
                              </span>
                            )}
                          </p>
                        </div>
                        <span className="w-16 shrink-0" aria-hidden />
                      </header>
                      {why && (
                        <p className="rounded-xl bg-accent-soft/60 px-4 py-3 text-ui leading-snug text-ink">
                          <strong className="font-semibold">Why: </strong>
                          {why}
                        </p>
                      )}
                      {serving && <Macros n={serving} />}
                      <SwapActions id={s.id} name={s.food.name} />
                      <Breakdown factors={factors} explanation={parseList(s.explanation)} />
                      {missing.length > 0 && (
                        <div className="note text-xs">
                          <p className="font-semibold">Missing or uncertain data</p>
                          <ul className="list-disc pl-4">
                            {missing.map((m) => (
                              <li key={m}>{m}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <p className="text-caption text-muted">Source: {s.food.source}. Not an allergy-safety guarantee.</p>
                    </div>
                  </article>
                );
              })()}

              {alternatives.length > 0 && (
                <details className="group">
                  <summary className="btn-secondary w-full cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                    <span className="group-open:hidden">Show Alternatives ({alternatives.length})</span>
                    <span className="hidden group-open:inline">Hide alternatives</span>
                  </summary>
                  <ul className="mt-4 space-y-4">
                    {alternatives.map((s) => {
                      const n = s.food.nutrients;
                      const serving = n ? scaleNutrients(pickNutrients(n), n.referenceQty, s.grams) : null;
                      const why = metaOf(s)?.why;
                      const factors = parseJson<Record<FactorKey, Factor>>(s.factors, {} as Record<FactorKey, Factor>);
                      return (
                        <li key={s.id} className="card relative space-y-3 overflow-hidden p-4">
                          <span className="pointer-events-none absolute -left-10 -top-10 h-28 w-28 rounded-full bg-accent-soft/70" aria-hidden />
                          <div className="relative flex items-start gap-3">
                            <span className="relative shrink-0">
                              <FoodThumb category={s.food.category} kind={s.food.kind} name={s.food.name} size={60} rounded="rounded-full" />
                              <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-accent-night text-micro font-bold text-white ring-2 ring-white">
                                {s.rank}
                              </span>
                            </span>
                            <div className="min-w-0 flex-1">
                              <h3 className="text-lead font-semibold leading-snug">
                                <Link href={`/food/${s.foodId}`} className="hover:underline">
                                  {s.food.name}
                                </Link>
                              </h3>
                              <p className="text-small text-muted">
                                {s.servingLabel} ({Math.round(s.grams)} g){s.food.prepMinutes !== null ? ` · ${s.food.prepMinutes} min` : ""} · score {Math.round(s.score * 100)}
                              </p>
                            </div>
                          </div>
                          {why && <p className="text-small leading-snug text-muted">{why}</p>}
                          {serving && <Macros n={serving} />}
                          <SwapActions id={s.id} name={s.food.name} compact />
                          <Breakdown factors={factors} explanation={parseList(s.explanation)} />
                        </li>
                      );
                    })}
                  </ul>
                </details>
              )}

              {meta && meta.excluded.length > 0 && (
                <details className="card p-5 text-sm">
                  <summary className="cursor-pointer font-semibold text-muted">
                    Excluded by your filters ({meta.excluded.length} of {meta.considered})
                  </summary>
                  <ul className="mt-2 space-y-1 text-xs">
                    {meta.excluded.map((e) => (
                      <li key={e.id}>
                        <strong>{e.name}</strong>: {e.reason}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <p className="text-xs text-muted">
                Ranking weights are project parameters (not clinically validated):{" "}
                {(Object.keys(RANKING_WEIGHTS) as FactorKey[]).map((k) => `${FACTOR_LABEL[k]} ${Math.round(RANKING_WEIGHTS[k] * 100)}%`).join(" · ")}. {SAFETY_NOTICE}
              </p>
            </>
          )}
        </section>

        {/* ---------------- Gap Radar ---------------- */}
        <section aria-labelledby="radar" className="card h-fit space-y-4 p-5">
          <SectionHead id="radar">Nutrition Gap Radar</SectionHead>
          <p className="-mt-2 text-small leading-snug text-muted">
            Compares your <em>confirmed</em> logs with the share of your targets expected for the meals logged so far. It is a food-log estimate, not a
            diagnosis or a lab result.
          </p>
          <CompletenessStrip c={completeness} />
          <ul className="divide-y divide-line" aria-label="Logged intake versus expected share of target">
            {gaps.map((g) => {
              const unit = NUTRIENT_META[g.key].unit;
              const st = STATUS_STYLE[g.status];
              const I = NUTRIENT_STYLE[g.key].icon;
              return (
                <li key={g.key} className="flex gap-3 py-3">
                  <span className="well h-9 w-9" style={{ background: NUTRIENT_STYLE[g.key].tint, color: NUTRIENT_STYLE[g.key].color }} aria-hidden>
                    <I size={18} strokeWidth={2.2} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                      <span className="text-ui font-semibold">{NUTRIENT_META[g.key].label}</span>
                      <span className={`chip whitespace-nowrap ${st.cls}`}>{st.label}</span>
                    </div>
                    <p className="text-small text-muted">
                      Logged{" "}
                      <b className="font-semibold text-ink">{g.logged === null ? "unknown" : `${g.partial ? "≥ " : ""}${fmt(g.logged, g.key)} ${unit}`}</b> · expected by now{" "}
                      {g.expectedByNow === null ? "—" : fmt(g.expectedByNow, g.key)} · day {g.target === null ? "—" : `${fmt(g.target, g.key)} ${unit}`}
                    </p>
                    <p className="text-caption text-muted/90">{g.caveat}</p>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted">
            Targets: {BASIS_LABEL[day.basis]}. {day.basis === "general_reference" && REFERENCE_CAVEAT}{" "}
            <Link href="/goals" className="font-semibold text-accent hover:underline">
              Edit targets
            </Link>
          </p>
        </section>
      </div>
    </div>
  );
}
