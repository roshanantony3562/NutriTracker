/*
  Personalised workout recommendation engine (pure and deterministic).

  Input: the person's fitness profile plus body details. Output: a week of sessions
  (training days and rest days), each a list of exercises with sets, reps or time and rest.

  Personalisation, in order of precedence:
    1. Safety filters: reported limitations, low-impact triggers (age, BMI, heart, pregnancy),
       available equipment and the difficulty ceiling for the experience level are hard rules.
    2. Goal: session types across the week and the set/rep/rest prescription.
    3. Experience and activity level: volume, difficulty and rest.
    4. Time available: how many exercises fit, including warm-up and cool-down.
    5. Consistency: a small progression step after a fortnight of completed sessions.
  A seeded hash (user id + date) picks between equally suitable exercises, so two people
  with similar profiles still get different, varied sessions, and the same day is stable.
*/
import { addDays } from "@/lib/dates";
import type { ActivityLevel, Sex } from "@/lib/nutrition/personal";
import { type CustomDay, type CustomItem, WEEKDAYS } from "./custom";
import { EXERCISES, type ExerciseDef, getExercise, type Pattern } from "./exercises";
import type { ProgramWeek } from "./programs";
import {
  EXPERIENCE_LABEL,
  type Equipment,
  type Experience,
  FITNESS_GOAL_LABEL,
  type FitnessGoal,
  LIMITATION_LABEL,
  type Limitation,
  type Phase,
} from "./types";

export const ENGINE_VERSION = 1;

export interface WorkoutProfile {
  fitnessGoal: FitnessGoal;
  experience: Experience;
  minutesPerSession: number;
  daysPerWeek: number;
  equipment: Equipment[];
  limitations: Limitation[];
  age: number | null;
  sex: Sex | null;
  weightKg: number | null;
  heightCm: number | null;
  goalWeightKg: number | null;
  activityLevel: ActivityLevel | null;
  /** BodyProfile.specialNeeds: pregnancy, a diet-related medical condition or disordered eating history. */
  specialNeeds: boolean;
}

export interface PlannedExercise {
  slug: string;
  phase: Phase;
  sets: number;
  reps: number | null;
  durationSec: number | null;
  restSec: number;
  perSide: boolean;
  /** Estimated seconds including rests. */
  estSec: number;
  estKcal: number;
}

export type Focus = "full_body" | "upper" | "lower" | "cardio_core" | "circuit" | "endurance" | "core_mobility" | "recovery";

export interface PlannedDay {
  date: string;
  kind: "workout" | "rest";
  focus: Focus;
  title: string;
  intensity: "low" | "moderate" | "high";
  exercises: PlannedExercise[];
  estMinutes: number;
  estKcal: number;
}

export interface WeekPlan {
  weekStart: string;
  trainingDays: number;
  days: PlannedDay[];
  /** Why the plan looks the way it does, in plain words. */
  notes: string[];
  /** Safety messages to show prominently. */
  cautions: string[];
}

/* ------------------------------------------------------------------ */
/* Tables                                                              */
/* ------------------------------------------------------------------ */

const FOCUS: Record<Focus, { title: string; slots: Pattern[] }> = {
  full_body: { title: "Full body strength", slots: ["squat", "push", "hinge", "pull", "lunge", "core", "shoulders", "arms", "calf", "core"] },
  upper: { title: "Upper body", slots: ["push", "pull", "shoulders", "push", "arms", "pull", "core", "core"] },
  lower: { title: "Lower body", slots: ["squat", "hinge", "lunge", "calf", "squat", "core", "hinge", "lunge"] },
  cardio_core: { title: "Cardio & core", slots: ["cardio", "core", "cardio", "core", "cardio", "core", "cardio", "core"] },
  circuit: { title: "Fat-burn circuit", slots: ["cardio", "squat", "push", "cardio", "lunge", "core", "cardio", "hinge", "pull", "cardio"] },
  endurance: { title: "Endurance intervals", slots: ["cardio", "squat", "cardio", "push", "cardio", "lunge", "core", "cardio", "hinge"] },
  core_mobility: { title: "Core & mobility", slots: ["core", "mobility", "core", "stretch", "core", "mobility", "core", "stretch"] },
  recovery: { title: "Rest & recover", slots: [] },
};

