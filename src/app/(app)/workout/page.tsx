import { ArrowRight, ChevronRight, Flame, Info, Settings2, ShieldAlert, TrendingUp, Trophy } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FollowScroll } from "@/components/FollowScroll";
import { DumbbellGlyph } from "@/components/LandingGlyphs";
import { PageHeader, SectionHead } from "@/components/ui";
import { TodayWorkout } from "@/components/workout/TodayWorkout";
import { BedGlyph, MedalGlyph, MissedGlyph } from "@/components/workout/WeekGlyphs";
import { requireUser } from "@/lib/auth";
import { addDays, formatDay, shortWeekday, todayIso } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { weekStartOf } from "@/lib/workout/engine";
import { WEEKDAYS } from "@/lib/workout/custom";
import { ensureCurrentWeek, getCustomDays, getDemoCharacter, getFollowing, getPlanExplanation, getSessionByDate, getSessionsLite, getWorkoutProfile } from "@/lib/workout/data";
import { type SessionLite, isWorkoutDone, streaks, summarise } from "@/lib/workout/stats";
import { FITNESS_GOAL_LABEL } from "@/lib/workout/types";

export const metadata = { title: "Workout · Vital" };

export default async function WorkoutPage() {
  const user = await requireUser();
  const profile = await getWorkoutProfile(user.id);
  if (!profile) redirect("/workout/profile?setup=1");
  await ensureCurrentWeek(user.id);

  const today = todayIso();
  const weekStart = weekStartOf(today);
  const weekEnd = addDays(weekStart, 6);
  const [session, history, why, body, character, following, custom] = await Promise.all([
    getSessionByDate(user.id, today),
    getSessionsLite(user.id, addDays(today, -400), weekEnd),
    getPlanExplanation(user.id),
    prisma.bodyProfile.findUnique({ where: { userId: user.id }, select: { id: true } }),
    getDemoCharacter(user.id),
    getFollowing(user.id),
    getCustomDays(user.id),
  ]);
  const byDate = new Map(history.map((s) => [s.date, s]));
  const { current, longest } = streaks(history, today);
  const week = summarise(history, weekStart, weekEnd, today);
  const plannedThisWeek = history.filter((s) => s.date >= weekStart && s.date <= weekEnd && s.kind === "workout").length;
  const month = summarise(history, addDays(today, -29), today, today);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Workout"
        sub={following?.now ? `${following.program.name}, week ${following.now.week} of ${following.program.weeks}, fitted to your profile.` : `Your ${FITNESS_GOAL_LABEL[profile.fitnessGoal].toLowerCase()} plan, built from your profile and adjusted as it changes.`}
        action={
          <Link href="/workout/profile" aria-label="Workout preferences" className="flex h-11 w-11 items-center justify-center rounded-full text-accent-deep hover:bg-accent-soft md:h-auto md:w-auto md:gap-1.5 md:px-3 md:py-2 md:text-ui md:font-semibold">
            <Settings2 size={20} strokeWidth={2.2} aria-hidden />
            <span className="hidden md:inline">Preferences</span>
          </Link>
        }
      />

      {why.cautions.map((c) => (
        <p key={c} className="flex items-start gap-2.5 rounded-2xl bg-warn-soft px-4 py-3 text-ui leading-snug text-warn">
          <ShieldAlert size={19} strokeWidth={2.2} className="mt-0.5 shrink-0" aria-hidden />
          <span>{c}</span>
        </p>
      ))}

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr] 2xl:grid-cols-[1.7fr_1fr] lg:items-start">
        <div className="space-y-6">
          {session ? (
            <TodayWorkout session={session} dateLabel={formatDay(today)} character={character} />
          ) : (
            <div className="card p-6 text-center text-ui text-muted">Your plan is being prepared. Refresh in a moment.</div>
          )}
        </div>

        <FollowScroll className="space-y-5">
          {/* ---------- This week ---------- */}
          <section aria-labelledby="week-h" className="card p-5">
            <SectionHead id="week-h" action={<Link href="/workout/history">History →</Link>}>
              This week
            </SectionHead>
            <ol className="grid grid-cols-7 gap-1" aria-label="Workout days this week">
              {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((d) => (
                <DayDot key={d} date={d} today={today} s={byDate.get(d)} />
              ))}
            </ol>
            <div className="mt-4 rounded-2xl bg-bg p-3.5">
              <p className="flex items-baseline justify-between gap-2 text-ui">
                <span className="font-semibold text-ink">
                  {week.completed} of {plannedThisWeek} workouts done
                </span>
                <span className="text-small text-muted">{plannedThisWeek ? Math.round((week.completed / plannedThisWeek) * 100) : 0}%</span>
              </p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" aria-hidden>
                <div className="bar-fill h-full rounded-full bg-cta" style={{ width: `${plannedThisWeek ? (week.completed / plannedThisWeek) * 100 : 0}%` }} />
              </div>
              <p className="mt-2 text-small text-muted">
                {week.activeMinutes} min active · {week.exercisesDone} exercises · ≈{week.kcal} kcal <span className="whitespace-nowrap">(estimate)</span>
              </p>
            </div>
            <Link href="/workout/customize" className="btn-secondary mt-4 w-full">
              Customize my plan
            </Link>
            {custom.length > 0 && <p className="mt-2 text-small leading-snug text-muted">Set by you: {custom.map((c) => WEEKDAYS[c.weekday]).join(", ")}</p>}
          </section>

          {/* ---------- Program ---------- */}
          <section aria-labelledby="program-h" className="card p-5">
            <SectionHead id="program-h" action={<Link href="/workout/programs">{following?.now ? "Change →" : "See all →"}</Link>}>
              {following?.now ? following.program.name : "Workout programs"}
            </SectionHead>
            {following?.now ? (
              <>
                <p className="text-ui leading-snug text-ink">
                  Week {following.now.week} of {following.program.weeks}: <b className="font-semibold">{following.now.block.name}</b>
                </p>
                <ol className="mt-3 flex gap-1" aria-hidden>
                  {Array.from({ length: following.program.weeks }, (_, i) => (
                    <li key={i} className={`h-2 flex-1 rounded-full ${i + 1 < following.now!.week ? "bg-accent" : i + 1 === following.now!.week ? "bg-cta" : "bg-line"}`} />
                  ))}
                </ol>
              </>
            ) : (
              <p className="text-ui leading-snug text-muted">
                {following ? `You finished ${following.program.name}. ` : ""}Follow a 4 to 8 week plan for strength, muscle, fat loss, core or low impact, or keep your automatic plan.
              </p>
            )}
          </section>

          {/* ---------- Streaks ---------- */}
          <section aria-label="Streaks and consistency" className="grid grid-cols-3 gap-2.5">
            <StatTile icon={Flame} tone="spice" value={`${current}`} unit={current === 1 ? "day" : "days"} label="Current streak" />
            <StatTile icon={Trophy} tone="accent" value={`${longest}`} unit={longest === 1 ? "day" : "days"} label="Longest streak" />
            <StatTile icon={TrendingUp} tone="success" value={`${month.consistency}%`} label="30-day consistency" />
          </section>
          <p className="-mt-2 px-1 text-caption leading-snug text-muted">A day counts when you finish its workout with at least half the exercises done. Rest days never break a streak.</p>

          {/* ---------- Why this plan ---------- */}
          <section aria-labelledby="why-h" className="card p-5">
            <SectionHead id="why-h">Why this plan</SectionHead>
            <ul className="space-y-2">
              {why.notes.map((n) => (
                <li key={n} className="flex gap-2.5 text-ui leading-snug text-ink">
                  <Info size={16} strokeWidth={2.3} className="mt-0.5 shrink-0 text-accent" aria-hidden />
                  <span>{n}</span>
                </li>
              ))}
            </ul>
            {!body && (
              <Link href="/body?setup=1" className="aside mt-4 flex items-center justify-between gap-3 font-semibold text-accent-deep hover:underline">
                Add your age, height and weight for a more personal plan <ArrowRight size={16} strokeWidth={2.4} aria-hidden />
              </Link>
            )}
            <Link href="/workout/profile" className="mt-4 inline-flex items-center gap-1 text-small font-semibold text-accent hover:underline">
              Change goal, time, equipment or limitations <ChevronRight size={15} strokeWidth={2.4} aria-hidden />
            </Link>
          </section>

          <p className="px-1 text-caption leading-snug text-muted">
            General fitness guidance, not medical advice. Calorie figures are estimates from exercise type, time and body weight. Stop any exercise that causes pain, dizziness or chest discomfort.
          </p>
        </FollowScroll>
      </div>
    </div>
  );
}

