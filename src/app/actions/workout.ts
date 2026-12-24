"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { todayIso } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { DEMO_COOKIE, ensureCurrentWeek } from "@/lib/workout/data";
import { isCharacter } from "@/lib/workout/render";
import { DAYS_PER_WEEK, EQUIPMENT, EXPERIENCE_LEVELS, FITNESS_GOALS, LIMITATIONS, SESSION_MINUTES } from "@/lib/workout/types";
import type { FormState } from "./auth";
import type { ActionResult } from "./meals";

/* ------------------------------------------------------------------ */
/* Fitness profile                                                      */
/* ------------------------------------------------------------------ */

const profileSchema = z.object({
  fitnessGoal: z.enum(FITNESS_GOALS, { message: "Choose your fitness goal" }),
  experience: z.enum(EXPERIENCE_LEVELS, { message: "Choose your experience level" }),
  minutesPerSession: z.coerce
    .number({ message: "Choose how long you can work out" })
    .int()
    .refine((v) => (SESSION_MINUTES as readonly number[]).includes(v), "Choose how long you can work out"),
  daysPerWeek: z.coerce
    .number({ message: "Choose how many days a week" })
    .int()
    .refine((v) => (DAYS_PER_WEEK as readonly number[]).includes(v), "Choose how many days a week"),
  equipment: z.array(z.enum(EQUIPMENT)).max(EQUIPMENT.length),
  limitations: z.array(z.enum(LIMITATIONS)).max(LIMITATIONS.length),
  setup: z.string().optional(),
});

/** Save the fitness profile and rebuild the rest of this week's plan from it. */
export async function saveFitnessProfile(_: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = profileSchema.safeParse({
    fitnessGoal: formData.get("fitnessGoal"),
    experience: formData.get("experience"),
    minutesPerSession: formData.get("minutesPerSession"),
    daysPerWeek: formData.get("daysPerWeek"),
    equipment: formData.getAll("equipment"),
    limitations: formData.getAll("limitations"),
    setup: formData.get("setup") ?? undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { setup, equipment, limitations, ...rest } = parsed.data;
  const data = { ...rest, equipment: JSON.stringify([...new Set(equipment)]), limitations: JSON.stringify([...new Set(limitations)]) };
  await prisma.fitnessProfile.upsert({ where: { userId: user.id }, update: data, create: { ...data, userId: user.id } });
  await ensureCurrentWeek(user.id);
  revalidatePath("/workout", "layout");
  revalidatePath("/dashboard");
  if (setup) redirect("/workout");
  return { ok: "Saved. Today's and upcoming workouts have been rebuilt for your new settings (started days are kept)." };
}

/* ------------------------------------------------------------------ */
/* Session tracking                                                     */
/* ------------------------------------------------------------------ */

const idSchema = z.string().min(1).max(64);

/** Today's session owned by this user, or an error. Only today's workout can be tracked. */
async function ownTodaySession(userId: string, sessionId: string) {
  const s = await prisma.workoutSession.findFirst({ where: { id: sessionId, userId } });
  if (!s) return { ok: false as const, error: "Workout not found" };
  if (s.date !== todayIso()) return { ok: false as const, error: "Only today's workout can be tracked" };
  return { ok: true as const, s };
}

const elapsed = (from: Date | null, now: Date) => (from ? Math.max(0, Math.round((now.getTime() - from.getTime()) / 1000)) : 0);

function done(paths = true): ActionResult {
  if (paths) {
    revalidatePath("/workout", "layout");
    revalidatePath("/dashboard");
  }
  return { ok: true };
}

/** Start (or continue) today's workout: the timer runs from now. Re-opens a finished workout too. */
export async function startWorkout(sessionId: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!idSchema.safeParse(sessionId).success) return { ok: false, error: "Invalid request" };
  const r = await ownTodaySession(user.id, sessionId);
  if (!r.ok) return { ok: false, error: r.error };
  if (r.s.lastResumedAt) return done(false); // already running
  const now = new Date();
  await prisma.workoutSession.updateMany({
    where: { id: r.s.id, userId: user.id, lastResumedAt: null },
    data: { status: "in_progress", startedAt: r.s.startedAt ?? now, lastResumedAt: now, lastActivityAt: now, completedAt: null },
  });
  return done();
}

export async function pauseWorkout(sessionId: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!idSchema.safeParse(sessionId).success) return { ok: false, error: "Invalid request" };
  const r = await ownTodaySession(user.id, sessionId);
  if (!r.ok) return { ok: false, error: r.error };
  if (!r.s.lastResumedAt) return done(false);
  const now = new Date();
  // Guard on the running segment so a double tap can't credit the same time twice.
  await prisma.workoutSession.updateMany({
    where: { id: r.s.id, userId: user.id, lastResumedAt: r.s.lastResumedAt },
    data: { status: "paused", activeSeconds: r.s.activeSeconds + elapsed(r.s.lastResumedAt, now), lastResumedAt: null, lastActivityAt: now },
  });
  return done();
}

export async function finishWorkout(sessionId: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!idSchema.safeParse(sessionId).success) return { ok: false, error: "Invalid request" };
  const r = await ownTodaySession(user.id, sessionId);
  if (!r.ok) return { ok: false, error: r.error };
  await closeSession(r.s.id, user.id);
  return done();
}