/** Session types cycled across the training days of a week, by goal (and for splits, by day count). */
function rotation(goal: FitnessGoal, days: number): Focus[] {
  switch (goal) {
    case "weight_loss":
      return ["circuit", "cardio_core", "circuit", "lower", "cardio_core", "upper"];
    case "weight_gain":
    case "strength":
      return days <= 3 ? ["full_body"] : ["upper", "lower"];
    case "muscle_building":
      return days <= 3 ? ["full_body"] : ["upper", "lower", "upper", "lower", "full_body", "upper"];
    case "endurance":
      return ["endurance", "full_body", "endurance", "cardio_core", "endurance", "lower"];
    case "general_fitness":
      return ["full_body", "cardio_core", "full_body", "lower", "upper", "cardio_core"];
    case "maintain":
      return ["full_body", "cardio_core", "full_body", "full_body", "cardio_core", "full_body"];
  }
}

interface Rx {
  sets: number;
  reps: [number, number];
  time: [number, number];
  rest: number;
}
const GOAL_RX: Record<FitnessGoal, Rx> = {
  weight_loss: { sets: 2, reps: [12, 15], time: [30, 45], rest: 30 },
  weight_gain: { sets: 3, reps: [8, 12], time: [30, 40], rest: 75 },
  muscle_building: { sets: 3, reps: [8, 12], time: [30, 45], rest: 75 },
  strength: { sets: 4, reps: [5, 8], time: [25, 40], rest: 120 },
  general_fitness: { sets: 2, reps: [10, 12], time: [30, 40], rest: 45 },
  endurance: { sets: 2, reps: [15, 20], time: [40, 60], rest: 20 },
  maintain: { sets: 2, reps: [10, 12], time: [30, 40], rest: 45 },
};

/** Training days (0 = Monday) for each weekly count: rest days are spread out, Sunday is always rest. */
const SCHEDULE: Record<number, number[]> = { 1: [2], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };
const MAX_DAYS: Record<Experience, number> = { beginner: 4, intermediate: 5, advanced: 6 };
const MAX_DIFFICULTY: Record<Experience, 1 | 2 | 3> = { beginner: 1, intermediate: 2, advanced: 3 };

/** Movements avoided with a heart or blood-pressure condition (head-down or long breath-holding isometrics). */
const HEART_AVOID = new Set(["pike-push-up", "wall-sit", "burpees", "decline-push-up", "downward-dog", "hollow-hold", "dead-hang"]);

const TRANSITION_SEC = 10;
const REST_MET = 1.3;
const DEFAULT_WEIGHT = 70;

/* ------------------------------------------------------------------ */
/* Deterministic randomness                                            */
/* ------------------------------------------------------------------ */

export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
const rand = (s: string) => hash32(s) / 4294967296;

/* ------------------------------------------------------------------ */
/* Derived settings                                                    */
/* ------------------------------------------------------------------ */

export interface Settings {
  days: number;
  maxDifficulty: 1 | 2 | 3;
  preferredDifficulty: number;
  lowImpact: boolean;
  lowImpactReasons: string[];
  sets: number;
  reps: number;
  time: number;
  rest: number;
  intensity: "low" | "moderate" | "high";
  bmi: number | null;
}

