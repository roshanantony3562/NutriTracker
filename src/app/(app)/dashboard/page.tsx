import {
  ArrowRight,
  Bell,
  Bot,
  Check,
  Clock,
  Cookie,
  Droplets,
  Flame,
  Lightbulb,
  Moon,
  Plus,
  Scale,
  Sun,
  Sunrise,
  Target,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { repeatMeal } from "@/app/actions/meals";
import { logPlannedSuggestion, removePlanned } from "@/app/actions/suggestions";
import { addWater } from "@/app/actions/water";
import { ActionButton } from "@/components/ActionButton";
import { DateSwitcher, FoodThumb, NUTRIENT_STYLE, ProgressRing, SectionHead, fmt } from "@/components/ui";
import { MealCard } from "@/components/MealCard";
import { Wordmark } from "@/components/Wordmark";
import { requireUser } from "@/lib/auth";
import { avatarUrl } from "@/lib/avatar";
import { getBodyState } from "@/lib/body";
import { BASIS_LABEL, getDay } from "@/lib/data";
import { addDays, hourNow, resolveDate, todayIso } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { nextMealType } from "@/lib/engine/mealType";
import { parseJson } from "@/lib/json";
import { isPartial } from "@/lib/nutrition/calc";
import { SAFETY_NOTICE } from "@/lib/nutrition/reference";
import { MEAL_LABEL, NUTRIENT_META, type MealType, type NutrientKey } from "@/lib/nutrition/types";

function greeting(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

const MEAL_ICON: Record<MealType, LucideIcon> = { breakfast: Sunrise, lunch: Sun, dinner: Moon, snack: Cookie };

/*
  Meal accents: pastel tint for the icon well and add button, a deeper ink on that tint (AA),
  and a mid tone for the progress segment. Breakfast yellow, lunch green, dinner lavender, snacks pink.
*/
// tint: card wash; tintStrong: icon well, pending tag, border; solid: kcal number, icons and the
// filled "Log …" button (white text on it is AA); bar: the meal's segment in the progress bar.
const MEAL_TONE: Record<MealType, { tint: string; tintStrong: string; solid: string; bar: string; empty: string }> = {
  breakfast: { tint: "#fff5dc", tintStrong: "#ffe6a6", solid: "#c2410c", bar: "#f26a2e", empty: "Had breakfast? Add it in a few taps." },
  lunch: { tint: "#e7f6eb", tintStrong: "#c8ead2", solid: "#1f7a3d", bar: "#22a04b", empty: "Add lunch to keep today's totals accurate." },
  dinner: { tint: "#f0eefd", tintStrong: "#dcd6fb", solid: "#5b45c9", bar: "#6a55d6", empty: "Track your meal to complete today's food diary." },
  snack: { tint: "#fdebf1", tintStrong: "#f9d0df", solid: "#be2f68", bar: "#e0457b", empty: "Tea, fruit or a quick bite? Log it here." },
};

/** Meal slots that should normally be in by this hour (used for the "On track" badge). */
const DUE_BY_HOUR: [MealType, number][] = [
  ["breakfast", 11],
  ["lunch", 15],
  ["dinner", 21],
];

function longDate(iso: string) {
  return new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const user = await requireUser();
  if (!user.onboarded) redirect("/onboarding");
  const date = resolveDate((await searchParams).date);
  const yesterday = addDays(date, -1);
  const isToday = date === todayIso();

  const [day, planned, yesterdayMeals, body, photo] = await Promise.all([
    getDay(user.id, date),
    prisma.mealSuggestion.findMany({
      where: { userId: user.id, date, status: "accepted" },
      include: { food: { select: { name: true, category: true, kind: true } } },
      orderBy: { updatedAt: "asc" },
    }),
    prisma.mealLog.findMany({ where: { userId: user.id, date: yesterday, items: { some: {} } }, select: { mealType: true } }),
    getBodyState(user.id),
    avatarUrl(user.id),
  ]);
  const { agg, completeness, gaps, targets } = day;
  const below = gaps.filter((g) => g.status === "below");

  // Next meal: accepted plan, else the best already-ranked option (never generated from here).
  const next = nextMealType(day.loggedMealTypes, isToday ? hourNow() : 12);
  const nextLabel = MEAL_LABEL[next];
  const plannedNext = planned.find((p) => p.mealType === next);
  const topOption = plannedNext
    ? null
    : await prisma.mealSuggestion.findFirst({
        where: { userId: user.id, date, mealType: next, status: "pending" },
        include: { food: { select: { name: true, prepMinutes: true, category: true, kind: true } } },
        orderBy: { rank: "asc" },
      });
  const topWhy = topOption ? parseJson<{ why?: string } | null>(topOption.gapNutrients, null)?.why : undefined;

  // Food group of each logged item, for the photo stack on each meal tile (one query).
  const loggedIds = [...new Set(day.meals.flatMap((m) => m.items.map((i) => i.foodId).filter((x): x is string => !!x)))];
  const groupRows = loggedIds.length ? await prisma.food.findMany({ where: { id: { in: loggedIds } }, select: { id: true, category: true, kind: true } }) : [];
  const group = new Map(groupRows.map((f) => [f.id, f]));
  const radarHref = `/radar?date=${date}&meal=${next}`;

  const name = user.name?.trim() || user.email.split("@")[0];
  const firstName = name.replace(/\([^)]*\)/g, "").trim().split(/\s+/)[0] || name;
  const initials = name
    .replace(/\([^)]*\)/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

  const energy = agg.itemCount ? agg.totals.energyKcal : 0;
  const energyTarget = targets.energyKcal ?? null;
  const energyPct = energy !== null && energyTarget ? energy / energyTarget : 0;
  const left = energy !== null && energyTarget ? Math.round(energyTarget - energy) : null;
  const waterPct = day.waterMl ? Math.min(100, (day.waterTotal / day.waterMl) * 100) : 0;
  const L = (ml: number) => (ml / 1000).toLocaleString("en-IN", { maximumFractionDigits: 2 });

  // One-line read of the day, in plain words.
  const summary =
    agg.itemCount === 0
      ? isToday
        ? "Nothing logged yet today. Start with your next meal; every food you add updates this page."
        : "Nothing was logged on this day."
      : completeness.level === "low"
        ? `${day.loggedMealTypes.length} ${day.loggedMealTypes.length === 1 ? "meal" : "meals"} logged. Log a little more to see how the day is going.`
        : below.length
          ? `Your log looks possibly low in ${below.map((g) => NUTRIENT_META[g.key].label.toLowerCase()).join(" and ")} so far. Suggestions will aim to fill it.`
          : "Logged nutrients look on track for the meals so far.";

  // Meal progress badge: today compares logged meals with what is usually due by now.
  const loggedCount = day.loggedMealTypes.length;
  const hour = hourNow();
  const overdue = DUE_BY_HOUR.filter(([m, h]) => hour >= h && !day.loggedMealTypes.includes(m)).map(([m]) => m);
  const status: { good: boolean; text: string } | null =
    loggedCount === 4
      ? { good: true, text: "All logged" }
      : !isToday
        ? null
        : overdue.length === 0
          ? { good: true, text: "On track!" }
          : { good: false, text: `${MEAL_LABEL[overdue[0]]} pending` };

  // Encouragement banner (links to suggestions), worded from today's real log.
  const cheer =
    agg.itemCount === 0
      ? { title: "Start strong!", text: `Log ${nextLabel.toLowerCase()} or get an idea that fits your diet.`, photo: "/food/cat/breakfast_dish.jpg" }
      : below.length && completeness.level !== "low"
        ? { title: "Healthy choice ahead", text: `Add some ${below.map((g) => NUTRIENT_META[g.key].label.toLowerCase()).join(" and ")} at ${nextLabel.toLowerCase()}. See ideas`, photo: "/food/cat/vegetable.jpg" }
        : { title: "Healthy choice!", text: "Keep going! You're doing great.", photo: "/food/cat/fruit.jpg" };

  return (
    <div className="space-y-5 pt-4 md:pt-8">
      {/* ---------- Greeting ---------- */}
      {/* Phones: logo, bell and profile on one row, greeting below. Desktop: greeting on the left. */}
      <header className="rise flex flex-wrap items-center gap-x-2.5 gap-y-4">
        <span className="md:hidden">
          <Wordmark />
        </span>
        <div className="order-last w-full min-w-0 md:order-none md:w-auto md:flex-1">
          <p className="truncate text-small text-muted">{isToday ? longDate(date) : "Looking back at"}</p>
          <h1 className="truncate text-title font-bold leading-tight tracking-[-0.02em] text-ink md:text-h1">
            {isToday ? `${greeting(hour)}, ${firstName}` : longDate(date)}
          </h1>
        </div>
        <Link
          href="/assistant"
          aria-label="Ask the NutriTrack Assistant"
          title="Ask the assistant"
          className="ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink shadow-card hover:text-accent md:ml-0"
        >
          <Bot size={20} strokeWidth={2} />
        </Link>
        <Link
          href="/settings/notifications"
          aria-label="Reminders"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink shadow-card hover:text-accent md:ml-0"
        >
          <Bell size={20} strokeWidth={2} />
        </Link>
        <Link
          href="/settings"
          aria-label="Your profile"
          className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent text-ui font-semibold text-accent-ink ring-4 ring-surface"
        >
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- private, same-origin photo
            <img src={photo} alt="" className="h-full w-full object-cover" />
          ) : (
            initials || "?"
          )}
        </Link>
      </header>

      <div className="flex justify-center md:justify-start">
        <DateSwitcher date={date} basePath="/dashboard" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.05fr_1fr]">
        <div className="space-y-5">
          {/* ---------- Log food (primary action) ---------- */}
          <Link
            href={`/log?date=${date}&meal=${next}`}
            className="rise flex min-h-14 w-full items-center justify-center gap-2.5 rounded-full text-lead font-bold text-white shadow-[0_12px_24px_-12px_rgb(217_71_43/0.75)] transition duration-150 hover:brightness-[1.04] active:scale-[0.99]"
            style={{ background: "linear-gradient(180deg, #f2672a 0%, #d9472b 100%)", ["--i" as string]: 1 }}
          >
            <Plus size={22} strokeWidth={2.8} aria-hidden /> Log Food
          </Link>

          {/* ---------- Meal progress ---------- */}
          <section
            aria-labelledby="progress-h"
            className="rise flex items-center gap-4 rounded-[24px] border border-[#f5dccb] bg-[#fdf0e6] p-4 sm:p-5"
            style={{ ["--i" as string]: 2 }}
          >
            <ProgressRing value={loggedCount / 4} size={88} stroke={9} color="#1f8a3e" track="#ffffff" label={`${loggedCount} of 4 meals logged`}>
              <span className="text-title font-bold tracking-[-0.02em] text-ink tabular-nums">{Math.round((loggedCount / 4) * 100)}%</span>
            </ProgressRing>
            <span className="h-16 w-px shrink-0 bg-[#efd2bf]" aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <h2 id="progress-h" className="text-ui font-semibold leading-snug text-ink">
                  {isToday ? "Today's meal progress" : "Meal progress"}
                </h2>
                {status && (
                  <span className={`tag shrink-0 ${status.good ? "bg-success-soft text-success" : "bg-warn-soft text-warn"}`}>
                    {status.good ? <Check size={13} strokeWidth={3} aria-hidden /> : <Clock size={13} strokeWidth={2.6} aria-hidden />}
                    {status.text}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-small text-muted">
                {loggedCount} {loggedCount === 1 ? "meal" : "meals"} logged · {4 - loggedCount} remaining
                {isToday && loggedCount < 4 ? ` · ${nextLabel.toLowerCase()} is next` : ""}
              </p>
              {/* Checkpoints: one per meal, icon + check above its coloured segment */}
              <ol className="mt-3 grid grid-cols-4 gap-1.5">
                {day.meals.map((m) => {
                  const done = m.items.length > 0;
                  const MI = MEAL_ICON[m.mealType];
                  return (
                    <li key={m.mealType} className="flex min-w-0 flex-col items-center gap-1.5">
                      <span
                        className="relative flex h-7 w-7 items-center justify-center rounded-full transition-colors duration-300"
                        style={done ? { background: MEAL_TONE[m.mealType].bar, color: "#fff" } : { background: "#fff", color: "#b5aaa3", boxShadow: "inset 0 0 0 1.5px #ece3dc" }}
                      >
                        <MI size={14} strokeWidth={2.4} aria-hidden />
                        {done && (
                          <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-success text-white ring-2 ring-[#fdf0e6]" aria-hidden>
                            <Check size={8} strokeWidth={4} />
                          </span>
                        )}
                        <span className="sr-only">
                          {MEAL_LABEL[m.mealType]}: {done ? "logged" : "not logged"}
                        </span>
                      </span>
                      <span className="h-2 w-full rounded-full transition-colors duration-300" style={{ background: done ? MEAL_TONE[m.mealType].bar : "#ece3dc" }} aria-hidden />
                    </li>
                  );
                })}
              </ol>
            </div>
          </section>

          {/* ---------- Meals ---------- */}
          <section aria-labelledby="meals-h" className="rise" style={{ ["--i" as string]: 3 }}>
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h2 id="meals-h" className="text-heading font-bold tracking-[-0.02em] text-ink">
                Meals
              </h2>
              <p className="text-ui font-medium text-muted">{loggedCount} of 4 logged</p>
            </div>

            <ul className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
              {day.meals.map((m) => {
                const kcal = m.agg.totals.energyKcal;
                const canRepeat = m.items.length === 0 && yesterdayMeals.some((y) => y.mealType === m.mealType);
                return (
                  <MealCard
                    key={m.mealType}
                    mealType={m.mealType}
                    label={MEAL_LABEL[m.mealType]}
                    href={`/log?meal=${m.mealType}&date=${date}`}
                    isToday={isToday}
                    itemCount={m.items.length}
                    names={m.items.map((i) => i.foodName)}
                    thumbs={m.items.slice(0, 3).map((it) => {
                      const g = it.foodId ? group.get(it.foodId) : undefined;
                      return { id: it.id, name: it.foodName, category: g?.category ?? "", kind: g?.kind };
                    })}
                    kcalText={kcal === null ? "?" : `${isPartial(m.agg.coverage.energyKcal) ? "≥" : ""}${fmt(kcal, "energyKcal")}`}
                    repeat={canRepeat ? repeatMeal.bind(null, { fromDate: yesterday, toDate: date, mealType: m.mealType }) : undefined}
                  />
                );
              })}
            </ul>
          </section>

          {/* ---------- Encouragement → suggestions ---------- */}
          {isToday && (
            <Link
              href={radarHref}
              className="rise relative flex min-h-24 items-center overflow-hidden rounded-[24px] border border-[#f5dccb] bg-[#fdf0e6] transition hover:-translate-y-0.5"
              style={{ ["--i" as string]: 4 }}
            >
              <span className="relative z-10 flex min-w-0 items-center gap-3 py-4 pl-4 pr-[40%] sm:pl-5">
                <span className="well h-11 w-11 bg-white text-cta shadow-sm" aria-hidden>
                  <Lightbulb size={22} strokeWidth={2.2} />
                </span>
                <span className="min-w-0">
                  <span className="block text-ui font-bold text-ink">{cheer.title}</span>
                  <span className="block text-small leading-snug text-muted">{cheer.text}</span>
                </span>
              </span>
              <span className="absolute inset-y-0 right-0 w-[42%]" style={{ maskImage: "linear-gradient(to right, transparent, #000 40%)", WebkitMaskImage: "linear-gradient(to right, transparent, #000 40%)" }} aria-hidden>
                <Image src={cheer.photo} alt="" fill sizes="(min-width: 1024px) 220px, 42vw" className="object-cover" />
              </span>
            </Link>
          )}
        </div>

        <div className="space-y-5">
          {/* ---------- Calorie summary: big ring, bold numbers ---------- */}
          <section aria-labelledby="kcal-h" className="rise card relative overflow-hidden p-5" style={{ ["--i" as string]: 1 }}>
            <span className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-kcal-soft" aria-hidden />
            <span className="pointer-events-none absolute -right-4 top-16 h-16 w-16 rounded-full border-[10px] border-kcal-soft" aria-hidden />
            <div className="relative flex flex-wrap items-center justify-between gap-2">
              <h2 id="kcal-h" className="flex items-center gap-2 text-title font-bold text-ink">
                <span className="well h-8 w-8 bg-kcal text-white" aria-hidden>
                  <Flame size={16} strokeWidth={2.4} />
                </span>
                Calories
              </h2>
              <Link
                href={day.basis === "personalised" || !body.profile ? "/body" : "/goals"}
                className={`tag max-w-full ${day.basis === "personalised" ? "bg-spice-soft text-spice-ink" : "bg-white text-muted ring-1 ring-line"} hover:brightness-95`}
              >
                <Target size={13} strokeWidth={2.6} aria-hidden />
                <span className="truncate">Targets {BASIS_LABEL[day.basis]}</span>
              </Link>
            </div>
            <div className="relative mt-4 flex flex-col items-center gap-5 xs:flex-row">
              <ProgressRing
                value={energyPct}
                size={150}
                stroke={16}
                label={energy !== null && energyTarget ? `${Math.round(energy)} of ${Math.round(energyTarget)} kcal eaten` : "No calories logged yet"}
              >
                <span className="text-[2.125rem] font-extrabold leading-none tracking-[-0.04em] text-ink">{left === null ? "—" : Math.abs(left).toLocaleString("en-IN")}</span>
                <span className={`mt-1 text-caption font-medium leading-tight ${left !== null && left < 0 ? "text-kcal" : "text-muted"}`}>
                  {left !== null && left < 0 ? "kcal over" : "kcal left"}
                </span>
              </ProgressRing>
              <dl className="grid w-full flex-1 grid-cols-2 gap-2 xs:grid-cols-1">
                <div className="col-span-2 xs:col-span-1">
                  <dt className="text-small text-muted">Eaten</dt>
                  <dd className="text-[2.5rem] font-extrabold leading-none tracking-[-0.04em] text-ink tabular-nums">
                    {energy === null ? "?" : `${isPartial(agg.coverage.energyKcal) ? "≥" : ""}${fmt(energy, "energyKcal")}`}
                    <span className="ml-1 text-ui font-semibold tracking-normal text-muted">kcal</span>
                  </dd>
                </div>
                <div className="rounded-2xl bg-bg px-3 py-2">
                  <dt className="text-caption text-muted">Daily target</dt>
                  <dd className="text-lead font-bold text-ink tabular-nums">{energyTarget ? fmt(energyTarget, "energyKcal") : "—"}</dd>
                </div>
                <div className="rounded-2xl bg-kcal-soft px-3 py-2">
                  <dt className="text-caption text-muted">{left !== null && left < 0 ? "Over by" : "Remaining"}</dt>
                  <dd className="text-lead font-bold text-ink tabular-nums">{left === null ? "—" : Math.abs(left).toLocaleString("en-IN")}</dd>
                </div>
              </dl>
            </div>
          </section>

          {/* ---------- Nutrition breakdown: three macro rings + fibre and water bars ---------- */}
          <section aria-labelledby="macro-h" className="rise card p-5" style={{ ["--i" as string]: 2 }}>
            <h2 id="macro-h" className="text-title font-bold text-ink">
              Nutrition breakdown
            </h2>
            <ul className="mt-4 grid grid-cols-3 gap-2">
              {(["proteinG", "carbsG", "fatG"] as NutrientKey[]).map((k) => {
                const v = agg.itemCount ? agg.totals[k] : 0;
                const t = targets[k] ?? null;
                const st = NUTRIENT_STYLE[k];
                const NI = st.icon;
                return (
                  <li key={k} className="flex min-w-0 flex-col items-center rounded-[20px] px-1 pb-3 pt-3" style={{ background: st.tint }}>
                    <ProgressRing value={v !== null && t ? v / t : 0} size={68} stroke={7} color={st.color} track="#ffffff" label={`${st.short}: ${v === null ? "unknown" : fmt(v, k)} of ${t ? fmt(t, k) : "—"} g`}>
                      <NI size={20} strokeWidth={2.3} style={{ color: st.color }} aria-hidden />
                    </ProgressRing>
                    <span className="mt-2 text-caption font-semibold text-ink/80">{st.short}</span>
                    <span className="text-ui font-bold text-ink tabular-nums">
                      {v === null ? "?" : fmt(v, k)}
                      <span className="font-medium text-muted">/{t ? fmt(t, k) : "—"} g</span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <ul className="mt-4 space-y-3">
              {[
                { key: "fibre", label: "Fibre", icon: NUTRIENT_STYLE.fibreG.icon, color: NUTRIENT_STYLE.fibreG.color, tint: NUTRIENT_STYLE.fibreG.tint, value: agg.itemCount ? agg.totals.fibreG : 0, target: targets.fibreG ?? null, text: (v: number | null, t: number | null) => `${v === null ? "?" : fmt(v, "fibreG")}${t ? ` / ${fmt(t, "fibreG")}` : ""} g` },
                { key: "water", label: "Water", icon: Droplets, color: "var(--water)", tint: "var(--water-soft)", value: day.waterTotal, target: day.waterMl, text: () => `${L(day.waterTotal)} / ${L(day.waterMl)} L` },
              ].map((r) => {
                const RI = r.icon;
                const pct = r.value !== null && r.target ? Math.min(100, (r.value / r.target) * 100) : 0;
                return (
                  <li key={r.key} className="flex items-center gap-3">
                    <span className="well h-8 w-8" style={{ background: r.tint, color: r.color }} aria-hidden>
                      <RI size={16} strokeWidth={2.3} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between text-caption">
                        <span className="font-semibold text-ink">{r.label}</span>
                        <span className="font-medium text-muted tabular-nums">{r.text(r.value, r.target)}</span>
                      </div>
                      <div className="mt-1 h-3 overflow-hidden rounded-full p-[2px]" style={{ background: r.tint }} aria-hidden>
                        <div className="bar-fill h-full rounded-full" style={{ width: `${pct}%`, background: r.color }} />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
          {/* ---------- Personalised targets prompt (until body info exists) ---------- */}
          {!body.profile && (
            <section aria-labelledby="personal-h" className="rise flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[24px] bg-accent-night p-5 text-white" style={{ ["--i" as string]: 2 }}>
              <span className="well h-12 w-12 bg-spice text-spice-ink" aria-hidden>
                <Target size={22} strokeWidth={2.2} />
              </span>
              <div className="min-w-0 flex-1 basis-48">
                <h2 id="personal-h" className="text-ui font-semibold">
                  Get targets made for you
                </h2>
                <p className="text-small leading-snug text-on-accent-muted">These are general values. Add your height, weight and goal for your own.</p>
              </div>
              <Link href="/body?setup=1" className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-spice px-4 text-ui font-semibold text-spice-ink hover:brightness-95">
                Personalise <ArrowRight size={16} strokeWidth={2.4} />
              </Link>
            </section>
          )}

          {/* ---------- Next meal ---------- */}
          <section aria-labelledby="next-h" className="rise card overflow-hidden" style={{ ["--i" as string]: 3 }}>
            <div className="relative">
              {plannedNext || topOption ? (
                <FoodThumb
                  category={(plannedNext ?? topOption)!.food.category}
                  kind={(plannedNext ?? topOption)!.food.kind}
                  name={(plannedNext ?? topOption)!.food.name}
                  banner
                />
              ) : (
                <div className="relative h-44 overflow-hidden" aria-hidden>
                  <Image src="/food/sadya.jpg" alt="" fill priority sizes="(min-width: 1024px) 480px, 100vw" className="object-cover" />
                </div>
              )}
              <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1d1424]/70 via-transparent to-[#1d1424]/25" aria-hidden />
              <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-spice px-3 py-1 text-caption font-bold text-spice-ink shadow-md">
                {plannedNext ? "In your plan" : topOption ? "Recommended" : "Next meal"} · {nextLabel}
              </span>
              {topOption && (
                <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-caption font-bold text-ink shadow-md">
                  Score {Math.round(topOption.score * 100)}
                </span>
              )}
            </div>
            <div className="p-5">
              {plannedNext ? (
                <>
                  <div className="flex items-center gap-4">
                    <div className="min-w-0">
                      <h2 id="next-h" className="text-title font-semibold leading-snug">
                        {plannedNext.food.name}
                      </h2>
                      <p className="text-small text-muted">{plannedNext.servingLabel} · in your plan, counts once you eat it</p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <ActionButton action={logPlannedSuggestion.bind(null, plannedNext.id)} className="btn-primary flex-1" pendingLabel="Logging…">
                      I ate this
                    </ActionButton>
                    <Link href={radarHref} className="btn-secondary">
                      Other options
                    </Link>
                  </div>
                </>
              ) : topOption ? (
                <>
                  <div className="flex items-center gap-4">
                    <div className="min-w-0">
                      <h2 id="next-h" className="text-title font-semibold leading-snug">
                        {topOption.food.name}
                      </h2>
                      <p className="text-small text-muted">
                        {topOption.servingLabel}
                        {topOption.food.prepMinutes !== null ? ` · ${topOption.food.prepMinutes} min` : ""}
                      </p>
                    </div>
                  </div>
                  {topWhy && <p className="mt-3 text-ui leading-snug text-muted">{topWhy}</p>}
                  <Link href={radarHref} className="btn-primary mt-4 w-full">
                    See suggestion <ArrowRight size={17} strokeWidth={2.4} />
                  </Link>
                </>
              ) : (
                <>
                  <h2 id="next-h" className="text-title font-semibold">
                    What&apos;s for {nextLabel.toLowerCase()}?
                  </h2>
                  <p className="mt-1 text-ui leading-snug text-muted">
                    {left !== null && left <= 150 && agg.itemCount > 0
                      ? "You've reached today's energy target. Get lighter, fibre-rich ideas."
                      : below.length
                        ? `Get options that add ${below.map((g) => NUTRIENT_META[g.key].label.toLowerCase()).join(" and ")}, based on today's log.`
                        : "Get a suggestion that fits what you've eaten today and your diet."}
                  </p>
                  <Link href={radarHref} className="btn-primary mt-4 w-full">
                    Suggest {nextLabel.toLowerCase()} <ArrowRight size={17} strokeWidth={2.4} />
                  </Link>
                </>
              )}
            </div>
          </section>

          {/* ---------- Water: the card fills like a glass ---------- */}
          <section aria-labelledby="water-h" className="rise card relative min-h-[11rem] overflow-hidden p-5" style={{ ["--i" as string]: 4 }}>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 transition-[height] duration-700" style={{ height: `${Math.max(waterPct, 8)}%` }} aria-hidden>
              <svg className="wave-drift absolute -top-3 left-0 h-4 w-[200%]" viewBox="0 0 400 16" preserveAspectRatio="none">
                <path d="M0 8 Q 25 0 50 8 T 100 8 T 150 8 T 200 8 T 250 8 T 300 8 T 350 8 T 400 8 V16 H0 Z" fill="#d6e8fd" />
              </svg>
              <span className="absolute inset-0 bg-[#d6e8fd]" />
            </div>
            <div className="relative flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 id="water-h" className="flex items-center gap-1.5 text-ui font-semibold text-water-ink">
                  <Droplets size={17} strokeWidth={2.3} aria-hidden /> Water
                </h2>
                <p className="mt-1 text-[2.25rem] font-extrabold leading-none tracking-[-0.04em] text-ink tabular-nums">
                  {L(day.waterTotal)}
                  <span className="ml-1 text-ui font-semibold tracking-normal text-muted">/ {L(day.waterMl)} L</span>
                </p>
                <p className="mt-1 text-small font-medium text-water-ink">{Math.round(waterPct)}% of today&apos;s goal</p>
              </div>
              <ActionButton
                action={addWater.bind(null, { date, ml: 250 })}
                className="inline-flex min-h-11 items-center gap-1 rounded-full bg-water px-4 text-small font-bold text-white shadow-[0_8px_16px_-8px_rgb(58_142_240/0.8)] transition hover:brightness-105 active:scale-95"
                pendingLabel="Adding…"
                ariaLabel="Add a 250 ml glass of water"
              >
                <Plus size={16} strokeWidth={2.8} /> 250 ml
              </ActionButton>
            </div>
            <Link href={`/water?date=${date}`} className="relative mt-5 inline-flex items-center gap-1 rounded-full bg-white/80 px-3 py-1.5 text-small font-semibold text-water-ink backdrop-blur hover:bg-white">
              Water tracker <ArrowRight size={14} strokeWidth={2.4} />
            </Link>
          </section>

          {/* ---------- Weight: a scale ruler ---------- */}
          {body.profile && body.weightKg !== null && (
            <Link
              href="/weight"
              className="rise tap relative block overflow-hidden rounded-[22px] border border-[#f6dfa0] p-5 pb-8 shadow-card"
              style={{ background: "linear-gradient(135deg, #fff6dc 0%, #fffbf0 100%)", ["--i" as string]: 5 }}
            >
              <span className="deco-ticks pointer-events-none absolute inset-x-0 bottom-0 h-4 text-[#e9c46a]/60" aria-hidden />
              <span className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-ui font-semibold text-spice-ink">
                    <Scale size={17} strokeWidth={2.3} aria-hidden /> Weight
                  </span>
                  {body.plan && body.plan.remainingKg !== 0 ? (
                    <span className="mt-1 block text-[2rem] font-extrabold leading-none tracking-[-0.04em] text-ink tabular-nums">
                      {Math.abs(body.plan.remainingKg)}
                      <span className="ml-1 text-ui font-semibold tracking-normal text-muted">kg to {body.plan.remainingKg > 0 ? "lose" : "gain"}</span>
                    </span>
                  ) : (
                    <span className="mt-1 block text-heading font-extrabold text-success">At your goal</span>
                  )}
                </span>
                <span className="shrink-0 rounded-2xl bg-white/80 px-3 py-2 text-right shadow-sm">
                  <span className="block text-lead font-bold leading-tight text-ink tabular-nums">{body.weightKg} kg</span>
                  <span className="block text-caption text-muted">goal {body.profile.goalWeightKg} kg</span>
                </span>
              </span>
            </Link>
          )}

          {/* ---------- Day summary: a note with round nutrient badges ---------- */}
          <section aria-labelledby="sum-h" className="rise card relative overflow-hidden p-5 pl-6" style={{ ["--i" as string]: 6 }}>
            <span className="absolute inset-y-5 left-0 w-1.5 rounded-r-full bg-accent" aria-hidden />
            <SectionHead
              id="sum-h"
              action={
                <Link href={`/radar?date=${date}`} className="inline-flex items-center gap-1 hover:underline">
                  Gap Radar <ArrowRight size={15} strokeWidth={2.4} />
                </Link>
              }
            >
              {isToday ? "Today's summary" : "Day summary"}
            </SectionHead>
            <p className="text-ui leading-snug text-ink">{summary}</p>
            <ul className="mt-4 flex justify-around gap-2 text-center">
              {(["fibreG", "ironMg", "calciumMg"] as NutrientKey[]).map((k) => {
                const v = agg.totals[k];
                const cov = agg.coverage[k];
                const shown = agg.itemCount > 0 && v !== null && cov.known / Math.max(cov.total, 1) >= 0.75;
                const NI = NUTRIENT_STYLE[k].icon;
                return (
                  <li key={k} className="flex min-w-0 flex-col items-center">
                    <span className="relative flex h-16 w-16 items-center justify-center rounded-full" style={{ background: NUTRIENT_STYLE[k].tint, boxShadow: `inset 0 0 0 3px ${NUTRIENT_STYLE[k].color}22` }}>
                      <b className="text-ui font-bold text-ink tabular-nums">{agg.itemCount === 0 ? "—" : shown ? `${isPartial(cov) ? "≥" : ""}${fmt(v as number, k)}` : "?"}</b>
                      <span className="absolute -right-0.5 -top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-sm" style={{ color: NUTRIENT_STYLE[k].color }} aria-hidden>
                        <NI size={13} strokeWidth={2.4} />
                      </span>
                    </span>
                    <span className="mt-1.5 text-micro text-muted">
                      {NUTRIENT_META[k].label} ({NUTRIENT_META[k].unit})
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="hint mt-3">“?” means too few logged items have data. Unknown is not zero.</p>
          </section>
          {/* ---------- Planned, other meals ---------- */}
          {planned.filter((p) => p !== plannedNext).length > 0 && (
            <section aria-labelledby="plan-h" className="card p-5">
              <SectionHead id="plan-h">Planned, not yet eaten</SectionHead>
              <ul className="divide-y divide-line">
                {planned
                  .filter((p) => p !== plannedNext)
                  .map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                      <FoodThumb category={p.food.category} kind={p.food.kind} name={p.food.name} size={44} rounded="rounded-xl" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{p.food.name}</p>
                        <p className="text-small text-muted">
                          {MEAL_LABEL[p.mealType as MealType]} · {p.servingLabel}
                        </p>
                      </div>
                      <ActionButton action={logPlannedSuggestion.bind(null, p.id)} className="btn-primary min-h-9 px-3.5 text-sm" pendingLabel="Logging…">
                        I ate this
                      </ActionButton>
                      <ActionButton action={removePlanned.bind(null, p.id)} className="btn-ghost" ariaLabel={`Remove ${p.food.name} from plan`}>
                        Remove
                      </ActionButton>
                    </li>
                  ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      <p className="text-caption leading-snug text-muted">{SAFETY_NOTICE}</p>
    </div>
  );
}
