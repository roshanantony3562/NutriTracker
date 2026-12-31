// Server-side only (database access); imported by server components and actions.
import { Prisma } from "@prisma/client";
import { addDays, todayIso } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { isActivity, isSex } from "@/lib/nutrition/personal";
import { type CustomDay, customDaySchema } from "./custom";
import { goalFromWeightGoal, generateWeek, profileFingerprint, type WorkoutProfile, weekStartOf } from "./engine";
import { EXERCISES, getExercise } from "./exercises";
import { getProgram, type Program, type ProgramWeek, programWeek } from "./programs";
import type { Character } from "./render";
import { type SessionLite, progressStepFrom } from "./stats";
import { type Equipment, type Experience, type FitnessGoal, type Limitation, isEquipment, isExperience, isFitnessGoal, isLimitation } from "./types";

/* ------------------------------------------------------------------ */
/* Profile                                                             */
/* ------------------------------------------------------------------ */

export interface FitnessFormValues {
  fitnessGoal: FitnessGoal;
  experience: Experience;
  minutesPerSession: number;
  daysPerWeek: number;
  equipment: Equipment[];
  limitations: Limitation[];
}

/** The saved fitness profile, or sensible defaults (from the body profile) for the setup form. */
export async function getFitnessForm(userId: string): Promise<{ saved: boolean; values: FitnessFormValues }> {
  const [fp, body] = await Promise.all([prisma.fitnessProfile.findUnique({ where: { userId } }), prisma.bodyProfile.findUnique({ where: { userId } })]);
  if (fp) {
    return {
      saved: true,
      values: {
        fitnessGoal: isFitnessGoal(fp.fitnessGoal) ? fp.fitnessGoal : "general_fitness",
        experience: isExperience(fp.experience) ? fp.experience : "beginner",
        minutesPerSession: fp.minutesPerSession,
        daysPerWeek: fp.daysPerWeek,
        equipment: parseJson<string[]>(fp.equipment, []).filter(isEquipment),
        limitations: parseJson<string[]>(fp.limitations, []).filter(isLimitation),
      },
    };
  }
  return {
    saved: false,
    values: {
      fitnessGoal: goalFromWeightGoal(body?.weightGoal),
      experience: "beginner",
      minutesPerSession: 20,
      daysPerWeek: 3,
      equipment: [],
      limitations: [],
    },
  };
}

/** Everything the engine needs, combining the fitness profile with body details. Null until the fitness profile exists. */
export async function getWorkoutProfile(userId: string): Promise<WorkoutProfile | null> {
  const [fp, body, user] = await Promise.all([
    prisma.fitnessProfile.findUnique({ where: { userId } }),
    prisma.bodyProfile.findUnique({ where: { userId } }),
    prisma.user.findUnique({ where: { id: userId }, select: { weightKg: true } }),
  ]);
  if (!fp) return null;
  return {
    fitnessGoal: isFitnessGoal(fp.fitnessGoal) ? fp.fitnessGoal : "general_fitness",
    experience: isExperience(fp.experience) ? fp.experience : "beginner",
    minutesPerSession: fp.minutesPerSession,
    daysPerWeek: fp.daysPerWeek,
    equipment: parseJson<string[]>(fp.equipment, []).filter(isEquipment),
    limitations: parseJson<string[]>(fp.limitations, []).filter(isLimitation),
    age: body?.age ?? null,
    sex: body && isSex(body.sex) ? body.sex : null,
    weightKg: user?.weightKg ?? null,
    heightCm: body?.heightCm ?? null,
    goalWeightKg: body?.goalWeightKg ?? null,
    activityLevel: body && isActivity(body.activityLevel) ? body.activityLevel : null,
    specialNeeds: body?.specialNeeds ?? false,
  };
}

/* ------------------------------------------------------------------ */
/* Exercise catalogue mirror                                           */
/* ------------------------------------------------------------------ */

let catalogueSynced: Promise<void> | null = null;

