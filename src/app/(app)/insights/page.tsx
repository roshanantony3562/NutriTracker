import { BarChart3, CalendarDays, Droplets, Lightbulb, type LucideIcon, PieChart, Target } from "lucide-react";
import Link from "next/link";
import { NUTRIENT_STYLE, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getTargets, getWeek } from "@/lib/data";
import { formatDay, shortWeekday, todayIso } from "@/lib/dates";
import { dayShare, weeklySummary } from "@/lib/engine/weekly";
import type { NutrientKey } from "@/lib/nutrition/types";

type Day = { date: string; v: number | null; complete: boolean; logged: boolean };

function Bars({ title, days, target, unit, color, tint, icon: Icon }: { title: string; days: Day[]; target: number | null; unit: string; color: string; tint: string; icon: LucideIcon }) {
  const max = Math.max(target ?? 0, ...days.map((d) => d.v ?? 0), 1);
  const logged = days.filter((d) => d.v !== null && d.logged && d.complete);
  const avg = logged.length ? logged.reduce((s, d) => s + (d.v ?? 0), 0) / logged.length : null;
  return (
    <section className="card relative overflow-hidden p-5 2xl:col-span-3" aria-label={`${title} over the last 7 days`}>
      <div className="relative mb-4 flex items-start justify-between gap-3">
        <h2 className="flex items-center gap-2.5 text-title font-bold text-ink">
          <span className="well h-9 w-9" style={{ background: tint, color }} aria-hidden>
            <Icon size={18} strokeWidth={2.3} />
          </span>
          {title}
        </h2>
        {avg !== null && (
          <p className="shrink-0 text-right leading-tight">
            <b className="block text-lead font-extrabold text-ink tabular-nums">{Math.round(avg).toLocaleString("en-IN")}</b>
            <span className="text-micro text-muted">avg · fully logged days</span>
          </p>
        )}
      </div>
      <div className="relative flex h-40 items-end gap-2 rounded-2xl px-2 pt-2" style={{ background: `linear-gradient(180deg, transparent 0%, ${tint} 140%)` }}>
        {target ? (
          <div className="absolute inset-x-0 border-t-[1.5px] border-dashed border-muted/70" style={{ bottom: `${(target / max) * 100}%` }} aria-hidden>
            <span className="absolute right-1 top-1 rounded-full bg-white px-1.5 text-micro font-semibold text-muted shadow-sm">
              target {Math.round(target).toLocaleString("en-IN")} {unit}
            </span>
          </div>
        ) : null}
        {days.map((d) => (
          <div key={d.date} className="flex h-full flex-1 flex-col items-center justify-end">
            {d.v !== null && d.logged ? (
              <div
                className="w-full max-w-7 rounded-t-[8px]"
                style={{ height: `${(d.v / max) * 100}%`, background: color, opacity: d.complete ? 1 : 0.38 }}
                title={`${shortWeekday(d.date)}: ${Math.round(d.v)} ${unit}${d.complete ? "" : " (partly logged day)"}`}
              />
            ) : (
              <div className="mb-1 h-1.5 w-full max-w-7 rounded-full bg-line" title="no data" />
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2 px-2">
        {days.map((d) => (
          <div key={d.date} className="flex-1 text-center text-micro text-muted">
            {shortWeekday(d.date)}
            <span className="block font-semibold text-ink">{d.v !== null && d.logged ? Math.round(d.v).toLocaleString("en-IN") : "—"}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

const MACROS: { key: NutrientKey; label: string; color: string; kcalPerG: number }[] = [
  { key: "carbsG", label: "Carbs", color: "var(--carbs)", kcalPerG: 4 },
  { key: "proteinG", label: "Protein", color: "var(--protein)", kcalPerG: 4 },
  { key: "fatG", label: "Fats", color: "var(--fat)", kcalPerG: 9 },
];

function Donut({ parts, children }: { parts: { label: string; color: string; share: number }[]; children?: React.ReactNode }) {
  const size = 168;
  const stroke = 24;
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" style={{ stroke: "var(--accent-soft)" }} strokeWidth={stroke} />
      {parts.map((p) => {
        const seg = len * p.share;
        const el = (
          <circle
            key={p.label}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            style={{ stroke: p.color }}
            strokeWidth={stroke}
            strokeDasharray={`${Math.max(0, seg - 3)} ${len}`}
            strokeDashoffset={-offset}
          />
        );
        offset += seg;
        return el;
      })}
    </svg>
    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

export default async function InsightsPage() {
  const user = await requireUser();
  const today = todayIso();
  const [week, t] = await Promise.all([getWeek(user.id, today), getTargets(user.id)]);
  const summary = weeklySummary(week, t.targets, t.waterMl);

  const series = (k: NutrientKey): Day[] => week.map((d) => ({ date: d.date, v: d.totals[k], complete: dayShare(d.mealTypes) >= 0.9, logged: d.itemCount > 0 }));

  // Energy share by macro across the week's logged items (known values only).
  const macroKcal = MACROS.map((m) => ({ ...m, kcal: week.reduce((s, d) => s + (d.totals[m.key] ?? 0), 0) * m.kcalPerG }));
  const totalMacroKcal = macroKcal.reduce((s, m) => s + m.kcal, 0);
  const parts = macroKcal.map((m) => ({ label: m.label, color: m.color, share: totalMacroKcal ? m.kcal / totalMacroKcal : 0 }));

  const groupMax = Math.max(1, ...week.flatMap((d) => MACROS.map((m) => d.totals[m.key] ?? 0)));

  return (
    <div className="space-y-6">
      <PageHeader title="Nutrition Analytics" sub="Patterns from the last 7 days of your logs. Faded bars are partly logged days, so their totals are incomplete.">
        <div className="flex justify-center md:justify-start">
          <span className="inline-flex items-center gap-2 rounded-full bg-surface px-4 py-2 text-ui font-medium shadow-card">
            <CalendarDays size={17} strokeWidth={2.2} className="text-accent" aria-hidden />
            Last 7 days · {formatDay(week[0].date)} – {formatDay(week[week.length - 1].date)}
          </span>
        </div>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-2 2xl:grid-cols-12">
        {/* Grouped macros per day */}
        <section className="rise card relative overflow-hidden p-5 lg:col-span-2 2xl:col-span-5 2xl:flex 2xl:flex-col" aria-label="Protein, carbs and fats per day">
          <span className="deco-dots pointer-events-none absolute right-0 top-0 h-24 w-40 text-accent/15" aria-hidden />
          <div className="relative mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2.5 text-title font-bold text-ink">
              <span className="well h-9 w-9 bg-accent-night text-white" aria-hidden>
                <BarChart3 size={18} strokeWidth={2.3} />
              </span>
              Macros per day (g)
            </h2>
            <ul className="flex flex-wrap gap-2 text-small">
              {MACROS.map((m) => (
                <li key={m.key} className="inline-flex items-center gap-1.5 rounded-full bg-bg px-3 py-1 font-medium text-ink">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: m.color }} aria-hidden />
                  {m.label}
                </li>
              ))}
            </ul>
          </div>
          <div className="relative flex h-48 items-end gap-2 rounded-2xl 2xl:h-auto 2xl:min-h-48 2xl:flex-1 bg-[repeating-linear-gradient(0deg,transparent_0,transparent_47px,rgb(28_28_31/0.06)_47px,rgb(28_28_31/0.06)_48px)] px-2 sm:gap-4">
            {week.map((d) => {
              const complete = dayShare(d.mealTypes) >= 0.9;
              return (
                <div key={d.date} className="flex h-full flex-1 items-end justify-center gap-[3px]">
                  {d.itemCount === 0 ? (
                    <div className="mb-1 h-1 w-full rounded-full bg-line" title="no data" />
                  ) : (
                    MACROS.map((m) => {
                      const v = d.totals[m.key];
                      return (
                        <div
                          key={m.key}
                          className="w-full max-w-4 rounded-t-[6px] xl:max-w-5"
                          style={{ height: `${((v ?? 0) / groupMax) * 100}%`, background: m.color, opacity: complete ? 1 : 0.38 }}
                          title={`${shortWeekday(d.date)} ${m.label}: ${v === null ? "unknown" : Math.round(v) + " g"}`}
                        />
                      );
                    })
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex gap-2 px-2 sm:gap-4">
            {week.map((d) => (
              <div key={d.date} className={`flex-1 text-center text-micro ${d.date === today ? "font-bold text-ink" : "text-muted"}`}>
                {shortWeekday(d.date)}
              </div>
            ))}
          </div>
        </section>

        {/* Breakdown donut */}
        <section className="rise card relative overflow-hidden p-5 2xl:col-span-4" aria-labelledby="mix" style={{ ["--i" as string]: 1 }}>
          <span className="pointer-events-none absolute -bottom-16 -left-16 h-44 w-44 rounded-full bg-carbs-soft" aria-hidden />
          <h2 id="mix" className="relative mb-4 flex items-center gap-2.5 text-title font-bold text-ink">
            <span className="well h-9 w-9 bg-carbs-soft text-carbs" aria-hidden>
              <PieChart size={18} strokeWidth={2.3} />
            </span>
            Nutrition Breakdown
          </h2>
          {totalMacroKcal === 0 ? (
            <p className="relative text-sm text-muted">Log some meals to see where your energy comes from.</p>
          ) : (
            <div className="relative flex flex-col items-center gap-5 sm:flex-row">
              <Donut parts={parts}>
                <b className="text-heading font-extrabold leading-none tracking-[-0.03em] text-ink tabular-nums">{Math.round(totalMacroKcal).toLocaleString("en-IN")}</b>
                <span className="mt-1 text-micro text-muted">kcal this week</span>
              </Donut>
              <ul className="grid w-full flex-1 grid-cols-3 gap-2 sm:grid-cols-1">
                {parts.map((p, i) => {
                  const key = MACROS[i].key;
                  const PI = NUTRIENT_STYLE[key].icon;
                  return (
                    <li key={p.label} className="flex flex-col items-center gap-1 rounded-2xl px-2 py-2.5 text-center sm:flex-row sm:gap-3 sm:px-3 sm:text-left" style={{ background: NUTRIENT_STYLE[key].tint }}>
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white" style={{ color: p.color }} aria-hidden>
                        <PI size={15} strokeWidth={2.4} />
                      </span>
                      <span className="text-small font-medium text-ink sm:flex-1">{p.label}</span>
                      <b className="text-lead font-extrabold text-ink tabular-nums">{Math.round(p.share * 100)}%</b>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          <p className="hint relative mt-4">Share of energy from carbs, protein and fat across the week&apos;s logged items (4, 4 and 9 kcal per gram). Unknown values are left out.</p>
        </section>

        {/* Insights */}
        <section
          className="rise relative overflow-hidden rounded-[22px] border border-[#f6dfa0] p-5 shadow-card 2xl:col-span-3"
          aria-labelledby="week"
          style={{ background: "linear-gradient(150deg, #fff6dc 0%, #fffdf7 70%)", ["--i" as string]: 2 }}
        >
          <span className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-spice/40" aria-hidden />
          <h2 id="week" className="relative mb-4 flex items-center gap-2.5 text-title font-bold text-ink">
            <span className="well h-9 w-9 bg-spice text-spice-ink" aria-hidden>
              <Lightbulb size={18} strokeWidth={2.3} />
            </span>
            This week
          </h2>
          <ol className="relative space-y-2.5">
            {summary.insights.map((i, n) => (
              <li key={i} className="flex gap-3 rounded-2xl bg-white/85 p-3 text-ui leading-snug text-ink shadow-sm">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-night text-micro font-bold text-white" aria-hidden>
                  {n + 1}
                </span>
                {i}
              </li>
            ))}
          </ol>
        </section>

        {summary.coachSuggestions.length > 0 && (
          <section aria-labelledby="coach" style={{ ["--board" as string]: "#1a6644" }} className="board relative overflow-hidden p-5 lg:col-span-2 2xl:col-span-12">
            <span className="pointer-events-none absolute -bottom-20 -right-10 h-40 w-40 rounded-full bg-cta/60" aria-hidden />
            <h2 id="coach" className="relative flex items-center gap-2 text-title font-semibold">
              <Target size={20} strokeWidth={2.2} aria-hidden /> Goal coach: a suggestion, not a change
            </h2>
            {summary.coachSuggestions.map((c) => (
              <p key={c} className="relative mt-2 text-ui leading-snug text-board-muted">
                {c}
              </p>
            ))}
            <Link href="/goals" className="relative mt-4 inline-flex min-h-11 items-center rounded-full bg-surface px-5 text-body font-semibold text-accent-deep hover:bg-accent-soft">
              Review my targets
            </Link>
          </section>
        )}

        <Bars title="Calories (kcal)" days={series("energyKcal")} target={t.targets.energyKcal ?? null} unit="kcal" color="var(--kcal)" tint="var(--kcal-soft)" icon={NUTRIENT_STYLE.energyKcal.icon} />
        <Bars title="Protein (g)" days={series("proteinG")} target={t.targets.proteinG ?? null} unit="g" color="var(--protein)" tint="var(--protein-soft)" icon={NUTRIENT_STYLE.proteinG.icon} />
        <Bars title="Fibre (g)" days={series("fibreG")} target={t.targets.fibreG ?? null} unit="g" color="var(--fibre)" tint="var(--fibre-soft)" icon={NUTRIENT_STYLE.fibreG.icon} />
        <Bars
          title="Water (ml)"
          days={week.map((d) => ({ date: d.date, v: d.waterMl, complete: true, logged: d.waterMl > 0 }))}
          target={t.waterMl}
          unit="ml"
          color="var(--water)"
          tint="var(--water-soft)"
          icon={Droplets}
        />
      </div>
      <p className="hint">Estimates from your logs and catalogue data. Use these for awareness, not as measurements.</p>
    </div>
  );
}
