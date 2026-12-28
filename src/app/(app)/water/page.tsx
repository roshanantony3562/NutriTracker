import { Activity, BellRing, Droplet, GlassWater, Scale, Target, Trash2, UserRound } from "lucide-react";
import Link from "next/link";
import { switchToPersonalWater } from "@/app/actions/body";
import { deleteWater } from "@/app/actions/water";
import { ActionButton } from "@/components/ActionButton";
import { DateSwitcher, EmptyState, PageHeader } from "@/components/ui";
import { WaterQuickAdd } from "@/components/WaterQuickAdd";
import { requireUser } from "@/lib/auth";
import { getBodyState } from "@/lib/body";
import { getTargets } from "@/lib/data";
import { ACTIVITY, WATER_LIMITS, WATER_ML_PER_KG } from "@/lib/nutrition/personal";
import { WATER_BASIS_LABEL } from "@/lib/nutrition/waterGoal";
import { addDays, APP_TZ, resolveDate, todayIso } from "@/lib/dates";
import { prisma } from "@/lib/db";

const GLASS_ML = 250;

function cheer(pct: number) {
  if (pct >= 1) return "Goal reached for the day";
  if (pct >= 0.5) return "Great! Keep going";
  if (pct > 0) return "Good start";
  return "No water logged yet";
}