/** Upsert the code library into the Exercise table (once per server process). */
export function syncExerciseCatalogue(): Promise<void> {
  catalogueSynced ??= (async () => {
    await prisma.$transaction(
      EXERCISES.map((e) => {
        const data = {
          name: e.name,
          category: e.patterns[0],
          patterns: JSON.stringify(e.patterns),
          muscles: JSON.stringify(e.muscles),
          difficulty: e.difficulty,
          impact: e.impact,
          met: e.met,
          mode: e.mode,
          equipment: JSON.stringify(e.equipment),
        };
        return prisma.exercise.upsert({ where: { id: e.slug }, update: data, create: { id: e.slug, ...data } });
      }),
    );
  })().catch((err) => {
    catalogueSynced = null;
    throw err;
  });
  return catalogueSynced;
}

/* ------------------------------------------------------------------ */
/* Plans                                                               */
/* ------------------------------------------------------------------ */

const sessionInclude = { exercises: { orderBy: { position: "asc" } } } satisfies Prisma.WorkoutSessionInclude;
type SessionRow = Prisma.WorkoutSessionGetPayload<{ include: typeof sessionInclude }>;

const hasProgress = (s: SessionRow) => s.status !== "planned" || s.exercises.some((e) => e.status !== "pending");

const locks = new Map<string, Promise<unknown>>();
/** Serialise plan generation per user inside this process (a double request must not build two plans). */
async function withUserLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(userId) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(fn);
  locks.set(userId, next);
  try {
    return await next;
  } finally {
    if (locks.get(userId) === next) locks.delete(userId);
  }
}

/** Everything this week's plan is built from. Null until the fitness profile exists. */
export async function getWeekInputs(userId: string) {
  const today = todayIso();
  const [profile, recent, program, custom] = await Promise.all([getWorkoutProfile(userId), getSessionsLite(userId, addDays(today, -40), today), getFollowing(userId), getCustomDays(userId)]);
  if (!profile) return null;
  const following = program?.now ?? null;
  // A program has its own progression.
  return { profile, today, weekStart: weekStartOf(today), step: following ? 0 : progressStepFrom(recent, today), following, custom };
}

/** The weekdays someone set up themselves, Monday first. */
export async function getCustomDays(userId: string): Promise<CustomDay[]> {
  const rows = await prisma.workoutCustomDay.findMany({ where: { userId }, orderBy: { weekday: "asc" } });
  return rows.flatMap((r) => {
    // An exercise removed from the library since then is dropped, not the whole day.
    const items = parseJson<{ slug: string }[]>(r.exercises, []).filter((x) => getExercise(x.slug));
    const d = customDaySchema.safeParse({ weekday: r.weekday, kind: r.kind, title: r.title, items });
    return d.success ? [d.data] : [];
  });
}

/**
 * Make sure the current week has a plan built from the person's current profile.
 * If the profile (or progression step) changed, today's and later days that haven't been started
 * are rebuilt; days with any progress and all earlier days are kept as history.
 */