async function closeSession(id: string, userId: string) {
  const s = await prisma.workoutSession.findFirst({ where: { id, userId } });
  if (!s) return;
  const now = new Date();
  await prisma.workoutSession.updateMany({
    where: { id, userId, status: s.status, lastResumedAt: s.lastResumedAt },
    data: { status: "completed", completedAt: now, activeSeconds: s.activeSeconds + elapsed(s.lastResumedAt, now), lastResumedAt: null, lastActivityAt: now, startedAt: s.startedAt ?? now },
  });
}

/** The exercise item, only if it belongs to the user's session for today. */
async function ownTodayItem(userId: string, itemId: string) {
  const item = await prisma.workoutExercise.findFirst({ where: { id: itemId, session: { userId } }, include: { session: true } });
  if (!item) return { ok: false as const, error: "Exercise not found" };
  if (item.session.date !== todayIso()) return { ok: false as const, error: "Only today's workout can be tracked" };
  return { ok: true as const, item };
}

/** Marking an exercise starts the workout if needed and keeps the activity clock fresh. */
async function touchSession(session: { id: string; status: string; startedAt: Date | null; lastResumedAt: Date | null }, userId: string) {
  const now = new Date();
  const running = !!session.lastResumedAt;
  await prisma.workoutSession.updateMany({
    where: { id: session.id, userId },
    data: {
      lastActivityAt: now,
      ...(session.status === "planned" ? { status: "in_progress", startedAt: session.startedAt ?? now, ...(running ? {} : { lastResumedAt: now }) } : {}),
    },
  });
}

/** After every change: finish the workout automatically once nothing is left pending. */
async function autoFinish(sessionId: string, userId: string) {
  const pending = await prisma.workoutExercise.count({ where: { sessionId, status: "pending" } });
  if (pending === 0) await closeSession(sessionId, userId);
}

const setSchema = z.object({ itemId: idSchema, setsDone: z.number().int().min(0).max(20) });

/** Record a finished set (so a refresh mid-exercise resumes at the right set). */
export async function logSet(input: z.input<typeof setSchema>): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = setSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request" };
  const r = await ownTodayItem(user.id, parsed.data.itemId);
  if (!r.ok) return { ok: false, error: r.error };
  if (r.item.status !== "pending") return { ok: true };
  await prisma.workoutExercise.update({ where: { id: r.item.id }, data: { setsDone: Math.min(parsed.data.setsDone, r.item.sets) } });
  await touchSession(r.item.session, user.id);
  return { ok: true }; // no revalidate: the player already shows it
}

const completeSchema = z.object({
  itemId: idSchema,
  repsDone: z.number().int().min(0).max(500).nullable().optional(),
  secondsDone: z.number().int().min(0).max(7200).nullable().optional(),
});

export async function completeExercise(input: z.input<typeof completeSchema>): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = completeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request" };
  const r = await ownTodayItem(user.id, parsed.data.itemId);
  if (!r.ok) return { ok: false, error: r.error };
  const { item } = r;
  // A finished session is re-opened (time stays as it was) so a late exercise still counts.
  if (item.session.status === "completed") await prisma.workoutSession.updateMany({ where: { id: item.sessionId, userId: user.id }, data: { status: "paused", completedAt: null } });
  await prisma.workoutExercise.update({
    where: { id: item.id },
    data: {
      status: "done",
      setsDone: item.sets,
      repsDone: item.reps === null ? null : (parsed.data.repsDone ?? item.reps),
      secondsDone: parsed.data.secondsDone ?? (item.durationSec !== null ? item.durationSec * item.sets * (item.perSide ? 2 : 1) : null),
      completedAt: new Date(),
    },
  });
  await touchSession({ ...item.session, status: item.session.status === "completed" ? "paused" : item.session.status }, user.id);
  await autoFinish(item.sessionId, user.id);
  return done();
}

export async function skipExercise(itemId: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!idSchema.safeParse(itemId).success) return { ok: false, error: "Invalid request" };
  const r = await ownTodayItem(user.id, itemId);
  if (!r.ok) return { ok: false, error: r.error };
  if (r.item.status !== "pending") return done(false);
  await prisma.workoutExercise.update({ where: { id: r.item.id }, data: { status: "skipped", completedAt: new Date() } });
  await touchSession(r.item.session, user.id);
  await autoFinish(r.item.sessionId, user.id);
  return done();
}

/** Put a done or skipped exercise back to pending (today only). */
export async function undoExercise(itemId: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!idSchema.safeParse(itemId).success) return { ok: false, error: "Invalid request" };
  const r = await ownTodayItem(user.id, itemId);
  if (!r.ok) return { ok: false, error: r.error };
  await prisma.workoutExercise.update({ where: { id: r.item.id }, data: { status: "pending", setsDone: 0, repsDone: null, secondsDone: null, completedAt: null } });
  if (r.item.session.status === "completed") {
    await prisma.workoutSession.updateMany({ where: { id: r.item.sessionId, userId: user.id }, data: { status: "paused", completedAt: null } });
  }
  return done();
}

/** Remember which demo athlete (female / male) to show in the exercise figures. */
export async function setDemoCharacter(character: string): Promise<ActionResult> {
  await requireUser();
  if (!isCharacter(character)) return { ok: false, error: "Choose the woman or the man" };
  (await cookies()).set(DEMO_COOKIE, character, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true });
  revalidatePath("/workout", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/admin/workouts");
  return { ok: true };
}
