"use client";

import { useActionState } from "react";
import { saveGoals } from "@/app/actions/goals";
import type { FormState } from "@/app/actions/auth";
import { NUTRIENT_STYLE } from "@/components/ui";
import type { NutrientKey } from "@/lib/nutrition/types";
import { useNudge } from "@/components/saving";

interface Values {
  energyKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fibreG: number;
  ironMg: number | null;
  calciumMg: number | null;
  waterMl: number;
}

const FIELDS: { name: keyof Values; label: string; unit: string; step?: string; optional?: boolean }[] = [
  { name: "energyKcal", label: "Energy", unit: "kcal" },
  { name: "proteinG", label: "Protein", unit: "g" },
  { name: "carbsG", label: "Carbohydrates", unit: "g" },
  { name: "fatG", label: "Fat", unit: "g" },
  { name: "fibreG", label: "Fibre", unit: "g" },
  { name: "ironMg", label: "Iron", unit: "mg", step: "0.1", optional: true },
  { name: "calciumMg", label: "Calcium", unit: "mg", optional: true },
  { name: "waterMl", label: "Water", unit: "ml" },
];

export function GoalsForm({ values }: { values: Values }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveGoals, undefined);
  useNudge(pending);
  return (
    <form action={action} className="space-y-3">
      <div className="grid grid-cols-2 gap-3 2xl:grid-cols-4 2xl:gap-4">
        {FIELDS.map((f) => (
          <div key={f.name}>
            <label htmlFor={f.name} className="label flex items-center gap-1.5">
              {f.name !== "waterMl" && (() => {
                const s = NUTRIENT_STYLE[f.name as NutrientKey];
                const I = s.icon;
                return <I size={15} strokeWidth={2.3} style={{ color: s.color }} aria-hidden />;
              })()}
              {f.label} <span className="font-normal text-muted">({f.unit})</span>
            </label>
            <input
              id={f.name}
              name={f.name}
              type="number"
              inputMode="decimal"
              step={f.step ?? "1"}
              required={!f.optional}
              defaultValue={values[f.name] ?? ""}
              className="input"
            />
            {f.optional && <p className="hint">Leave blank to skip.</p>}
          </div>
        ))}
      </div>
      {state?.error && (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="ok text-sm font-semibold text-success">
          {state.ok}
        </p>
      )}
      <button className="btn-primary w-full lg:w-auto lg:min-w-52" disabled={pending}>
        {pending ? "Saving…" : "Save goals"}
      </button>
    </form>
  );
}