export async function ensureCurrentWeek(userId: string): Promise<{ planId: string } | null> {
  return withUserLock(userId, async () => {
    const inputs = await getWeekInputs(userId);
    if (!inputs) return null;
    const { profile, today, weekStart, step, following, custom } = inputs;
    const fingerprint = profileFingerprint(profile, step, following, custom);

    const active = await prisma.workoutPlan.findFirst({ where: { userId, weekStart, status: "active" }, orderBy: { createdAt: "desc" } });
    if (active && active.fingerprint === fingerprint) return { planId: active.id };

    await syncExerciseCatalogue();
    const week = generateWeek(profile, weekStart, userId, step, following, custom);
    const existing = await prisma.workoutSession.findMany({ where: { userId, date: { gte: today, lte: addDays(weekStart, 6) } }, include: sessionInclude });
    const keep = new Set(existing.filter(hasProgress).map((s) => s.date));
    const replace = existing.filter((s) => !keep.has(s.date)).map((s) => s.id);

    try {
      const plan = await prisma.$transaction(async (tx) => {
        if (active) await tx.workoutPlan.update({ where: { id: active.id }, data: { status: "superseded" } });
        const created = await tx.workoutPlan.create({
          data: {
            userId,
            weekStart,
            fingerprint,
            profile: JSON.stringify({ ...profile, progressStep: step }),
            notes: JSON.stringify(week.notes),
            cautions: JSON.stringify(week.cautions),
          },
        });
        if (replace.length) await tx.workoutSession.deleteMany({ where: { id: { in: replace }, userId } });
        for (const day of week.days) {
          // Earlier days are history; a day already started keeps its exercises.
          if (day.date < today || keep.has(day.date)) continue;
          await tx.workoutSession.create({
            data: {
              userId,
              planId: created.id,
              date: day.date,
              kind: day.kind,
              focus: day.focus,
              title: day.title,
              intensity: day.intensity,
              estMinutes: day.estMinutes,
              estKcal: day.estKcal,
              exercises: {
                create: day.exercises.map((x, i) => ({
                  exerciseId: x.slug,
                  position: i,
                  phase: x.phase,
                  sets: x.sets,
                  reps: x.reps,
                  durationSec: x.durationSec,
                  restSec: x.restSec,
                  perSide: x.perSide,
                  estSec: x.estSec,
                  estKcal: x.estKcal,
                })),
              },
            },
          });
        }
        return created;
      }, { maxWait: 10_000, timeout: 20_000 }); // many small writes, now over a network
      return { planId: plan.id };
    } catch (err) {
      // Another process won the race for the same days: use what it created.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        const p = await prisma.workoutPlan.findFirst({ where: { userId, weekStart, status: "active" }, orderBy: { createdAt: "desc" } });
        return p ? { planId: p.id } : null;
      }
      throw err;
    }
  });
}

/** The program someone follows. `now` is this week of it, or null once it is finished (the automatic plan is back by then). */
export async function getFollowing(userId: string): Promise<{ program: Program; startWeek: string; now: ProgramWeek | null } | null> {
  const row = await prisma.workoutProgram.findUnique({ where: { userId } });
  const program = getProgram(row?.slug);
  return row && program ? { program, startWeek: row.startWeek, now: programWeek(program, row.startWeek, weekStartOf(todayIso())) } : null;
}

export async function getPlanExplanation(userId: string): Promise<{ notes: string[]; cautions: string[] }> {
  const plan = await prisma.workoutPlan.findFirst({ where: { userId, weekStart: weekStartOf(todayIso()), status: "active" }, orderBy: { createdAt: "desc" } });
  return { notes: parseJson<string[]>(plan?.notes, []), cautions: parseJson<string[]>(plan?.cautions, []) };
}

/* ------------------------------------------------------------------ */
/* Reading sessions                                                    */
/* ------------------------------------------------------------------ */

/** A running timer left alone this long is treated as paused (the person walked away). */
const STALE_MS = 15 * 60 * 1000;
const GRACE_MS = 5 * 60 * 1000;

/** Seconds of active time, including a running segment. */
export function liveSeconds(s: { activeSeconds: number; lastResumedAt: Date | null }, now = new Date()): number {
  return s.activeSeconds + (s.lastResumedAt ? Math.max(0, Math.round((now.getTime() - s.lastResumedAt.getTime()) / 1000)) : 0);
}

/** Pause a session whose timer has been running with no activity for a while, crediting only a short grace period. */
async function autoPause(s: SessionRow): Promise<SessionRow> {
  if (!s.lastResumedAt) return s;
  const now = Date.now();
  const last = (s.lastActivityAt ?? s.lastResumedAt).getTime();
  if (now - last < STALE_MS) return s;
  const credited = Math.max(0, Math.round((Math.min(now, last + GRACE_MS) - s.lastResumedAt.getTime()) / 1000));
  const { count } = await prisma.workoutSession.updateMany({
    where: { id: s.id, userId: s.userId, lastResumedAt: s.lastResumedAt },
    data: { activeSeconds: s.activeSeconds + credited, lastResumedAt: null, status: s.status === "completed" ? "completed" : "paused" },
  });
  if (!count) return (await prisma.workoutSession.findUnique({ where: { id: s.id }, include: sessionInclude })) ?? s;
  return { ...s, activeSeconds: s.activeSeconds + credited, lastResumedAt: null, status: s.status === "completed" ? "completed" : "paused" };
}

