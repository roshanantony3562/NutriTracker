"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import type { FormState } from "@/app/actions/auth";
import { changePassword, saveProfileSection } from "@/app/actions/profile";
import { DIET_LABEL, DIETS } from "@/lib/nutrition/types";
import { useNudge } from "@/components/saving";

/** Android-style switch. A real checkbox underneath, so forms post it without JS. */
export function Switch({ name, defaultChecked, label, hint, onChange }: { name: string; defaultChecked?: boolean; label: string; hint?: string; onChange?: (on: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-1">
      <span className="min-w-0">
        <span className="block text-ui font-medium text-ink">{label}</span>
        {hint && <span className="mt-0.5 block text-small leading-snug text-muted">{hint}</span>}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input type="checkbox" role="switch" name={name} defaultChecked={defaultChecked} onChange={(e) => onChange?.(e.target.checked)} className="peer sr-only" />
        <span className="h-7 w-12 rounded-full bg-line-strong transition-colors peer-checked:bg-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent" />
        <span className="absolute left-1 top-1 h-5 w-5 rounded-full bg-surface shadow transition-transform peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

function Status({ state }: { state: FormState }) {
  if (state?.error)
    return (
      <p role="alert" className="text-sm text-danger">
        {state.error}
      </p>
    );
  if (state?.ok)
    return (
      <p role="status" className="flex items-center gap-1.5 rounded-xl bg-success-soft px-3.5 py-2.5 text-small font-semibold text-success">
        <Check size={16} strokeWidth={2.6} /> {state.ok}. Your changes are stored.
      </p>
    );
  return null;
}

function SectionForm({ section, children, submit = "Save changes" }: { section: string; children: React.ReactNode; submit?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveProfileSection, undefined);
  useNudge(pending);
  return (
    <form action={action} className="card space-y-5 p-5">
      <input type="hidden" name="section" value={section} />
      {children}
      <Status state={state} />
      <button className="btn-primary w-full lg:w-auto lg:min-w-52" disabled={pending}>
        {pending ? "Saving…" : submit}
      </button>
    </form>
  );
}

export function PersonalEditor({ name, email, weightFeatures, weightKg }: { name: string; email: string; weightFeatures: boolean; weightKg: number | null }) {
  const [weightOn, setWeightOn] = useState(weightFeatures);
  return (
    <SectionForm section="personal">
      <div>
        <label htmlFor="name" className="label">
          Display name
        </label>
        <input id="name" name="name" className="input" defaultValue={name} maxLength={60} autoComplete="name" />
      </div>
      <div>
        <span className="label">Email</span>
        <p className="input bg-bg text-muted">{email}</p>
        <p className="hint">Your sign-in email can&apos;t be changed here.</p>
      </div>
      <div className="space-y-3 border-t border-line pt-4">
        <Switch
          name="weightFeatures"
          defaultChecked={weightFeatures}
          onChange={setWeightOn}
          label="Weight-based features"
          hint="Personalised targets and weight tracking. Turning it off deletes your stored weight, weight history and body information."
        />
        {weightOn ? (
          <p className="text-small text-muted">
            {weightKg ? `Current weight ${weightKg} kg. ` : ""}
            <Link href="/body" className="font-semibold text-accent hover:underline">
              Edit body information
            </Link>{" "}
            or{" "}
            <Link href="/weight" className="font-semibold text-accent hover:underline">
              log your weight
            </Link>
            .
          </p>
        ) : (
          weightFeatures && (
            <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-small text-danger">
              Saving with this off deletes your weight history and body information. Personalised targets go back to general reference values.
            </p>
          )
        )}
      </div>
    </SectionForm>
  );
}

const WELLNESS = [
  ["balanced", "Balanced eating"],
  ["more_protein", "Include more protein"],
  ["more_fibre", "Include more fibre"],
  ["energy_awareness", "Energy awareness"],
] as const;

export function FoodPrefsEditor({ dietPattern, wellnessGoal, availableIngredients }: { dietPattern: string; wellnessGoal: string; availableIngredients: string }) {
  return (
    <SectionForm section="food">
      <fieldset>
        <legend className="label">Dietary pattern</legend>
        <div className="grid grid-cols-2 gap-2">
          {DIETS.map((d) => (
            <label key={d} className="pick cursor-pointer px-2 has-[:checked]:border-accent has-[:checked]:bg-accent has-[:checked]:text-accent-ink">
              <input type="radio" name="dietPattern" value={d} defaultChecked={dietPattern === d} required className="sr-only" />
              {DIET_LABEL[d]}
            </label>
          ))}
        </div>
        <p className="hint">The Assistant&apos;s food ideas follow this pattern.</p>
      </fieldset>
      <div>
        <label htmlFor="wellnessGoal" className="label">
          Wellness focus
        </label>
        <select id="wellnessGoal" name="wellnessGoal" className="input" defaultValue={wellnessGoal}>
          {WELLNESS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="avail" className="label">
          Ingredients you usually have <span className="font-normal text-muted">(optional)</span>
        </label>
        <input id="avail" name="availableIngredients" className="input" placeholder="e.g. rice, coconut, green gram, egg" defaultValue={availableIngredients} />
        <p className="hint">Comma-separated. Used only to rank how practical an option is.</p>
      </div>
    </SectionForm>
  );
}

const COMMON_ALLERGENS = ["milk", "egg", "peanut", "tree nut", "gluten", "wheat", "soy", "fish", "crustacean", "mollusc", "sesame"];
/** Words people know better than the allergen's name. */
const ALLERGEN_HINT: Record<string, string> = { crustacean: "crustacean (prawn, crab)", mollusc: "mollusc (squid, mussels)" };

export function RestrictionsEditor({ dislikes, allergies }: { dislikes: string; allergies: string }) {
  const [allergyText, setAllergyText] = useState(allergies);
  const list = allergyText
    .split(",")
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean);
  const toggle = (a: string) => setAllergyText((list.includes(a) ? list.filter((x) => x !== a) : [...list, a]).join(", "));
  return (
    <SectionForm section="restrictions">
      <div>
        <span className="label">Declared allergies / intolerances</span>
        <div className="mb-2 flex flex-wrap gap-2" role="group" aria-label="Common allergens">
          {COMMON_ALLERGENS.map((a) => (
            <button key={a} type="button" aria-pressed={list.includes(a)} onClick={() => toggle(a)} className="pick min-h-9 px-3.5 text-small">
              {ALLERGEN_HINT[a] ?? a}
            </button>
          ))}
        </div>
        <label htmlFor="allergies" className="sr-only">
          Allergies, comma-separated
        </label>
        <input id="allergies" name="allergies" className="input" placeholder="Others, comma-separated" value={allergyText} onChange={(e) => setAllergyText(e.target.value)} />
        <p className="hint">
          Shared with the optional Assistant so its ideas avoid them. Catalogue data can be incomplete or wrong, so always check
          ingredients yourself. This is not an allergy-safety guarantee.
        </p>
      </div>
      <div>
        <label htmlFor="dislikes" className="label">
          Foods you dislike
        </label>
        <input id="dislikes" name="dislikes" className="input" placeholder="e.g. bitter gourd, okra" defaultValue={dislikes} />
        <p className="hint">Comma-separated. Matched against dish names, regional names and ingredients.</p>
      </div>
    </SectionForm>
  );
}

export function WaterEditor({ waterMl }: { waterMl: number }) {
  const [ml, setMl] = useState(waterMl);
  return (
    <SectionForm section="water" submit="Save water goal">
      <div>
        <label htmlFor="waterMl" className="label">
          Daily water goal
        </label>
        <div className="flex items-center gap-3">
          <input id="waterMl" name="waterMl" type="range" min={500} max={6000} step={250} value={ml} onChange={(e) => setMl(Number(e.target.value))} className="flex-1 accent-[var(--water)]" />
          <output htmlFor="waterMl" className="w-24 shrink-0 text-right text-lead font-semibold text-ink">
            {(ml / 1000).toLocaleString("en-IN", { maximumFractionDigits: 2 })} L
          </output>
        </div>
        <p className="hint">General guidance only. Needs vary with climate, activity and health; follow advice from your doctor if you have one.</p>
      </div>
    </SectionForm>
  );
}

export function PrivacyEditor({ aiConsent }: { aiConsent: boolean }) {
  return (
    <SectionForm section="privacy">
      <Switch
        name="aiConsent"
        defaultChecked={aiConsent}
        label="Optional third-party AI processing"
        hint="Needed for the optional Assistant, which sends your messages and a summary of today's log, targets, diet and allergies to Google Gemini. Name, email and weight are never sent. Food logging, workouts and analytics always stay local."
      />
    </SectionForm>
  );
}

export function PasswordEditor() {
  const [state, action, pending] = useActionState<FormState, FormData>(changePassword, undefined);
  useNudge(pending);
  return (
    <form action={action} className="card space-y-4 p-5">
      <h2 className="text-title font-semibold">Change password</h2>
      <div>
        <label htmlFor="current" className="label">
          Current password
        </label>
        <input id="current" name="current" type="password" autoComplete="current-password" required className="input" />
      </div>
      <div>
        <label htmlFor="next" className="label">
          New password
        </label>
        <input id="next" name="next" type="password" autoComplete="new-password" minLength={8} maxLength={128} required className="input" />
        <p className="hint">At least 8 characters.</p>
      </div>
      <div>
        <label htmlFor="confirm" className="label">
          Repeat new password
        </label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" required className="input" />
      </div>
      <Status state={state} />
      <button className="btn-primary w-full lg:w-auto lg:min-w-52" disabled={pending}>
        {pending ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}
