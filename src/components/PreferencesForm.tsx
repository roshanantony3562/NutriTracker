"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/actions/auth";
import { savePreferences } from "@/app/actions/profile";
import { DIET_LABEL, DIETS } from "@/lib/nutrition/types";
import { useNudge } from "@/components/saving";

export interface PrefValues {
  name: string;
  dietPattern: string;
  dislikes: string;
  allergies: string;
  availableIngredients: string;
  wellnessGoal: string;
  aiConsent: boolean;
}

export function PreferencesForm({ values, onboarding = false }: { values: PrefValues; onboarding?: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(savePreferences, undefined);
  useNudge(pending);

  return (
    <form action={action} className="space-y-4">
      {onboarding && <input type="hidden" name="onboarding" value="1" />}
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-8">
      <div className="space-y-4">
      <div>
        <label htmlFor="name" className="label">
          Display name <span className="font-normal text-muted">(optional)</span>
        </label>
        <input id="name" name="name" className="input" defaultValue={values.name} maxLength={60} />
      </div>

      <fieldset>
        <legend className="label">Dietary pattern</legend>
        <div className="grid grid-cols-2 gap-2">
          {DIETS.map((d) => (
            <label key={d} className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
              <input type="radio" name="dietPattern" value={d} defaultChecked={values.dietPattern === d} required />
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
        <select id="wellnessGoal" name="wellnessGoal" className="input" defaultValue={values.wellnessGoal}>
          <option value="balanced">Balanced eating</option>
          <option value="more_protein">Include more protein</option>
          <option value="more_fibre">Include more fibre</option>
          <option value="energy_awareness">Energy awareness</option>
        </select>
      </div>

      </div>
      <div className="space-y-4">
      <div>
        <label htmlFor="dislikes" className="label">
          Foods you dislike
        </label>
        <input id="dislikes" name="dislikes" className="input" placeholder="e.g. bitter gourd, okra" defaultValue={values.dislikes} />
        <p className="hint">Comma-separated. Matched against dish names, regional names and ingredients.</p>
      </div>

      <div>
        <label htmlFor="allergies" className="label">
          Declared allergies / intolerances
        </label>
        <input id="allergies" name="allergies" className="input" placeholder="e.g. peanut, milk, gluten, fish" defaultValue={values.allergies} />
        <p className="hint">
          Handled conservatively: items with incomplete ingredient or allergen data are excluded. Catalogue data can still be wrong — always check
          ingredients yourself. This is not an allergy-safety guarantee.
        </p>
      </div>

      <div>
        <label htmlFor="avail" className="label">
          Ingredients you usually have <span className="font-normal text-muted">(optional)</span>
        </label>
        <input id="avail" name="availableIngredients" className="input" placeholder="e.g. rice, coconut, green gram, egg" defaultValue={values.availableIngredients} />
        <p className="hint">Used only to rank practicality.</p>
      </div>

      </div>
      </div>

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="aiConsent" defaultChecked={values.aiConsent} className="mt-1" />
        <span>
          Allow optional third-party AI processing for the Assistant.{" "}
          <span className="text-muted">
            The Assistant sends your messages and a summary of today&apos;s log, targets, diet and allergies to Google Gemini. Name, email and weight are
            never sent. Food logging, workouts and analytics always stay local.
          </span>
        </span>
      </label>

      {state?.error && (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="ok text-sm font-semibold text-accent">
          {state.ok}
        </p>
      )}
      <button className="btn-primary w-full lg:w-auto lg:min-w-52" disabled={pending}>
        {pending ? "Saving…" : onboarding ? "Save and continue" : "Save preferences"}
      </button>
    </form>
  );
}