export interface ExerciseItemDTO {
  id: string;
  slug: string;
  name: string;
  phase: string;
  sets: number;
  reps: number | null;
  durationSec: number | null;
  restSec: number;
  perSide: boolean;
  estSec: number;
  estKcal: number;
  status: string;
  setsDone: number;
  repsDone: number | null;
  secondsDone: number | null;
}

export interface SessionDTO {
  id: string;
  date: string;
  kind: string;
  focus: string;
  title: string;
  intensity: string;
  status: string;
  estMinutes: number;
  estKcal: number;
  activeSeconds: number;
  running: boolean;
  /** Server time the snapshot was taken, so the client can keep counting a running timer. */
  snapshotAt: number;
  exercises: ExerciseItemDTO[];
}

function toDTO(s: SessionRow): SessionDTO {
  return {
    id: s.id,
    date: s.date,
    kind: s.kind,
    focus: s.focus,
    title: s.title,
    intensity: s.intensity,
    status: s.status,
    estMinutes: s.estMinutes,
    estKcal: Math.round(s.estKcal),
    activeSeconds: liveSeconds(s),
    running: !!s.lastResumedAt,
    snapshotAt: Date.now(),
    exercises: s.exercises.map((x) => ({
      id: x.id,
      slug: x.exerciseId,
      name: getExercise(x.exerciseId)?.name ?? x.exerciseId,
      phase: x.phase,
      sets: x.sets,
      reps: x.reps,
      durationSec: x.durationSec,
      restSec: x.restSec,
      perSide: x.perSide,
      estSec: x.estSec,
      estKcal: Math.round(x.estKcal),
      status: x.status,
      setsDone: x.setsDone,
      repsDone: x.repsDone,
      secondsDone: x.secondsDone,
    })),
  };
}

export async function getSessionByDate(userId: string, date: string): Promise<SessionDTO | null> {
  const s = await prisma.workoutSession.findUnique({ where: { userId_date: { userId, date } }, include: sessionInclude });
  return s ? toDTO(await autoPause(s)) : null;
}

export async function getSessionsInRange(userId: string, from: string, to: string): Promise<SessionDTO[]> {
  const rows = await prisma.workoutSession.findMany({ where: { userId, date: { gte: from, lte: to } }, include: sessionInclude, orderBy: { date: "asc" } });
  return rows.map(toDTO);
}

/** Lightweight rows for statistics. Burned calories count only exercises actually done. */
export async function getSessionsLite(userId: string, from: string, to: string): Promise<SessionLite[]> {
  const rows = await prisma.workoutSession.findMany({
    where: { userId, date: { gte: from, lte: to } },
    select: { date: true, kind: true, status: true, activeSeconds: true, lastResumedAt: true, exercises: { select: { status: true, estKcal: true } } },
    orderBy: { date: "asc" },
  });
  return rows.map((r) => ({
    date: r.date,
    kind: r.kind,
    status: r.status,
    total: r.exercises.length,
    done: r.exercises.filter((e) => e.status === "done").length,
    activeSeconds: liveSeconds(r),
    kcal: r.exercises.filter((e) => e.status === "done").reduce((t, e) => t + e.estKcal, 0),
  }));
}

/** Estimated calories for the exercises done in a session. */
export function burnedKcal(s: SessionDTO): number {
  return Math.round(s.exercises.filter((e) => e.status === "done").reduce((t, e) => t + e.estKcal, 0));
}

/** Today's workout for the dashboard: null when the person hasn't set up workouts yet. */
export async function getTodayWorkout(userId: string): Promise<SessionDTO | null> {
  const plan = await ensureCurrentWeek(userId);
  if (!plan) return null;
  return getSessionByDate(userId, todayIso());
}

/**
 * Which demo athlete the exercise figures show: it follows the sex in the user's body profile. The female figure
 * is the default when that isn't filled in, or is "Prefer not to say".
 */
export async function getDemoCharacter(userId: string): Promise<Character> {
  const body = await prisma.bodyProfile.findUnique({ where: { userId }, select: { sex: true } });
  return body?.sex === "male" ? "male" : "female";
}
