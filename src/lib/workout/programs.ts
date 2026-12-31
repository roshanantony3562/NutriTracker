/*
  Multi-week programs (session 19). Written for this app from published guidelines, not copied from anyone's plan and not
  reviewed by a trainer: never call them certified. The engine still picks the exercises, so a person's equipment, level and
  limitations always apply. Numbers follow the sources below; see `sources` on each program.
*/
import { addDays } from "@/lib/dates";
import type { Focus } from "./engine";
import type { Experience, FitnessGoal } from "./types";

export const SOURCES = {
  acsm: {
    name: "ACSM position stand on resistance training, 2026",
    url: "https://doi.org/10.1249/MSS.0000000000003897",
    says: "Strength: train at least 2 days a week with 2–3 heavy sets per exercise through the full range. Muscle size: at least 10 sets a week per muscle group. Stopping 2–3 repetitions before failure is enough effort.",
  },
  who: {
    name: "WHO guidelines on physical activity, 2020",
    url: "https://www.who.int/publications/i/item/9789240015128",
    says: "Adults: 150–300 minutes of moderate activity a week, plus work for all major muscle groups on 2 or more days.",
  },
} as const;
export type SourceKey = keyof typeof SOURCES;

/** What to do during a block of weeks. Each block asks for a little more than the one before. */
export interface Block {
  /** Last week of the block, counted from 1. */
  until: number;
  name: string;
  sets: number;
  reps: number;
  /** Seconds for timed moves. */
  time: number;
  /** Seconds between sets. */
  rest: number;
}

export interface Program {
  slug: string;
  name: string;
  summary: string;
  bestFor: string;
  level: Experience;
  goal: FitnessGoal;
  weeks: number;
  days: number;
  /** Session length the volume was planned for. */
  minutes: number;
  /** Session types, cycled through the training days of a week. */
  rotation: Focus[];
  blocks: Block[];
  lowImpact?: boolean;
  /** Exercise shown on the program's card. */
  cover: string;
  sources: SourceKey[];
}

