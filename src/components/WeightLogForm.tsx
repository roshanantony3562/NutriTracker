"use client";

import { Check } from "lucide-react";
import { useActionState } from "react";
import type { FormState } from "@/app/actions/auth";
import { logWeight } from "@/app/actions/body";
import { LIMITS } from "@/lib/nutrition/personal";
import { useNudge } from "@/components/saving";

export function WeightLogForm({ today, lastKg }: { today: string; lastKg: number | null }) {
  const [state, action, pending] = useActionState<FormState, FormData>(logWeight, undefined);
  useNudge(pending);
  return (
    <form action={action} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <label htmlFor="w-kg" className="label">
            Weight
          </label>
          <div className="relative">
            <input
              id="w-kg"
              name="weightKg"
              type="number"
              inputMode="decimal"
              step="0.1"
              min={LIMITS.weightKg.min}
              max={LIMITS.weightKg.max}
              required
              defaultValue={lastKg ?? ""}
              className="input pr-11 text-lead font-semibold tabular-nums"
            />
            <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-small text-muted">kg</span>
          </div>
        </div>
        <div className="min-w-0">
          <label htmlFor="w-date" className="label">
            Date
          </label>
          <input id="w-date" name="date" type="date" max={today} defaultValue={today} required className="input" />
        </div>
      </div>
      {state?.error && (
        <p role="alert" className="text-small font-semibold text-danger">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="flex items-start gap-1.5 rounded-xl bg-success-soft px-3.5 py-2.5 text-small font-semibold text-success">
          <Check size={16} strokeWidth={2.6} className="mt-0.5 shrink-0" /> {state.ok}.
        </p>
      )}
      <button className="btn-primary w-full" disabled={pending}>
        {pending ? "Saving…" : "Save weight"}
      </button>
      <p className="hint">One entry per day: saving again for the same date corrects it. Earlier days are kept.</p>
    </form>
  );
}
