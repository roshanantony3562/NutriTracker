import { Activity, BellRing, Droplet, Scale, Target, Trash2, UserRound } from "lucide-react";
import Link from "next/link";
import { switchToPersonalWater } from "@/app/actions/body";
import { deleteWater } from "@/app/actions/water";
import { ActionButton } from "@/components/ActionButton";
import { FollowScroll } from "@/components/FollowScroll";
import { DateSwitcher, EmptyState, PageHeader } from "@/components/ui";
import { HydrationHero } from "@/components/water/HydrationHero";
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
  /* The goal card is level with a short entry list; beside a long one it keeps its size and stays in view. */
  const GoalColumn = logs.length > 4 ? FollowScroll : "div";
  const plan = body.plan;
  const ml = (v: number) => v.toLocaleString("en-IN");
  const total = logs.reduce((s, l) => s + l.ml, 0);
  const pct = t.waterMl ? total / t.waterMl : 0;
  const time = new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: APP_TZ });
  const L = (ml: number) => (ml / 1000).toLocaleString("en-IN", { maximumFractionDigits: 2 });

  return (
    <div className="space-y-6">
      <PageHeader title="Water Tracker">
        <div className="flex justify-center md:justify-start">
          <DateSwitcher date={date} basePath="/water" marked={waterDays.map((d) => d.date)} />
        </div>
      </PageHeader>

      <HydrationHero figure={body.profile?.sex === "female" ? "female" : "male"} date={date} totalMl={total} goalMl={t.waterMl} pct={pct} status={cheer(pct)} glassMl={GLASS_ML}>
        <WaterQuickAdd date={date} custom />
      </HydrationHero>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* ---------- Your water goal: where the number comes from ---------- */}
        <GoalColumn className="grid">
          <section aria-labelledby="goal-h" className="rise card relative overflow-hidden p-5 lg:p-6" style={{ ["--i" as string]: 1 }}>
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
            <div className="relative mt-4 space-y-3 border-t border-line pt-4">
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
        </GoalColumn>

        {/* ---------- Entries: a timeline of sips ---------- */}
        <section aria-labelledby="entries" className="rise card p-5" style={{ ["--i" as string]: 3 }}>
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
  );
}
