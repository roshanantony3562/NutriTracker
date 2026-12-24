"use client";

import { Check, Equal, TrendingDown, TrendingUp } from "lucide-react";
import { useActionState, useMemo, useState } from "react";
import type { FormState } from "@/app/actions/auth";
import { saveBodyProfile } from "@/app/actions/body";
import {
  ACTIVITY,
  ACTIVITY_LEVELS,
  type ActivityLevel,
  LIMITS,
  SEX_LABEL,
  SEXES,
  type Sex,
  WEIGHT_GOAL_LABEL,
  WEIGHT_GOALS,
  type WeightGoal,
  computePlan,
} from "@/lib/nutrition/personal";
import { useNudge } from "@/components/saving";

export interface BodyValues {
  weightKg: number | null;
  heightCm: number | null;
  goalWeightKg: number | null;
  age: number | null;
  sex: Sex | null;
  activityLevel: ActivityLevel | null;
  weightGoal: WeightGoal | null;
  specialNeeds: boolean;
}

const GOAL_ICON = { lose: TrendingDown, maintain: Equal, gain: TrendingUp } as const;

const inRange = (v: number, r: { min: number; max: number }) => Number.isFinite(v) && v >= r.min && v <= r.max;

export function BodyProfileForm({ values, setup = false }: { values: BodyValues; setup?: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveBodyProfile, undefined);
  useNudge(pending);
  const [v, setV] = useState({
    weightKg: values.weightKg?.toString() ?? "",
    heightCm: values.heightCm?.toString() ?? "",
    goalWeightKg: values.goalWeightKg?.toString() ?? "",
    age: values.age?.toString() ?? "",
    sex: values.sex ?? "",
    activityLevel: values.activityLevel ?? "",
    weightGoal: values.weightGoal ?? "",
    specialNeeds: values.specialNeeds,
  });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setV((p) => ({ ...p, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  // Live preview with the same calculator the server uses; shown once every field is valid.
  const preview = useMemo(() => {
    const w = Number(v.weightKg), h = Number(v.heightCm), g = Number(v.goalWeightKg), a = Number(v.age);
    if (!inRange(w, LIMITS.weightKg) || !inRange(h, LIMITS.heightCm) || !inRange(g, LIMITS.weightKg) || !inRange(a, LIMITS.age) || !Number.isInteger(a)) return null;
    if (!v.sex || !v.activityLevel || !v.weightGoal) return null;
    return computePlan({ weightKg: w, heightCm: h, goalWeightKg: g, age: a, sex: v.sex as Sex, activityLevel: v.activityLevel as ActivityLevel, weightGoal: v.weightGoal as WeightGoal, specialNeeds: v.specialNeeds });
  }, [v]);

  return (
    <form action={action} className="space-y-6">
      {setup && <input type="hidden" name="setup" value="1" />}

      <fieldset className="grid grid-cols-2 gap-3">
        <legend className="mb-2 text-ui font-semibold text-ink">Your body</legend>
        <NumberField id="weightKg" label="Current weight" unit="kg" value={v.weightKg} onChange={set("weightKg")} step="0.1" range={LIMITS.weightKg} />
        <NumberField id="heightCm" label="Height" unit="cm" value={v.heightCm} onChange={set("heightCm")} step="0.1" range={LIMITS.heightCm} />
        <NumberField id="goalWeightKg" label="Goal weight" unit="kg" value={v.goalWeightKg} onChange={set("goalWeightKg")} step="0.1" range={LIMITS.weightKg} />
        <NumberField id="age" label="Age" unit="years" value={v.age} onChange={set("age")} step="1" range={LIMITS.age} />
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-ui font-semibold text-ink">Biological sex</legend>
        <p className="mb-2 text-small leading-snug text-muted">Only used in the energy equation. &ldquo;Prefer not to say&rdquo; uses an average of the two.</p>
        <div className="grid grid-cols-3 gap-2">
          {SEXES.map((s) => (
            <label key={s} className="pick cursor-pointer px-2 text-center leading-tight has-[:checked]:bg-accent has-[:checked]:text-accent-ink has-[:checked]:ring-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent">
              <input type="radio" name="sex" value={s} checked={v.sex === s} onChange={set("sex")} required className="sr-only" />
              {SEX_LABEL[s]}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-ui font-semibold text-ink">How active are you?</legend>
        <div className="space-y-2">
          {ACTIVITY_LEVELS.map((a) => (
            <label
              key={a}
              className="flex cursor-pointer items-center gap-3 rounded-2xl border border-line-strong bg-surface px-3.5 py-2.5 transition hover:border-accent has-[:checked]:border-accent has-[:checked]:bg-accent-soft has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent"
            >
              <input type="radio" name="activityLevel" value={a} checked={v.activityLevel === a} onChange={set("activityLevel")} required className="peer sr-only" />
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-line-strong text-accent-ink peer-checked:border-accent peer-checked:bg-accent" aria-hidden>
                {v.activityLevel === a && <Check size={12} strokeWidth={3.4} />}
              </span>
              <span className="min-w-0">
                <span className="block text-ui font-semibold text-ink">{ACTIVITY[a].label}</span>
                <span className="block text-small leading-snug text-muted">{ACTIVITY[a].hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-ui font-semibold text-ink">Your goal</legend>
        <div className="grid grid-cols-3 gap-2">
          {WEIGHT_GOALS.map((g) => {
            const I = GOAL_ICON[g];
            return (
              <label
                key={g}
                className="flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-line-strong bg-surface px-1 py-2.5 text-center text-small font-semibold leading-tight text-ink transition hover:border-accent has-[:checked]:border-spice has-[:checked]:bg-spice-soft has-[:checked]:text-spice-ink has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent"
              >
                <input type="radio" name="weightGoal" value={g} checked={v.weightGoal === g} onChange={set("weightGoal")} required className="sr-only" />
                <I size={22} strokeWidth={2.2} aria-hidden />
                {WEIGHT_GOAL_LABEL[g]}
              </label>
            );
          })}
        </div>
      </fieldset>

      <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-bg px-3.5 py-3 ring-1 ring-line">
        <input type="checkbox" name="specialNeeds" checked={v.specialNeeds} onChange={set("specialNeeds")} className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent)]" />
        <span className="text-small leading-snug text-ink">
          <b className="font-semibold">I&apos;m pregnant or breastfeeding, have a medical condition that affects my diet, or have a history of disordered eating.</b>{" "}
          <span className="text-muted">We won&apos;t generate targets; a doctor or registered dietitian should set them with you.</span>
        </span>
      </label>

      {preview && (
        <div aria-live="polite" className="rounded-2xl bg-accent-night px-4 py-3.5 text-white">
          {preview.targets ? (
            <>
              <p className="text-caption font-semibold uppercase tracking-[0.08em] text-spice">Preview</p>
              <p className="mt-0.5 text-ui leading-snug">
                <b className="text-lead font-bold">{preview.targets.energyKcal.toLocaleString("en-IN")} kcal</b> a day · {preview.targets.proteinG} g protein ·{" "}
                {(preview.targets.waterMl / 1000).toLocaleString("en-IN", { maximumFractionDigits: 2 })} L water
              </p>
            </>
          ) : (
            <p className="text-ui leading-snug">We won&apos;t generate targets for this profile. Saving keeps general reference values.</p>
          )}
        </div>
      )}

      {state?.error && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-small font-semibold text-danger">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="flex items-start gap-1.5 rounded-xl bg-success-soft px-3.5 py-2.5 text-small font-semibold text-success">
          <Check size={16} strokeWidth={2.6} className="mt-0.5 shrink-0" /> {state.ok}.
        </p>
      )}

      <button className="btn-primary w-full" disabled={pending}>
        {pending ? "Calculating…" : setup ? "Calculate my targets" : "Save and recalculate"}
      </button>
      <p className="hint text-center">Saving replaces your current daily targets with the calculated ones.</p>
    </form>
  );
}

function NumberField({
  id,
  label,
  unit,
  value,
  onChange,
  step,
  range,
}: {
  id: string;
  label: string;
  unit: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  step: string;
  range: { min: number; max: number };
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={id}
          type="number"
          inputMode={step === "1" ? "numeric" : "decimal"}
          step={step}
          min={range.min}
          max={range.max}
          required
          value={value}
          onChange={onChange}
          className="input pr-14 tabular-nums"
          aria-describedby={`${id}-unit`}
        />
        <span id={`${id}-unit`} className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-small text-muted">
          {unit}
        </span>
      </div>
    </div>
  );
}
