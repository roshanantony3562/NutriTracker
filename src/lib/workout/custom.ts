/* A person's own version of a weekday. No custom day: that weekday follows the automatic plan or program. */
import { z } from "zod";
import { getExercise } from "./exercises";

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

export const LIMITS = { items: 20, sets: 6, reps: 50, minSec: 10, maxSec: 300, rest: 240, title: 40 } as const;

const itemSchema = z
  .object({
    slug: z.string().max(64),
    phase: z.enum(["warmup", "main", "cooldown"]),
    sets: z.number().int().min(1).max(LIMITS.sets),
    reps: z.number().int().min(1).max(LIMITS.reps).nullable(),
    durationSec: z.number().int().min(LIMITS.minSec).max(LIMITS.maxSec).nullable(),
    restSec: z.number().int().min(0).max(LIMITS.rest),
  })
  // Counted moves have reps and timed moves have seconds, never both.
  .refine((x) => {
    const e = getExercise(x.slug);
    return !!e && (e.mode === "time" ? x.durationSec !== null && x.reps === null : x.reps !== null && x.durationSec === null);
  }, "One of the exercises isn't valid");
export type CustomItem = z.infer<typeof itemSchema>;

export const customDaySchema = z
  .object({
    weekday: z.number().int().min(0).max(6),
    kind: z.enum(["workout", "rest"]),
    title: z.string().trim().max(LIMITS.title, `Keep the name under ${LIMITS.title} characters`),
    items: z.array(itemSchema).max(LIMITS.items, `Keep it to ${LIMITS.items} exercises a day`),
  })
  .refine((d) => d.kind === "rest" || d.items.length > 0, "Add at least one exercise, or make it a rest day")
  .refine((d) => new Set(d.items.map((x) => x.slug)).size === d.items.length, "Each exercise can be in a day only once");
export type CustomDay = z.infer<typeof customDaySchema>;

/** What the editor sends: a custom day, or a weekday going back to the automatic plan. */
export const customChangesSchema = z
  .array(z.object({ weekday: z.number().int().min(0).max(6), day: customDaySchema.nullable() }).refine((c) => !c.day || c.day.weekday === c.weekday, "Invalid request"))
  .min(1)
  .max(7)
  .refine((cs) => new Set(cs.map((c) => c.weekday)).size === cs.length, "Invalid request");
export type CustomChange = z.infer<typeof customChangesSchema>[number];