export const PROGRAMS: Program[] = [
  {
    slug: "beginner-full-body",
    name: "Beginner Full Body",
    summary: "Learn the main movements, then slowly add repetitions and a third set.",
    bestFor: "Your first weeks of training, or coming back after a long break",
    level: "beginner",
    goal: "general_fitness",
    weeks: 6,
    days: 3,
    minutes: 30,
    rotation: ["full_body"],
    blocks: [
      { until: 2, name: "Learn", sets: 2, reps: 8, time: 25, rest: 60 },
      { until: 4, name: "Build", sets: 2, reps: 10, time: 30, rest: 60 },
      { until: 6, name: "Grow", sets: 3, reps: 10, time: 35, rest: 60 },
    ],
    cover: "chair-squat",
    sources: ["acsm", "who"],
  },
  {
    slug: "fat-loss",
    name: "Fat Loss",
    summary: "Circuits that mix strength with cardio, with rests that get shorter as you get fitter.",
    bestFor: "Burning more energy while keeping muscle, next to your calorie goal",
    level: "beginner",
    goal: "weight_loss",
    weeks: 8,
    days: 4,
    minutes: 30,
    rotation: ["circuit", "full_body", "cardio_core", "circuit"],
    blocks: [
      { until: 2, name: "Start", sets: 2, reps: 10, time: 30, rest: 45 },
      { until: 5, name: "Build", sets: 2, reps: 12, time: 35, rest: 40 },
      { until: 8, name: "Push", sets: 3, reps: 12, time: 40, rest: 30 },
    ],
    cover: "skaters",
    sources: ["who", "acsm"],
  },
  {
    slug: "muscle-building",
    name: "Muscle Building",
    summary: "Upper and lower body days with more sets each block, so every muscle group gets enough work.",
    bestFor: "Adding size, once you know the basic movements",
    level: "intermediate",
    goal: "muscle_building",
    weeks: 8,
    days: 4,
    minutes: 60,
    rotation: ["upper", "lower"],
    blocks: [
      { until: 2, name: "Base", sets: 3, reps: 10, time: 35, rest: 75 },
      { until: 5, name: "Volume", sets: 4, reps: 10, time: 40, rest: 75 },
      { until: 7, name: "Peak", sets: 4, reps: 12, time: 45, rest: 60 },
      { until: 8, name: "Easy week", sets: 2, reps: 10, time: 30, rest: 75 },
    ],
    cover: "floor-press",
    sources: ["acsm"],
  },
  {
    slug: "strength",
    name: "Strength",
    summary: "Harder exercises, fewer repetitions and long rests. Choose weights that leave 2–3 repetitions in reserve.",
    bestFor: "Getting stronger with dumbbells, bands or a pull-up bar",
    level: "intermediate",
    goal: "strength",
    weeks: 8,
    days: 3,
    minutes: 45,
    rotation: ["full_body"],
    blocks: [
      { until: 3, name: "Base", sets: 3, reps: 8, time: 30, rest: 90 },
      { until: 7, name: "Heavy", sets: 3, reps: 5, time: 35, rest: 120 },
      { until: 8, name: "Easy week", sets: 2, reps: 6, time: 25, rest: 90 },
    ],
    cover: "pull-up",
    sources: ["acsm"],
  },
  {
    slug: "core-mobility",
    name: "Core & Mobility",
    summary: "Steady core work between slow mobility moves and stretches.",
    bestFor: "Long hours at a desk, stiff hips and shoulders, or an easier month",
    level: "beginner",
    goal: "general_fitness",
    weeks: 4,
    days: 3,
    minutes: 20,
    rotation: ["core_mobility"],
    blocks: [
      { until: 2, name: "Loosen up", sets: 2, reps: 8, time: 30, rest: 30 },
      { until: 4, name: "Hold longer", sets: 2, reps: 10, time: 40, rest: 30 },
    ],
    lowImpact: true,
    cover: "bird-dog",
    sources: ["who"],
  },
  {
    slug: "low-impact",
    name: "Low Impact",
    summary: "Strength and gentle cardio with no jumping at all.",
    bestFor: "Sensitive joints, higher body weight, or neighbours downstairs",
    level: "beginner",
    goal: "maintain",
    weeks: 6,
    days: 3,
    minutes: 30,
    rotation: ["full_body", "cardio_core", "full_body"],
    blocks: [
      { until: 2, name: "Ease in", sets: 2, reps: 8, time: 30, rest: 60 },
      { until: 4, name: "Build", sets: 2, reps: 10, time: 35, rest: 50 },
      { until: 6, name: "Steady", sets: 3, reps: 10, time: 40, rest: 45 },
    ],
    lowImpact: true,
    cover: "step-jacks",
    sources: ["who", "acsm"],
  },
];

const BY_SLUG = new Map(PROGRAMS.map((p) => [p.slug, p]));
export const getProgram = (slug: string | null | undefined): Program | undefined => (slug ? BY_SLUG.get(slug) : undefined);

/** A program and the week of it being planned. */
export interface ProgramWeek {
  program: Program;
  /** From 1. */
  week: number;
  block: Block;
}

/**
 * The Monday week 1 is counted from. Someone who starts on Thursday or later trains from week 1 straight away, and still gets
 * the whole of week 1 from the next Monday.
 */
export function programStart(today: string, weekStart: string): string {
  return today >= addDays(weekStart, 3) ? addDays(weekStart, 7) : weekStart;
}

/** Which week of the program a calendar week is (week 1 before it begins), or null once it is over. Both dates are Mondays. */
export function programWeek(program: Program, startWeek: string, weekStart: string): ProgramWeek | null {
  let week = 1;
  for (let d = startWeek; d < weekStart; d = addDays(d, 7)) week++;
  if (week > program.weeks) return null;
  return { program, week, block: program.blocks.find((b) => week <= b.until)! };
}
