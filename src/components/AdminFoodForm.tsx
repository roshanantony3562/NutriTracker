"use client";

import { useActionState } from "react";
import { adminUpdateFood } from "@/app/actions/admin";
import type { FormState } from "@/app/actions/auth";
import { NUTRIENT_KEYS, NUTRIENT_META, type NutrientValues } from "@/lib/nutrition/types";
import { useNudge } from "@/components/saving";

export function AdminFoodForm({
  food,
}: {
  food: { id: string; name: string; source: string; verified: boolean; costInr: number | null; referenceQty: number; unit: string; per: NutrientValues };
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(adminUpdateFood, undefined);
  useNudge(pending);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={food.id} />
      <label className="block text-sm">
        Name
        <input name="name" defaultValue={food.name} className="input mt-1" required />
      </label>
      <label className="block text-sm">
        Data source / citation
        <input name="source" defaultValue={food.source} className="input mt-1" required />
      </label>
      <label className="block text-sm">
        Cost per default serving (₹)
        <input name="costInr" type="number" step="1" min="0" defaultValue={food.costInr ?? ""} className="input mt-1" />
      </label>
      <p className="text-xs text-muted">
        Nutrient values per {food.referenceQty} {food.unit}. Leave blank for unknown — never enter 0 unless the value is truly zero.
      </p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {NUTRIENT_KEYS.map((k) => (
          <label key={k} className="text-sm">
            {NUTRIENT_META[k].label} ({NUTRIENT_META[k].unit})
            <input name={k} type="number" step="0.01" min="0" defaultValue={food.per[k] ?? ""} className="input mt-1" />
          </label>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="verified" defaultChecked={food.verified} />
        Mark as verified (only after checking against the cited primary source)
      </label>
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
      {state?.ok && <p className="ok text-sm font-semibold text-accent">{state.ok}</p>}
      <button className="btn-primary w-full lg:w-auto lg:min-w-52" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}
