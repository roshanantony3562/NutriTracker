/* Workout statistics (pure): streaks, completion, consistency and period summaries. */
import { addDays } from "@/lib/dates";

export interface SessionLite {
  date: string;
  kind: string; // workout | rest
  status: string; // planned | in_progress | paused | completed
  total: number;
  done: number;
  activeSeconds: number;
  kcal: number;
}

/** Share of a workout needed for the day to count towards a streak. */
export const STREAK_MIN_SHARE = 0.5;

export function isWorkoutDone(s: SessionLite): boolean {
  return s.kind === "workout" && s.status === "completed" && s.total > 0 && s.done / s.total >= STREAK_MIN_SHARE;
}

export function pct(done: number, total: number): number {
  return total > 0 ? Math.round((done / total) * 100) : 0;
}

/**
 * Streaks count finished workout days in a row. Rest days neither add to nor break a streak.
 * Today's workout, if not finished yet, doesn't break the current streak (there's still time).
 */
export function streaks(sessions: SessionLite[], today: string): { current: number; longest: number } {
  const byDate = new Map(sessions.map((s) => [s.date, s]));

  let current = 0;
  let day = today;
  const todays = byDate.get(today);
  if (todays && todays.kind === "workout" && !isWorkoutDone(todays)) day = addDays(today, -1);
  for (let i = 0; i < 800; i++) {
    const s = byDate.get(day);
    if (!s) break;
    if (s.kind === "workout") {
      if (!isWorkoutDone(s)) break;
      current++;
    }
    day = addDays(day, -1);
  }

  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const s of [...sessions].sort((a, b) => a.date.localeCompare(b.date))) {
    if (s.date > today) break;
    if (prev && addDays(prev, 1) !== s.date) run = 0; // a gap with no plan ends a run
    if (s.kind === "workout") {
      if (isWorkoutDone(s)) run++;
      else if (s.date < today) run = 0;
    }
    longest = Math.max(longest, run);
    prev = s.date;
  }
  return { current, longest: Math.max(longest, current) };
}

export interface PeriodSummary {
  scheduled: number;
  completed: number;
  /** Completed workout days ÷ scheduled workout days so far, 0–100. */
  consistency: number;
  exercisesDone: number;
  activeMinutes: number;
  kcal: number;
}

/** Summary of sessions dated from `from` to `to` (inclusive), counting only days up to `today`. */
export function summarise(sessions: SessionLite[], from: string, to: string, today: string): PeriodSummary {
  const inRange = sessions.filter((s) => s.date >= from && s.date <= to && s.date <= today);
  // Today's unfinished workout isn't "missed" yet, so it doesn't count against consistency.
  const scheduled = inRange.filter((s) => s.kind === "workout" && (s.date < today || isWorkoutDone(s))).length;
  const completed = inRange.filter(isWorkoutDone).length;
  return {
    scheduled,
    completed,
    consistency: scheduled ? Math.round((completed / scheduled) * 100) : 0,
    exercisesDone: inRange.reduce((t, s) => t + s.done, 0),
    activeMinutes: Math.round(inRange.reduce((t, s) => t + s.activeSeconds, 0) / 60),
    kcal: Math.round(inRange.reduce((t, s) => t + s.kcal, 0)),
  };
}

/**
 * Progression step from consistency over the last 14 days: 0 normally, 1 at ≥ 75 % of scheduled
 * workouts finished (with at least 4 finished), 2 when that also held the fortnight before.
 */
export function progressStepFrom(sessions: SessionLite[], today: string): number {
  const window = (endOffset: number) => {
    const to = addDays(today, -endOffset);
    const from = addDays(to, -13);
    return summarise(sessions, from, to, today);
  };
  const ok = (w: PeriodSummary) => w.completed >= 4 && w.consistency >= 75;
  const recent = window(1);
  if (!ok(recent)) return 0;
  return ok(window(15)) ? 2 : 1;
}
