import { CalendarDays, Check, CircleDashed, Clock, Dumbbell, Flame, ListChecks, Moon, Timer, TrendingUp, Trophy, X } from "lucide-react";
import Link from "next/link";
import { FollowScroll } from "@/components/FollowScroll";
import { EmptyState, PageHeader, SectionHead } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { addDays, formatDay, isIsoDate, todayIso } from "@/lib/dates";
import { burnedKcal, getSessionByDate, getSessionsLite } from "@/lib/workout/data";
import { weekStartOf } from "@/lib/workout/engine";
import { clock, prescriptionText } from "@/lib/workout/format";
import { type SessionLite, isWorkoutDone, pct, streaks, summarise } from "@/lib/workout/stats";
import { PHASE_LABEL, type Phase } from "@/lib/workout/types";

export const metadata = { title: "Workout history · Vital" };

const monthName = (iso: string) => new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const shortDate = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));

export default async function WorkoutHistoryPage({ searchParams }: { searchParams: Promise<{ date?: string; month?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const today = todayIso();
  const all = await getSessionsLite(user.id, addDays(today, -400), today);
  const past = all.filter((s) => s.date <= today);

  if (!past.some((s) => s.kind === "workout")) {
    return (
      <div className="space-y-6">
        <PageHeader title="Workout history" back="/workout" />
        <EmptyState title="No workouts yet" icon={<Dumbbell size={34} strokeWidth={1.9} className="text-cta" />}>
          Your finished workouts, streaks and charts will appear here.{" "}
          <Link href="/workout" className="font-semibold text-accent hover:underline">
            Go to today&apos;s workout
          </Link>
        </EmptyState>
      </div>
    );
  }

  const { current, longest } = streaks(all, today);
  const monthStart = /^\d{4}-\d{2}$/.test(sp.month ?? "") && `${sp.month}-01` <= today ? `${sp.month}-01` : `${today.slice(0, 7)}-01`;
  const monthEnd = addDays(addDays(`${monthStart.slice(0, 7)}-28`, 4).slice(0, 7) + "-01", -1);
  const prevMonth = addDays(monthStart, -1).slice(0, 7);
  const nextMonth = addDays(monthEnd, 1).slice(0, 7);
  const month = summarise(all, monthStart, monthEnd, today);
  const lifetime = summarise(all, "0000-01-01", today, today);
  const byDate = new Map(all.map((s) => [s.date, s]));

  // Weekly active minutes, last 8 weeks (Monday start).
  const thisWeek = weekStartOf(today);
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const start = addDays(thisWeek, (i - 7) * 7);
    const sum = summarise(all, start, addDays(start, 6), today);
    return { start, minutes: sum.activeMinutes, completed: sum.completed, scheduled: sum.scheduled };
  });
  const maxMin = Math.max(30, ...weeks.map((w) => w.minutes));
  const gridTop = Math.ceil(maxMin / 30) * 30;

  const records = past.filter((s) => s.kind === "workout" || s.done > 0).reverse().slice(0, 60);
  const selected = isIsoDate(sp.date) ? await getSessionByDate(user.id, sp.date) : null;

  return (
    <div className="space-y-6">
      <PageHeader title="Workout history" back="/workout" sub="Every workout you've done, and how consistent you've been." />

      {/* ---------- Headline numbers ---------- */}
      <section aria-label="Summary" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <Tile icon={Flame} label="Current streak" value={`${current}`} unit="days" tone="#fff3d1" ink="#8a5a00" />
        <Tile icon={Trophy} label="Longest streak" value={`${longest}`} unit="days" tone="#eff4dc" ink="#4f6a14" />
        <Tile icon={Check} label="Workouts done" value={`${lifetime.completed}`} tone="#e5f5ec" ink="#1f7a45" />
        <Tile icon={ListChecks} label="Exercises done" value={`${lifetime.exercisesDone}`} tone="#e0effc" ink="#1f5fbf" />
        <Tile icon={Clock} label="Total time" value={`${lifetime.activeMinutes}`} unit="min" tone="#ddf3f0" ink="#0f6f66" />
        <Tile icon={Flame} label="Calories (est.)" value={`≈${lifetime.kcal.toLocaleString("en-IN")}`} unit="kcal" tone="#feeee6" ink="#b4441a" />
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr] lg:items-start">
        <div className="space-y-6">
          {/* ---------- Weekly minutes chart ---------- */}
          <section aria-labelledby="weeks-h" className="card p-5">
            <SectionHead id="weeks-h">Active minutes per week</SectionHead>
            <div className="mt-3 flex gap-2">
              {/* y-axis labels */}
              <div className="relative h-40 w-7 shrink-0 text-right text-micro text-muted tabular-nums" aria-hidden>
                {[1, 0.5, 0].map((f) => (
                  <span key={f} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - f) * 100}%` }}>
                    {Math.round(gridTop * f)}
                  </span>
                ))}
              </div>
              <div className="min-w-0 flex-1">
                {/* plot area: gridlines and bars share one coordinate box */}
                <div className="relative h-40">
                  {[1, 0.5].map((f) => (
                    <span key={f} className="absolute inset-x-0 border-t border-dashed border-line" style={{ top: `${(1 - f) * 100}%` }} aria-hidden />
                  ))}
                  <span className="absolute inset-x-0 bottom-0 h-px bg-line-strong" aria-hidden />
                  <ol className="absolute inset-0 flex items-end gap-1.5 sm:gap-2.5">
                    {weeks.map((w) => {
                      const h = w.minutes ? Math.max(2, (w.minutes / gridTop) * 100) : 0;
                      const now = w.start === thisWeek;
                      const tip = `Week of ${shortDate(w.start)}: ${w.minutes} min, ${w.completed} of ${w.scheduled} workouts done`;
                      return (
                        <li key={w.start} className="group relative flex h-full flex-1 items-end justify-center rounded-md outline-none hover:bg-accent-soft/50 focus-visible:bg-accent-soft/50" tabIndex={0} aria-label={tip}>
                          <span className={`w-full max-w-9 rounded-t-[4px] ${now ? "bg-cta" : "bg-accent"}`} style={{ height: `${h}%` }} aria-hidden />
                          <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden w-max max-w-[11rem] -translate-x-1/2 rounded-lg bg-ink px-2.5 py-1.5 text-caption text-white shadow-lg group-hover:block group-focus-visible:block">
                            {tip}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
                {/* x-axis labels */}
                <ol className="mt-1.5 flex gap-1.5 sm:gap-2.5" aria-hidden>
                  {weeks.map((w, i) => {
                    const now = w.start === thisWeek;
                    return (
                      <li key={w.start} className={`flex min-w-0 flex-1 justify-center overflow-visible whitespace-nowrap text-[0.65rem] sm:text-micro ${now ? "font-bold text-ink" : "text-muted"} ${!now && i % 2 === 1 ? "max-sm:invisible" : ""}`}>
                        {now ? "Now" : shortDate(w.start)}
                      </li>
                    );
                  })}
                </ol>
              </div>
            </div>
            <p className="mt-2 text-caption text-muted">Hover or focus a bar for the week&apos;s details. This week is shown in red.</p>
          </section>

          {/* ---------- Records ---------- */}
          <section aria-labelledby="rec-h" className="card p-5">
            <SectionHead id="rec-h">Daily records</SectionHead>
            <ul className="divide-y divide-line">
              {records.map((s) => (
                <Record key={s.date} s={s} today={today} active={selected?.date === s.date} />
              ))}
            </ul>
          </section>
        </div>

        <FollowScroll className="space-y-6">
          {selected && (
            <section id="detail" aria-labelledby="detail-h" className="card overflow-hidden">
              <div className="bg-accent-night px-5 py-4 text-white">
                <p className="text-caption font-semibold text-spice">{formatDay(selected.date)}</p>
                <h2 id="detail-h" className="text-title font-bold">
                  {selected.kind === "rest" ? "Rest day" : selected.title}
                </h2>
                <p className="mt-0.5 text-small text-on-accent-muted">
                  {selected.exercises.filter((e) => e.status === "done").length}/{selected.exercises.length} exercises · {clock(selected.activeSeconds)} active · ≈{burnedKcal(selected)} kcal (estimate)
                </p>
              </div>
              <div className="space-y-4 p-5">
                {(["warmup", "main", "cooldown"] as Phase[]).map((ph) => {
                  const xs = selected.exercises.filter((e) => e.phase === ph);
                  if (!xs.length) return null;
                  return (
                    <div key={ph}>
                      <h3 className="mb-1 text-small font-semibold text-muted">{PHASE_LABEL[ph]}</h3>
                      <ul className="space-y-1.5">
                        {xs.map((e) => (
                          <li key={e.id} className="flex items-center gap-2.5 text-ui">
                            <StatusIcon status={e.status} />
                            <span className={`min-w-0 flex-1 truncate ${e.status === "skipped" ? "text-muted line-through" : "text-ink"}`}>{e.name}</span>
                            <span className="shrink-0 text-small text-muted">
                              {e.status === "done" && e.repsDone !== null ? `${e.sets} × ${e.repsDone}${e.perSide ? " each side" : ""}` : prescriptionText(e)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
                <Link href="/workout/history" className="btn-ghost -ml-2.5">
                  Close details
                </Link>
              </div>
            </section>
          )}

          {/* ---------- Month calendar ---------- */}
          <section aria-labelledby="cal-h" className="card p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 id="cal-h" className="flex items-center gap-2 text-title font-semibold">
                <CalendarDays size={18} strokeWidth={2.3} className="text-accent" aria-hidden /> {monthName(monthStart)}
              </h2>
              <div className="flex gap-1">
                <Link href={`/workout/history?month=${prevMonth}`} className="btn-ghost" aria-label="Previous month">
                  ‹
                </Link>
                {nextMonth <= today.slice(0, 7) && (
                  <Link href={`/workout/history?month=${nextMonth}`} className="btn-ghost" aria-label="Next month">
                    ›
                  </Link>
                )}
              </div>
            </div>
            <Calendar monthStart={monthStart} monthEnd={monthEnd} today={today} byDate={byDate} />
            <Legend />
            <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Mini icon={Check} label="Workouts" value={`${month.completed}/${month.scheduled}`} />
              <Mini icon={TrendingUp} label="Consistency" value={`${month.consistency}%`} />
              <Mini icon={Timer} label="Active" value={`${month.activeMinutes} min`} />
              <Mini icon={Flame} label="Est. kcal" value={`≈${month.kcal}`} />
            </dl>
          </section>
        </FollowScroll>
      </div>
    </div>
  );
}

/* Sequential single-hue (turmeric) ramp for completion share; rest and missed days carry an icon. */
const RAMP = ["#fdf0cd", "#f7d684", "#b87410", "#8f5608", "#643b05"];
function cellStyle(s: SessionLite | undefined, date: string, today: string): { bg: string; ink: string; label: string; icon?: "rest" | "missed" } {
  if (!s) return { bg: "transparent", ink: "var(--muted)", label: "no plan" };
  if (s.kind === "rest") return { bg: "var(--bg)", ink: "var(--muted)", label: "rest day", icon: "rest" };
  const share = s.total ? s.done / s.total : 0;
  if (date > today) return { bg: "var(--surface)", ink: "var(--muted)", label: "planned" };
  if (share === 0) return date < today ? { bg: "#ecebea", ink: "var(--muted)", label: "missed", icon: "missed" } : { bg: "var(--surface)", ink: "var(--ink)", label: "today, not started" };
  const step = share >= 1 ? 4 : share >= 0.8 ? 3 : share >= 0.5 ? 2 : share >= 0.25 ? 1 : 0;
  return { bg: RAMP[step], ink: step >= 2 ? "#ffffff" : "var(--ink)", label: `${pct(s.done, s.total)}% done${isWorkoutDone(s) ? ", counts for streak" : ""}` };
}

function Calendar({ monthStart, monthEnd, today, byDate }: { monthStart: string; monthEnd: string; today: string; byDate: Map<string, SessionLite> }) {
  const lead = (new Date(`${monthStart}T00:00:00Z`).getUTCDay() + 6) % 7;
  const days: string[] = [];
  for (let d = monthStart; d <= monthEnd; d = addDays(d, 1)) days.push(d);
  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-micro font-semibold text-muted" aria-hidden>
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <ol className="mt-1.5 grid grid-cols-7 gap-1.5">
        {Array.from({ length: lead }, (_, i) => (
          <li key={`x${i}`} aria-hidden />
        ))}
        {days.map((d) => {
          const s = byDate.get(d);
          const c = cellStyle(s, d, today);
          const has = s && d <= today && (s.kind === "workout" || s.done > 0);
          const inner = (
            <>
              <span className="text-caption font-semibold tabular-nums">{Number(d.slice(8))}</span>
              {c.icon === "rest" && <Moon size={10} strokeWidth={2.6} className="absolute bottom-1 right-1 opacity-60" aria-hidden />}
              {c.icon === "missed" && <X size={10} strokeWidth={2.8} className="absolute bottom-1 right-1 opacity-60" aria-hidden />}
              <span className="sr-only">
                {formatDay(d)}: {c.label}
              </span>
            </>
          );
          const cls = `relative flex aspect-square items-center lg:aspect-auto lg:h-12 2xl:h-14 justify-center rounded-lg ${s ? "" : "border border-dashed border-line"} ${d === today ? "outline outline-2 outline-offset-1 outline-cta" : ""}`;
          return (
            <li key={d}>
              {has ? (
                <Link href={`/workout/history?date=${d}&month=${d.slice(0, 7)}#detail`} className={`${cls} transition hover:scale-[1.06]`} style={{ background: c.bg, color: c.ink }} title={c.label}>
                  {inner}
                </Link>
              ) : (
                <span className={cls} style={{ background: c.bg, color: c.ink }} title={c.label}>
                  {inner}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Legend() {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-micro text-muted">
      <span className="flex items-center gap-1">
        Less
        {RAMP.map((c) => (
          <span key={c} className="h-3 w-3 rounded-[3px]" style={{ background: c }} aria-hidden />
        ))}
        More done
      </span>
      <span className="flex items-center gap-1">
        <Moon size={11} strokeWidth={2.6} aria-hidden /> Rest
      </span>
      <span className="flex items-center gap-1">
        <X size={11} strokeWidth={2.8} aria-hidden /> Missed
      </span>
    </div>
  );
}

function Record({ s, today, active }: { s: SessionLite; today: string; active: boolean }) {
  const done = isWorkoutDone(s);
  const status = s.kind === "rest" ? "Recovery" : done ? "Completed" : s.done > 0 ? "Partly done" : s.status === "completed" ? "Finished early" : s.date === today ? "Not started" : "Missed";
  const tone = s.kind === "rest" ? "bg-accent-soft text-accent-deep" : done ? "bg-success-soft text-success" : s.done > 0 ? "bg-spice-soft text-[#8a5a00]" : "bg-line text-muted";
  return (
    <li>
      <Link href={`/workout/history?date=${s.date}&month=${s.date.slice(0, 7)}#detail`} aria-current={active ? "true" : undefined} className={`-mx-2 flex items-center gap-3 rounded-xl px-2 py-3 transition hover:bg-bg ${active ? "bg-accent-soft" : ""}`}>
        <span className="flex w-11 shrink-0 flex-col items-center rounded-xl bg-bg py-1 text-center">
          <span className="text-micro font-semibold uppercase text-muted">{shortDate(s.date).split(" ")[1]}</span>
          <span className="text-title font-bold leading-none text-ink">{Number(s.date.slice(8))}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className={`tag ${tone}`}>
            {done ? <Check size={12} strokeWidth={3} aria-hidden /> : s.done > 0 ? <CircleDashed size={12} strokeWidth={2.6} aria-hidden /> : null}
            {status}
          </span>
          <span className="mt-0.5 block text-small text-muted">
            {s.done}/{s.total} exercises · {Math.round(s.activeSeconds / 60)} min · ≈{Math.round(s.kcal)} kcal
          </span>
        </span>
        <span className="shrink-0 text-ui font-bold text-ink tabular-nums">{pct(s.done, s.total)}%</span>
      </Link>
    </li>
  );
}

function StatusIcon({ status }: { status: string }) {
  if (status === "done")
    return (
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success text-white">
        <Check size={12} strokeWidth={3} aria-label="done" />
      </span>
    );
  if (status === "skipped")
    return (
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-line text-muted">
        <X size={12} strokeWidth={3} aria-label="skipped" />
      </span>
    );
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full ring-2 ring-line-strong">
      <span className="sr-only">not done</span>
    </span>
  );
}

function Tile({ icon: I, label, value, unit, tone, ink }: { icon: typeof Flame; label: string; value: string; unit?: string; tone: string; ink: string }) {
  return (
    <div className="card p-3.5">
      <span className="well h-8 w-8" style={{ background: tone, color: ink }} aria-hidden>
        <I size={16} strokeWidth={2.4} />
      </span>
      <p className="mt-2 text-[1.35rem] font-extrabold leading-none tracking-[-0.03em] text-ink tabular-nums">
        {value}
        {unit && <span className="ml-1 text-caption font-semibold tracking-normal text-muted">{unit}</span>}
      </p>
      <p className="mt-1 text-caption text-muted">{label}</p>
    </div>
  );
}

function Mini({ icon: I, label, value }: { icon: typeof Flame; label: string; value: string }) {
  return (
    <div className="rounded-xl bg-bg px-3 py-2">
      <dt className="flex items-center gap-1 text-micro text-muted">
        <I size={12} strokeWidth={2.4} aria-hidden /> {label}
      </dt>
      <dd className="text-ui font-bold text-ink tabular-nums">{value}</dd>
    </div>
  );
}
