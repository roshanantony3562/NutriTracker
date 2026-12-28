"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/actions/auth";
import { saveFitnessProfile } from "@/app/actions/workout";
import type { FitnessFormValues } from "@/lib/workout/data";
import {
  DAYS_PER_WEEK,
  EQUIPMENT,
  EQUIPMENT_LABEL,
  EXPERIENCE_HINT,
  EXPERIENCE_LABEL,
  EXPERIENCE_LEVELS,
  FITNESS_GOAL_HINT,
  FITNESS_GOAL_LABEL,
  FITNESS_GOALS,
  LIMITATION_LABEL,
  LIMITATIONS,
  SESSION_MINUTES,
} from "@/lib/workout/types";
import { useNudge } from "@/components/saving";

const PICK =
  "cursor-pointer has-[:checked]:bg-accent has-[:checked]:text-accent-ink has-[:checked]:ring-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent";
const CARD =
  "flex cursor-pointer flex-col gap-0.5 rounded-2xl bg-surface p-3 ring-1 ring-line-strong transition hover:ring-accent has-[:checked]:bg-accent-soft has-[:checked]:ring-2 has-[:checked]:ring-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent";

export function FitnessProfileForm({ values, setup = false }: { values: FitnessFormValues; setup?: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveFitnessProfile, undefined);
  useNudge(pending);
  return (
    <form action={action} className="space-y-7">
      {setup && <input type="hidden" name="setup" value="1" />}

      <fieldset>
        <legend className="mb-2 text-ui font-semibold text-ink">What&apos;s your main fitness goal?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {FITNESS_GOALS.map((g) => (
            <label key={g} className={CARD}>
              <input type="radio" name="fitnessGoal" value={g} defaultChecked={values.fitnessGoal === g} required className="sr-only" />
              <span className="text-ui font-semibold text-ink">{FITNESS_GOAL_LABEL[g]}</span>
              <span className="text-small leading-snug text-muted">{FITNESS_GOAL_HINT[g]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-ui font-semibold text-ink">Your experience</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {EXPERIENCE_LEVELS.map((x) => (
            <label key={x} className={CARD}>
              <input type="radio" name="experience" value={x} defaultChecked={values.experience === x} required className="sr-only" />
              <span className="text-ui font-semibold text-ink">{EXPERIENCE_LABEL[x]}</span>
              <span className="text-small leading-snug text-muted">{EXPERIENCE_HINT[x]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-6 sm:grid-cols-2">
        <fieldset>
          <legend className="mb-2 text-ui font-semibold text-ink">Time per workout</legend>
          <div className="grid grid-cols-3 gap-2">
            {SESSION_MINUTES.map((m) => (
              <label key={m} className={`pick px-2 ${PICK}`}>
                <input type="radio" name="minutesPerSession" value={m} defaultChecked={values.minutesPerSession === m} required className="sr-only" />
                {m} min
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-ui font-semibold text-ink">Workout days per week</legend>
          <div className="grid grid-cols-5 gap-2">
            {DAYS_PER_WEEK.map((d) => (
              <label key={d} className={`pick px-1 ${PICK}`}>
                <input type="radio" name="daysPerWeek" value={d} defaultChecked={values.daysPerWeek === d} required className="sr-only" />
                {d}
              </label>
            ))}
          </div>
          <p className="hint">Beginners are capped at 4 so there&apos;s time to recover.</p>
        </fieldset>
      </div>

      <fieldset>
        <legend className="mb-1 text-ui font-semibold text-ink">Equipment you have</legend>
        <p className="mb-2 text-small text-muted">Leave both unticked for bodyweight-only workouts.</p>
        <div className="flex flex-wrap gap-2">
          {EQUIPMENT.map((q) => (
            <label key={q} className={`pick ${PICK}`}>
              <input type="checkbox" name="equipment" value={q} defaultChecked={values.equipment.includes(q)} className="sr-only" />
              {EQUIPMENT_LABEL[q]}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-ui font-semibold text-ink">Physical limitations</legend>
        <p className="mb-2 text-small leading-snug text-muted">Tick anything that applies. Exercises that could aggravate it are never recommended.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {LIMITATIONS.map((l) => (
            <label key={l} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-surface px-3.5 py-2 text-ui ring-1 ring-line-strong transition hover:ring-accent has-[:checked]:bg-accent-soft has-[:checked]:ring-accent">
              <input type="checkbox" name="limitations" value={l} defaultChecked={values.limitations.includes(l)} className="h-5 w-5 shrink-0 rounded" />
              {LIMITATION_LABEL[l]}
            </label>
          ))}
        </div>
      </fieldset>

      {state?.error && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-ui text-danger">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="ok rounded-xl bg-success-soft px-3.5 py-2.5 text-ui text-success">
          {state.ok}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn-primary min-h-12 w-full lg:w-auto lg:min-w-60">
        {pending ? "Building your plan…" : setup ? "Build my workout plan" : "Save and update my plan"}
      </button>
    </form>
  );
}