export function deriveSettings(p: WorkoutProfile, progressStep = 0): Settings {
  const lim = new Set(p.limitations);
  const bmi = p.weightKg && p.heightCm ? Math.round((p.weightKg / (p.heightCm / 100) ** 2) * 10) / 10 : null;

  const lowImpactReasons: string[] = [];
  if (lim.has("no_jumping")) lowImpactReasons.push("you asked for no jumping");
  if (lim.has("heart")) lowImpactReasons.push("of the heart or blood pressure condition you reported");
  if (lim.has("pregnancy")) lowImpactReasons.push("of pregnancy or recent birth");
  if (p.age !== null && p.age >= 60) lowImpactReasons.push(`you're ${p.age}`);
  if (bmi !== null && bmi >= 30) lowImpactReasons.push("it's easier on the joints at your current weight");
  if (p.specialNeeds) lowImpactReasons.push("of the special needs noted in your body profile");
  const lowImpact = lowImpactReasons.length > 0;

  let maxDifficulty = MAX_DIFFICULTY[p.experience];
  if (lim.has("heart") || lim.has("pregnancy") || p.specialNeeds || (p.age !== null && p.age >= 65)) maxDifficulty = Math.min(maxDifficulty, 2) as 1 | 2;
  // Someone sedentary starts at the easy end even with past experience.
  if (p.activityLevel === "sedentary" && p.experience !== "advanced") maxDifficulty = 1;
  const preferredDifficulty = maxDifficulty;

  let days = Math.min(Math.max(1, Math.round(p.daysPerWeek)), MAX_DAYS[p.experience]);
  if (p.experience === "beginner" && p.activityLevel === "sedentary") days = Math.min(days, 3);
  if (lim.has("heart") || lim.has("pregnancy") || p.specialNeeds) days = Math.min(days, 4);

  const rx = GOAL_RX[p.fitnessGoal];
  const pick = (r: [number, number]) => (p.experience === "beginner" ? r[0] : p.experience === "advanced" ? r[1] : Math.round((r[0] + r[1]) / 2));
  let sets = p.experience === "beginner" ? Math.max(2, rx.sets - 1) : p.experience === "advanced" ? Math.min(5, rx.sets + 1) : rx.sets;
  let reps = pick(rx.reps);
  let time = pick(rx.time);
  let rest = rx.rest + (p.experience === "beginner" ? 15 : p.experience === "advanced" ? -10 : 0);
  // Very low reps suit loaded lifts; with bodyweight, beginners need enough reps to practise the movement.
  if (p.experience === "beginner") reps = Math.max(reps, 8);
  if (p.activityLevel === "sedentary") {
    reps = Math.max(6, reps - 2);
    time = Math.max(20, time - 5);
    sets = Math.min(sets, 2);
  } else if (p.activityLevel === "very" || p.activityLevel === "extreme") {
    reps += 2;
    time += 5;
  }
  if (p.age !== null && p.age >= 50) rest += 15;
  if (lim.has("heart") || lim.has("pregnancy")) {
    rest += 15;
    sets = Math.min(sets, 2);
  }
  // Progression: a couple more reps or seconds once the person has been consistent.
  const step = Math.max(0, Math.min(2, Math.round(progressStep)));
  reps += step * 2;
  time += step * 5;
  rest = Math.max(15, rest);

  const intensity: Settings["intensity"] =
    p.experience === "beginner" || lowImpact || p.activityLevel === "sedentary"
      ? "low"
      : p.experience === "advanced" && ["strength", "endurance", "weight_loss", "muscle_building"].includes(p.fitnessGoal)
        ? "high"
        : "moderate";

  return { days, maxDifficulty, preferredDifficulty, lowImpact, lowImpactReasons, sets, reps, time, rest, intensity, bmi };
}

/**
 * Settings for one week of a program. The program sets the work; everything about the person (level, impact, fewer sets and longer
 * rests with a heart condition or in pregnancy, fewer days while starting out) stays in force.
 */
export function programSettings(p: WorkoutProfile, { program, block }: ProgramWeek): Settings {
  const s = deriveSettings({ ...p, fitnessGoal: program.goal, daysPerWeek: program.days });
  const lim = new Set(p.limitations);
  const careful = lim.has("heart") || lim.has("pregnancy");
  const sets = Math.min(block.sets, careful || p.activityLevel === "sedentary" ? 2 : p.experience === "beginner" ? 3 : 5);
  const rest = block.rest + (careful ? 15 : 0) + (p.age !== null && p.age >= 50 ? 15 : 0);
  const lowImpactReasons = program.lowImpact && !s.lowImpact ? ["this program has no jumping"] : s.lowImpactReasons;
  return { ...s, sets, reps: block.reps, time: block.time, rest, lowImpact: s.lowImpact || !!program.lowImpact, lowImpactReasons, intensity: program.lowImpact ? "low" : s.intensity };
}