function DayDot({ date, today, s }: { date: string; today: string; s?: SessionLite }) {
  const isToday = date === today;
  const past = date < today;
  let state: "done" | "partial" | "missed" | "rest" | "upcoming" | "none" = "none";
  if (s?.kind === "rest") state = "rest";
  else if (s && isWorkoutDone(s)) state = "done";
  else if (s && (s.done > 0 || s.status !== "planned")) state = "partial";
  else if (s && past) state = "missed";
  else if (s) state = "upcoming";
  const label = { done: "workout done", partial: "workout started", missed: "workout missed", rest: "rest day", upcoming: "workout planned", none: "no plan" }[state];
  // Drawn glyphs without a circle round them; only a day with something done gets a tint, and today a ring.
  const look = {
    done: { tile: "bg-success-soft text-success", glyph: <MedalGlyph className="h-7 w-7" detail="var(--spice)" /> },
    partial: { tile: "bg-spice-soft text-spice-ink", glyph: <DumbbellGlyph className="h-7 w-7" detail="var(--cta)" /> },
    missed: { tile: "text-muted/60", glyph: <MissedGlyph className="h-6 w-6" detail="var(--danger)" /> },
    rest: { tile: "text-[#1b5a96]", glyph: <BedGlyph className="h-7 w-7" detail="#8fc1ec" /> },
    upcoming: { tile: "text-accent-deep", glyph: <DumbbellGlyph className="h-7 w-7" /> },
    none: { tile: "text-line-strong", glyph: <span className="h-1 w-3 rounded-full bg-current" aria-hidden /> },
  }[state];
  return (
    <li className="flex flex-col items-center gap-1.5">
      <span className={`text-micro font-semibold ${isToday ? "text-cta" : "text-muted"}`}>{shortWeekday(date).slice(0, 2)}</span>
      <span className={`flex h-10 w-full max-w-11 items-center justify-center rounded-xl ${look.tile} ${isToday ? "ring-2 ring-cta" : ""}`} title={label}>
        {look.glyph}
        <span className="sr-only">
          {formatDay(date)}: {label}
          {isToday ? " (today)" : ""}
        </span>
      </span>
    </li>
  );
}

function StatTile({ icon: I, tone, value, unit, label }: { icon: typeof Flame; tone: "spice" | "accent" | "success"; value: string; unit?: string; label: string }) {
  const well = { spice: "bg-spice-soft text-[#8a5a00]", accent: "bg-accent-soft text-accent", success: "bg-success-soft text-success" }[tone];
  return (
    <div className="card flex flex-col items-start p-3.5">
      <span className={`well h-9 w-9 ${well}`} aria-hidden>
        <I size={18} strokeWidth={2.3} />
      </span>
      <p className="mt-2 text-[1.5rem] font-extrabold leading-none tracking-[-0.03em] text-ink tabular-nums">
        {value}
        {unit && <span className="ml-1 text-small font-semibold tracking-normal text-muted">{unit}</span>}
      </p>
      <p className="mt-1 text-caption leading-tight text-muted">{label}</p>
    </div>
  );
}