export default async function WaterPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const user = await requireUser();
  const date = resolveDate((await searchParams).date);
  const [logs, t, body, waterDays] = await Promise.all([
    prisma.hydrationLog.findMany({ where: { userId: user.id, date }, orderBy: { createdAt: "asc" } }),
    getTargets(user.id),
    getBodyState(user.id),
    prisma.hydrationLog.findMany({ where: { userId: user.id, date: { gte: addDays(todayIso(), -400) } }, select: { date: true }, distinct: ["date"] }),
  ]);
  const plan = body.plan;
  const ml = (v: number) => v.toLocaleString("en-IN");
  const total = logs.reduce((s, l) => s + l.ml, 0);
  const pct = t.waterMl ? total / t.waterMl : 0;
  const goalGlasses = Math.max(1, Math.round(t.waterMl / GLASS_ML));
  const fullGlasses = Math.floor(total / GLASS_ML);
  const glasses = Math.max(goalGlasses, Math.ceil(total / GLASS_ML));
  const time = new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: APP_TZ });
  const L = (ml: number) => (ml / 1000).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const fill = Math.min(1, pct);
  const leftMl = Math.max(0, t.waterMl - total);

  return (
    <div className="space-y-6">
      <PageHeader title="Water Tracker">
        <div className="flex justify-center md:justify-start">
          <DateSwitcher date={date} basePath="/water" marked={waterDays.map((d) => d.date)} />
        </div>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-2 2xl:grid-cols-[1fr_2fr]">
        {/* ---------- Hero: a glass that fills up ---------- */}
        <section
          aria-labelledby="today"
          className="rise relative flex flex-col justify-center overflow-hidden rounded-[26px] border border-[#cfe3fb] px-5 py-7 shadow-card"
          style={{ background: "linear-gradient(165deg, #e6f2ff 0%, #f5faff 55%, #ffffff 100%)" }}
        >
          <h2 id="today" className="sr-only">
            Water so far
          </h2>
          {/* bubbles */}
          <span className="pointer-events-none absolute -left-10 -top-12 h-40 w-40 rounded-full bg-white/70" aria-hidden />
          <span className="pointer-events-none absolute right-8 top-6 h-5 w-5 rounded-full border-2 border-water/25" aria-hidden />
          <span className="pointer-events-none absolute right-16 top-16 h-2.5 w-2.5 rounded-full bg-water/25" aria-hidden />
          <span className="pointer-events-none absolute -bottom-16 -right-10 h-44 w-44 rounded-full bg-[#d6e8fd]/70" aria-hidden />

          <div className="relative flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:justify-center sm:gap-10">
            {/* glass */}
            <div
              role="img"
              aria-label={`${L(total)} of ${L(t.waterMl)} litres`}
              className="relative h-60 w-40 shrink-0 overflow-hidden rounded-b-[48px] rounded-t-[14px] border-[5px] border-white bg-white/60 shadow-[0_22px_40px_-22px_rgb(58_142_240/0.7),inset_0_0_0_1px_rgb(58_142_240/0.18)]"
            >
              <div className="absolute inset-x-0 bottom-0 transition-[height] duration-700" style={{ height: `${Math.max(fill * 100, total > 0 ? 6 : 0)}%` }}>
                <svg className="wave-drift absolute -top-3 left-0 h-4 w-[200%]" viewBox="0 0 400 16" preserveAspectRatio="none" aria-hidden>
                  <path d="M0 8 Q 25 0 50 8 T 100 8 T 150 8 T 200 8 T 250 8 T 300 8 T 350 8 T 400 8 V16 H0 Z" fill="#7cbcff" />
                </svg>
                <span className="absolute inset-0" style={{ background: "linear-gradient(180deg, #7cbcff 0%, #3a8ef0 100%)" }} />
                <span className="absolute bottom-6 left-6 h-3 w-3 rounded-full bg-white/40" />
                <span className="absolute bottom-14 right-8 h-2 w-2 rounded-full bg-white/40" />
              </div>
              {/* goal ticks on the glass */}
              {[0.25, 0.5, 0.75].map((m) => (
                <span key={m} className="absolute right-0 h-[2px] w-4 rounded-l-full bg-water/30" style={{ bottom: `${m * 100}%` }} aria-hidden />
              ))}
              <span className="absolute inset-y-4 left-3 w-2 rounded-full bg-white/50" aria-hidden />
              <span className={`absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-[1.75rem] font-extrabold tracking-[-0.03em] ${fill >= 0.55 ? "text-white" : "text-water-ink"}`} aria-hidden>
                {Math.round(pct * 100)}%
              </span>
            </div>

            <div className="flex flex-col items-center text-center sm:items-start sm:text-left">
              <span className="text-small font-semibold uppercase tracking-[0.12em] text-water-ink">{date === todayIso() ? "Today" : "This day"}</span>
              <p className="mt-1 text-[3rem] font-extrabold leading-none tracking-[-0.04em] text-ink tabular-nums">
                {L(total)}
                <span className="ml-1 text-heading font-semibold tracking-normal text-muted">/ {L(t.waterMl)} L</span>
              </p>
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-water px-4 py-1.5 text-small font-semibold text-white shadow-[0_8px_16px_-8px_rgb(58_142_240/0.8)]">
                {cheer(pct)} <Droplet size={14} strokeWidth={2.4} className="fill-white/40" aria-hidden />
              </p>
              {leftMl > 0 && <p className="mt-2 text-small text-muted">{L(leftMl)} L to go</p>}
            </div>
          </div>

          <div className="relative mt-7 rounded-[20px] bg-white/80 px-4 py-3 backdrop-blur">
            <ul className="flex flex-wrap justify-center gap-1.5" aria-label={`${fullGlasses} of ${goalGlasses} glasses of ${GLASS_ML} ml`}>
              {Array.from({ length: glasses }, (_, i) => (
                <li
                  key={i}
                  aria-hidden
                  className={`flex h-9 w-9 items-center justify-center rounded-full ${i < fullGlasses ? "bg-water text-white" : "bg-water-soft text-water/45"}`}
                >
                  <GlassWater size={18} strokeWidth={2} className={i < fullGlasses ? "fill-white/25" : "fill-none"} />
                </li>
              ))}
            </ul>
            <p className="mt-2 text-center text-caption text-muted">
              {fullGlasses} of {goalGlasses} glasses · one glass is {GLASS_ML} ml
            </p>
          </div>
        </section>

        <div className="space-y-6 2xl:grid 2xl:grid-cols-2 2xl:grid-rows-[auto_1fr] 2xl:items-start 2xl:gap-6 2xl:space-y-0">
          {/* ---------- Your water goal: where the number comes from ---------- */}
          <section aria-labelledby="goal-h" className="rise card relative overflow-hidden p-5" style={{ ["--i" as string]: 1 }}>
            <span className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-water-soft" aria-hidden />
            <div className="relative flex flex-wrap items-center justify-between gap-2">
              <h2 id="goal-h" className="flex items-center gap-2.5 text-title font-bold text-ink">
                <span className="well h-9 w-9 bg-water-soft text-water" aria-hidden>
                  <Target size={18} strokeWidth={2.3} />
                </span>
                Your water goal
              </h2>
              <span className={`tag ${t.waterBasis === "personalised" ? "bg-water text-white" : "bg-white text-muted ring-1 ring-line"}`}>
                {WATER_BASIS_LABEL[t.waterBasis]}
              </span>
            </div>

            {t.waterBasis === "personalised" && plan?.status === "ok" && body.weightKg !== null && body.profile ? (
              <>
                <p className="relative mt-3 text-small text-muted">Worked out from your weight and activity level:</p>
                <ol className="relative mt-3 grid grid-cols-1 gap-2 xs:grid-cols-3">
                  <li className="flex items-center gap-2.5 rounded-2xl bg-bg px-3 py-2.5 xs:flex-col xs:items-start xs:gap-1">
                    <Scale size={17} strokeWidth={2.2} className="shrink-0 text-water" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-caption text-muted">{body.weightKg} kg × {WATER_ML_PER_KG} ml</span>
                      <b className="text-ui font-bold text-ink tabular-nums">{ml(plan.water.baseMl)} ml</b>
                    </span>
                  </li>
                  <li className="flex items-center gap-2.5 rounded-2xl bg-bg px-3 py-2.5 xs:flex-col xs:items-start xs:gap-1">
                    <Activity size={17} strokeWidth={2.2} className="shrink-0 text-water" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-caption text-muted">{ACTIVITY[body.profile.activityLevel as keyof typeof ACTIVITY]?.label ?? "Activity"}</span>
                      <b className="text-ui font-bold text-ink tabular-nums">+ {ml(plan.water.activityMl)} ml</b>
                    </span>
                  </li>
                  <li className="flex items-center gap-2.5 rounded-2xl bg-water px-3 py-2.5 text-white xs:flex-col xs:items-start xs:gap-1">
                    <Droplet size={17} strokeWidth={2.2} className="shrink-0 fill-white/30" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-caption text-white/85">Daily goal</span>
                      <b className="text-ui font-bold tabular-nums">{L(plan.water.ml)} L</b>
                    </span>
                  </li>
                </ol>
                <p className="hint relative mt-3">
                  {plan.water.limited === "min"
                    ? `Raised to the ${L(WATER_LIMITS.min)} L minimum. `
                    : plan.water.limited === "max"
                      ? `Capped at ${L(WATER_LIMITS.max)} L. `
                      : "Rounded to the nearest 50 ml. "}
                  It updates when you log a new weight or change your activity level. It includes all drinks; hot days and exercise may call for more.{" "}
                  <Link href="/body" className="font-semibold text-accent hover:underline">
                    Edit body details
                  </Link>
                </p>
              </>
            ) : plan?.status === "ok" ? (
              <div className="relative mt-3 space-y-3">
                <p className="text-ui leading-snug text-ink">
                  Your goal is {L(t.waterMl)} L ({WATER_BASIS_LABEL[t.waterBasis]}). Based on your weight ({body.weightKg} kg) and activity, a goal made for you would be{" "}
                  <b className="font-bold text-water-ink">{L(plan.water.ml)} L</b> a day.
                </p>
                <ActionButton action={switchToPersonalWater} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-water px-5 text-small font-bold text-white shadow-[0_8px_16px_-8px_rgb(58_142_240/0.8)] hover:brightness-105" pendingLabel="Saving…">
                  Use {L(plan.water.ml)} L
                </ActionButton>
              </div>
            ) : plan ? (
              <p className="relative mt-3 text-ui leading-snug text-ink">
                We don&apos;t set a personal water goal for your profile, because some health conditions come with fluid limits. Please ask your doctor or a registered dietitian how much is right for you, then{" "}
                <Link href="/settings/water" className="font-semibold text-accent hover:underline">
                  set it here
                </Link>
                .
              </p>
            ) : (
              <div className="relative mt-3 flex flex-wrap items-center gap-3">
                <p className="min-w-0 flex-1 text-ui leading-snug text-ink">
                  {L(t.waterMl)} L is a general value. Add your weight and activity level to get a goal that fits you.
                </p>
                <Link href="/body" className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-water px-5 text-small font-bold text-white hover:brightness-105">
                  <UserRound size={15} strokeWidth={2.4} aria-hidden /> Personalise
                </Link>
              </div>
            )}
          </section>

          {/* ---------- Add water ---------- */}
          <section aria-labelledby="add" className="rise card overflow-hidden" style={{ ["--i" as string]: 2 }}>
            <div className="relative flex items-center gap-3 overflow-hidden px-5 py-4" style={{ background: "linear-gradient(120deg, #3a8ef0 0%, #5aa6ff 100%)" }}>
              <span className="pointer-events-none absolute -right-6 -top-10 h-28 w-28 rounded-full bg-white/15" aria-hidden />
              <span className="pointer-events-none absolute right-16 top-8 h-6 w-6 rounded-full border-2 border-white/30" aria-hidden />
              <span className="well relative h-10 w-10 bg-white text-water" aria-hidden>
                <Droplet size={19} strokeWidth={2.3} className="fill-water/20" />
              </span>
              <h2 id="add" className="relative text-title font-bold text-white">
                Add Water
              </h2>
            </div>
            <div className="space-y-4 p-5">
              <WaterQuickAdd date={date} custom />
              <div className="flex flex-wrap gap-2">
                <Link href="/goals" className="inline-flex items-center gap-1.5 rounded-full bg-water-soft px-3 py-1.5 text-small font-semibold text-water-ink hover:brightness-95">
                  <Target size={14} strokeWidth={2.4} aria-hidden /> Change your goal
                </Link>
                <Link href="/settings/notifications" className="inline-flex items-center gap-1.5 rounded-full bg-water-soft px-3 py-1.5 text-small font-semibold text-water-ink hover:brightness-95">
                  <BellRing size={14} strokeWidth={2.4} aria-hidden /> Reminders
                </Link>
              </div>
              <p className="hint">Your goal is yours to set; there&apos;s no single right amount for everyone. Needs vary with climate, activity and health.</p>
            </div>
          </section>

          {/* ---------- Entries: a timeline of sips ---------- */}
          <section aria-labelledby="entries" className="rise card p-5 2xl:col-start-2 2xl:row-span-2 2xl:row-start-1" style={{ ["--i" as string]: 3 }}>
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h2 id="entries" className="text-title font-bold text-ink">
                Entries
              </h2>
              {logs.length > 0 && (
                <span className="rounded-full bg-water-soft px-2.5 py-0.5 text-caption font-semibold text-water-ink">
                  {logs.length} {logs.length === 1 ? "entry" : "entries"}
                </span>
              )}
            </div>
            {logs.length === 0 ? (
              <EmptyState title="No water logged for this day" />
            ) : (
              <ol className="relative">
                <span className="absolute bottom-5 left-[17px] top-5 w-[2px] rounded-full bg-water-soft" aria-hidden />
                {logs.map((l) => (
                  <li key={l.id} className="relative flex items-center gap-3 py-2">
                    <span className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-water text-white ring-4 ring-surface" aria-hidden>
                      <Droplet size={16} strokeWidth={2.3} className="fill-white/30" />
                    </span>
                    <span className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-2xl bg-bg px-3 py-2">
                      <b className="font-bold text-ink tabular-nums">{l.ml} ml</b>
                      <span className="text-small text-muted tabular-nums">{time.format(l.createdAt)}</span>
                    </span>
                    <ActionButton action={deleteWater.bind(null, l.id)} className="btn-ghost shrink-0 px-2.5 text-danger hover:bg-danger-soft" ariaLabel={`Delete ${l.ml} ml entry`}>
                      <Trash2 size={16} strokeWidth={2.2} /> <span className="hidden sm:inline">Delete</span>
                    </ActionButton>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