/** Hard safety and practicality rules: an exercise failing any of them is never recommended. */
export function isAllowed(e: ExerciseDef, p: WorkoutProfile, s: Settings): boolean {
  const lim = new Set(p.limitations);
  if (e.equipment.some((q) => !p.equipment.includes(q))) return false;
  if (e.stress.some((j) => lim.has(j))) return false;
  if (e.difficulty > s.maxDifficulty) return false;
  if (s.lowImpact && e.impact === "high") return false;
  if (lim.has("no_floor") && e.position !== "standing") return false;
  if (lim.has("pregnancy") && (e.position === "supine" || e.position === "prone")) return false;
  if (lim.has("heart") && HEART_AVOID.has(e.slug)) return false;
  return true;
}

/* ------------------------------------------------------------------ */
/* Building a session                                                  */
/* ------------------------------------------------------------------ */

function workSeconds(e: ExerciseDef, reps: number | null, duration: number | null): number {
  const sides = e.perSide ? 2 : 1;
  return e.mode === "time" ? (duration ?? 30) * sides : (reps ?? 10) * e.tempo * sides;
}

function kcalFor(e: ExerciseDef, workSec: number, restSec: number, weightKg: number): number {
  const perMin = (met: number) => (met * 3.5 * weightKg) / 200;
  return Math.round((perMin(e.met) * workSec) / 60 + (perMin(REST_MET) * restSec) / 60);
}

function prescribe(e: ExerciseDef, phase: Phase, s: Settings, weightKg: number, sets = phase === "main" ? s.sets : 1, gentleSec = 40): PlannedExercise {
  const isTime = e.mode === "time";
  let duration: number | null = null;
  let reps: number | null = null;
  if (phase !== "main") duration = isTime ? gentleSec : null;
  if (phase !== "main" && !isTime) reps = e.perSide ? 6 : 10;
  if (phase === "main") {
    if (isTime) duration = e.patterns.includes("cardio") ? s.time : Math.max(20, s.time - 5);
    else reps = e.perSide ? Math.max(5, Math.round(s.reps * 0.7)) : s.reps;
  }
  return priced(e, phase, sets, reps, duration, phase === "main" ? s.rest : 0, weightKg);
}

/** Adds the time and calorie estimates to a prescription. */
function priced(e: ExerciseDef, phase: Phase, sets: number, reps: number | null, duration: number | null, restSec: number, weightKg: number): PlannedExercise {
  const work = workSeconds(e, reps, duration) * sets;
  const rests = restSec * sets;
  return {
    slug: e.slug,
    phase,
    sets,
    reps,
    durationSec: duration,
    restSec,
    perSide: !!e.perSide,
    estSec: work + rests + TRANSITION_SEC,
    estKcal: kcalFor(e, work, rests, weightKg),
  };
}

function choose(pool: ExerciseDef[], s: Settings, seed: string, used: Set<string>, scoreBonus: (e: ExerciseDef) => number = () => 0): ExerciseDef | null {
  let best: ExerciseDef | null = null;
  let bestScore = -Infinity;
  for (const e of pool) {
    if (used.has(e.slug)) continue;
    // Prefer the hardest variation the person is ready for; the seeded jitter varies the pick between days and people.
    const score = -Math.abs(s.preferredDifficulty - e.difficulty) * 1.5 + scoreBonus(e) + rand(`${seed}|${e.slug}`) * 1.2;
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

export function buildSession(p: WorkoutProfile, s: Settings, focus: Focus, date: string, seed: string): PlannedExercise[] {
  const weight = p.weightKg ?? DEFAULT_WEIGHT;
  const allowed = EXERCISES.filter((e) => isAllowed(e, p, s));
  const used = new Set<string>();
  const out: PlannedExercise[] = [];
  const m = p.minutesPerSession;

  if (focus === "recovery") {
    // Optional active recovery: gentle mobility only.
    const pool = allowed.filter((e) => e.patterns.includes("mobility") || e.patterns.includes("stretch"));
    for (let i = 0; i < 3; i++) {
      const e = choose(pool, { ...s, preferredDifficulty: 1 }, `${seed}|${date}|rec${i}`, used);
      if (!e) break;
      used.add(e.slug);
      out.push(prescribe(e, "cooldown", s, weight, 1, 45));
    }
    return out;
  }

  const warmCount = m <= 15 ? 2 : m <= 30 ? 3 : 4;
  const warmSec = m <= 15 ? 30 : 40;
  const coolCount = m <= 15 ? 1 : m <= 30 ? 2 : 3;
  const coolSec = 30;

  // Warm-up: a pulse raiser first, then mobility.
  const warmPool = allowed.filter((e) => e.phases.includes("warmup") && e.difficulty === 1);
  const warm: PlannedExercise[] = [];
  for (let i = 0; i < warmCount; i++) {
    const wantCardio = i === 0;
    const e = choose(warmPool, { ...s, preferredDifficulty: 1 }, `${seed}|${date}|w${i}`, used, (x) => (wantCardio ? (x.patterns.includes("cardio") ? 3 : 0) : x.patterns.includes("mobility") ? 1 : 0));
    if (!e) break;
    used.add(e.slug);
    warm.push(prescribe(e, "warmup", s, weight, 1, warmSec));
  }

  const coolPool = allowed.filter((e) => e.phases.includes("cooldown"));
  const cool: PlannedExercise[] = [];
  for (let i = 0; i < coolCount; i++) {
    const e = choose(coolPool, { ...s, preferredDifficulty: 1 }, `${seed}|${date}|c${i}`, used);
    if (!e) break;
    used.add(e.slug);
    cool.push(prescribe(e, "cooldown", s, weight, 1, coolSec));
  }

  // Main block: walk the focus slots, adding exercises while they fit in the time left.
  const budget = m * 60 - [...warm, ...cool].reduce((t, x) => t + x.estSec, 0);
  const main: PlannedExercise[] = [];
  let spent = 0;
  const slots = FOCUS[focus].slots;
  let misses = 0;
  for (let i = 0; i < slots.length * 2 && main.length < 10 && misses < 3; i++) {
    const pattern = slots[i % slots.length];
    const strengthDay = focus === "full_body" || focus === "upper" || focus === "lower";
    const pool = allowed.filter(
      // On strength days a cardio move never fills a strength slot (shadow boxing is not a shoulder exercise).
      (e) => (e.phases.includes("main") || (focus === "core_mobility" && (pattern === "mobility" || pattern === "stretch"))) && e.patterns.includes(pattern) && !(strengthDay && pattern !== "cardio" && e.patterns.includes("cardio")),
    );
    const e = choose(pool, s, `${seed}|${date}|m${i}`, used, (x) => {
      let bonus = s.lowImpact && x.impact === "low" ? 0.5 : 0;
      // A strength slot prefers a pure strength move over a cardio move that also matches the pattern.
      if (pattern !== "cardio" && x.patterns.includes("cardio")) bonus -= 2.5;
      return bonus;
    });
    if (!e) continue;
    let rx = prescribe(e, "main", s, weight);
    // Too long for what's left: try fewer sets before giving up on this slot.
    while (spent + rx.estSec > budget && rx.sets > 1) rx = prescribe(e, "main", s, weight, rx.sets - 1);
    if (spent + rx.estSec > budget && main.length >= 2) {
      misses++;
      continue;
    }
    used.add(e.slug);
    main.push(rx);
    spent += rx.estSec;
  }
  out.push(...warm, ...main, ...cool);
  return out;
}

/* ------------------------------------------------------------------ */
/* Days people set up themselves                                       */
/* ------------------------------------------------------------------ */

const isCareful = (p: WorkoutProfile) => p.limitations.includes("heart") || p.limitations.includes("pregnancy") || p.specialNeeds || (p.age !== null && p.age >= 65);

/** With a heart condition or in pregnancy a custom day keeps the automatic plan's limit of 2 sets. */
export const maxCustomSets = (p: WorkoutProfile): number => (p.limitations.includes("heart") || p.limitations.includes("pregnancy") ? 2 : 6);

/**
 * Exercises someone may put in their own day. Their choice can be harder than their level, but the health rules
 * (limitations, impact, the difficulty cap that goes with a condition or age) and their equipment still apply.
 */
export function customChoices(p: WorkoutProfile, s: Settings): ExerciseDef[] {
  const free: Settings = { ...s, maxDifficulty: isCareful(p) ? 2 : 3 };
  return EXERCISES.filter((e) => isAllowed(e, p, free));
}

/** The numbers an exercise starts with when it's added to a day. */
export function customDefaults(e: ExerciseDef, p: WorkoutProfile, s: Settings, phase: Phase): CustomItem {
  const { slug, sets, reps, durationSec, restSec } = prescribe(e, phase, s, p.weightKg ?? DEFAULT_WEIGHT);
  return { slug, phase, sets: Math.min(sets, maxCustomSets(p)), reps, durationSec, restSec };
}

export function priceItem(x: CustomItem, weightKg: number | null): PlannedExercise | null {
  const e = getExercise(x.slug);
  return e ? priced(e, x.phase, x.sets, x.reps, x.durationSec, x.restSec, weightKg ?? DEFAULT_WEIGHT) : null;
}

const totals = (xs: PlannedExercise[]) => ({ estMinutes: Math.max(1, Math.round(xs.reduce((t, x) => t + x.estSec, 0) / 60)), estKcal: xs.reduce((t, x) => t + x.estKcal, 0) });

/** A suggested workout for any day, to start from when a rest day becomes a training day. */
export function suggestDay(p: WorkoutProfile, s: Settings, date: string, seed: string): { title: string; items: CustomItem[] } {
  const items = buildSession(p, s, "full_body", date, seed).map(({ slug, phase, sets, reps, durationSec, restSec }) => ({ slug, phase, sets, reps, durationSec, restSec }));
  return { title: FOCUS.full_body.title, items };
}

/** Put the person's own days over the generated ones. Returns notes about what was done and what had to be left out. */
function applyCustom(p: WorkoutProfile, s: Settings, days: PlannedDay[], seed: string, custom: CustomDay[]): string[] {
  const allowed = new Set(customChoices(p, s).map((e) => e.slug));
  const mine: string[] = [];
  const notes: string[] = [];
  for (const c of [...custom].sort((a, b) => a.weekday - b.weekday)) {
    const day = days[c.weekday];
    if (!day) continue;
    const name = WEEKDAYS[c.weekday];
    if (c.kind === "rest") {
      const exercises = buildSession(p, s, "recovery", day.date, seed);
      Object.assign(day, { kind: "rest", focus: "recovery", title: FOCUS.recovery.title, intensity: "low", exercises, ...totals(exercises) });
      mine.push(name);
      continue;
    }
    // The profile may have changed since the day was saved: what's no longer suitable stays out.
    const ok = c.items.filter((x) => allowed.has(x.slug));
    const out = c.items.filter((x) => !allowed.has(x.slug)).map((x) => getExercise(x.slug)?.name ?? x.slug);
    if (out.length) notes.push(`Left out of your ${name}, because of your current limitations or equipment: ${joinAnd(out)}.`);
    if (!ok.length) {
      notes.push(`Nothing in your own ${name} suits your profile right now, so that day is automatic.`);
      continue;
    }
    const exercises = ok.flatMap((x) => priceItem({ ...x, sets: Math.min(x.sets, maxCustomSets(p)) }, p.weightKg) ?? []);
    Object.assign(day, { kind: "workout", focus: day.kind === "workout" ? day.focus : "full_body", title: c.title || "My workout", intensity: s.intensity, exercises, ...totals(exercises) });
    mine.push(name);
  }
  if (mine.length) notes.unshift(`You set up ${joinAnd(mine)} yourself. ${mine.length === 1 ? "It stays" : "They stay"} the same every week${mine.length < 7 ? "; the other days adjust automatically" : ""}.`);
  return notes;
}

/* ------------------------------------------------------------------ */
/* The week                                                            */
/* ------------------------------------------------------------------ */

/** Monday of the week containing `iso` (dates are plain YYYY-MM-DD). */
export function weekStartOf(iso: string): string {
  const dow = (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7; // 0 = Monday
  return addDays(iso, -dow);
}

export function generateWeek(p: WorkoutProfile, weekStart: string, seed: string, progressStep = 0, following?: ProgramWeek | null, custom: CustomDay[] = []): WeekPlan {
  const s = following ? programSettings(p, following) : deriveSettings(p, progressStep);
  const trainIdx = SCHEDULE[s.days] ?? SCHEDULE[3];
  const rot = following ? following.program.rotation : rotation(p.fitnessGoal, s.days);
  const days: PlannedDay[] = [];
  let n = 0;
  for (let d = 0; d < 7; d++) {
    const date = addDays(weekStart, d);
    const training = trainIdx.includes(d);
    const focus: Focus = training ? rot[n++ % rot.length] : "recovery";
    const exercises = buildSession(p, s, focus, date, seed);
    days.push({
      date,
      kind: training ? "workout" : "rest",
      focus,
      title: FOCUS[focus].title,
      intensity: training ? s.intensity : "low",
      exercises,
      ...totals(exercises),
    });
  }
  const notes = following ? explainProgram(p, s, following) : explain(p, s, progressStep);
  if (!custom.length) return { weekStart, trainingDays: s.days, days, notes, cautions: cautions(p) };
  const own = applyCustom(p, s, days, seed, custom);
  const trainingDays = days.filter((d) => d.kind === "workout").length;
  // The usual line about training days no longer holds when the person's own days change the count.
  const rest = trainingDays === s.days ? notes : notes.filter((n) => !n.startsWith(`${s.days} training days`));
  if (trainingDays > s.days) own.push(`${trainingDays} training days a week, more than the ${s.days} we'd suggest for you now. Take a rest day whenever you feel worn out.`);
  return { weekStart, trainingDays, days, notes: [...own, ...rest], cautions: cautions(p) };
}

function explainProgram(p: WorkoutProfile, s: Settings, { program, week, block }: ProgramWeek): string[] {
  const notes = [`${program.name}, week ${week} of ${program.weeks} (${block.name}): ${s.sets} sets of ${s.reps} reps or ${s.time} s, about ${s.rest} s rest.`];
  notes.push("Exercises are chosen for your level, equipment and limitations. Stop each set with 2–3 good repetitions left.");
  if (s.days < program.days) notes.push(`${s.days} training days instead of ${program.days}, so your body has time to recover at this stage.`);
  else notes.push(`${s.days} training days a week, with rest days in between.`);
  if (p.minutesPerSession < program.minutes) notes.push(`Your sessions are ${p.minutesPerSession} minutes. This program was planned for ${program.minutes}, so you get part of its work.`);
  if (s.lowImpact) notes.push(`Low-impact moves only, because ${joinAnd(s.lowImpactReasons)}.`);
  const joints = p.limitations.filter((l) => !["no_jumping", "heart", "pregnancy"].includes(l));
  if (joints.length) notes.push(`Exercises that load these areas are left out: ${joinAnd(joints.map((l) => LIMITATION_LABEL[l].toLowerCase()))}.`);
  if (!p.equipment.length) notes.push("No equipment listed, so strength work uses bodyweight.");
  return notes;
}

function explain(p: WorkoutProfile, s: Settings, step: number): string[] {
  const notes: string[] = [];
  notes.push(`Built for ${FITNESS_GOAL_LABEL[p.fitnessGoal].toLowerCase()}: ${goalLine(p.fitnessGoal, s)}.`);
  const diff = s.maxDifficulty === 1 ? "beginner-friendly variations only" : s.maxDifficulty === 2 ? "beginner and intermediate variations" : "variations up to advanced";
  notes.push(`${EXPERIENCE_LABEL[p.experience]} level: ${diff}, about ${s.rest} s rest between sets.`);
  if (s.days < p.daysPerWeek) notes.push(`${s.days} training days a week (you asked for ${p.daysPerWeek}): we cap it so your body has time to recover at this stage.`);
  else notes.push(`${s.days} training days a week, with rest days in between.`);
  notes.push(`Each session fits in about ${p.minutesPerSession} minutes, warm-up and cool-down included.`);
  if (s.lowImpact) notes.push(`Low-impact moves only, because ${joinAnd(s.lowImpactReasons)}.`);
  const joints = p.limitations.filter((l) => !["no_jumping", "heart", "pregnancy"].includes(l));
  if (joints.length) notes.push(`Exercises that load these areas are left out: ${joinAnd(joints.map((l) => LIMITATION_LABEL[l].toLowerCase()))}.`);
  if (p.activityLevel === "sedentary") notes.push("You're mostly sitting during the day, so we start gently and build up.");
  if (p.weightKg && p.goalWeightKg && Math.abs(p.weightKg - p.goalWeightKg) >= 1) {
    const diffKg = Math.round(Math.abs(p.weightKg - p.goalWeightKg) * 10) / 10;
    notes.push(`${diffKg} kg to your goal weight: training supports it, but food makes the bigger difference. See your nutrition targets.`);
  }
  if (step > 0) notes.push(`Progressing: +${step * 2} reps / +${step * 5} s on timed moves, because you've been consistent.`);
  if (!p.equipment.includes("dumbbells")) notes.push("No dumbbells listed, so strength work uses bodyweight.");
  return notes;
}

function goalLine(g: FitnessGoal, s: Settings): string {
  switch (g) {
    case "weight_loss":
      return `circuits mixing cardio and strength, ${s.reps} reps with short rests`;
    case "weight_gain":
      return `strength work at ${s.reps} reps with longer rests and little cardio`;
    case "muscle_building":
      return `${s.sets} sets of about ${s.reps} reps, splitting the body across days when you train often`;
    case "strength":
      return `harder variations, ${s.sets} sets of ${s.reps} reps and long rests`;
    case "endurance":
      return `timed intervals of ${s.time} s and high reps with short rests`;
    case "general_fitness":
      return "a balanced mix of strength, cardio and mobility";
    case "maintain":
      return "steady, moderate sessions to keep your current fitness";
  }
}

function cautions(p: WorkoutProfile): string[] {
  const c: string[] = [];
  if (p.limitations.includes("heart")) c.push("You reported a heart or blood pressure condition. Please get your doctor's OK before starting, keep the effort conversational and stop if you feel chest pain, dizziness or unusual breathlessness.");
  if (p.limitations.includes("pregnancy")) c.push("During pregnancy and after birth, check with your doctor or midwife first. Back-lying and face-down moves are left out; stop if anything feels wrong.");
  if (p.specialNeeds && !p.limitations.includes("pregnancy") && !p.limitations.includes("heart")) c.push("Your body profile notes special health needs. Please check with your doctor that this plan suits you.");
  if (p.age !== null && p.age < 18) c.push("This plan is written for adults. Teenagers should train with an adult's or coach's guidance.");
  return c;
}

function joinAnd(xs: string[]): string {
  if (xs.length <= 1) return xs.join("");
  return `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

/** A stable fingerprint of everything that shapes the plan: a change means the plan is regenerated. */
export function profileFingerprint(p: WorkoutProfile, progressStep: number, following?: ProgramWeek | null, custom: CustomDay[] = []): string {
  const key = JSON.stringify({
    v: ENGINE_VERSION,
    g: p.fitnessGoal,
    e: p.experience,
    m: p.minutesPerSession,
    d: p.daysPerWeek,
    q: [...p.equipment].sort(),
    l: [...p.limitations].sort(),
    a: p.age,
    s: p.sex,
    w: p.weightKg !== null ? Math.round(p.weightKg) : null,
    h: p.heightCm !== null ? Math.round(p.heightCm) : null,
    gw: p.goalWeightKg !== null ? Math.round(p.goalWeightKg) : null,
    al: p.activityLevel,
    sn: p.specialNeeds,
    ps: progressStep,
    // Only there while following a program, so plans made before programs existed keep their fingerprint.
    ...(following ? { pg: `${following.program.slug}:${following.week}` } : {}),
    ...(custom.length ? { cu: [...custom].sort((a, b) => a.weekday - b.weekday) } : {}),
  });
  return hash32(key).toString(36);
}

/** Default fitness goal from the nutrition weight goal, for people who haven't chosen one yet. */
export function goalFromWeightGoal(w: string | null | undefined): FitnessGoal {
  return w === "lose" ? "weight_loss" : w === "gain" ? "weight_gain" : "general_fitness";
}
