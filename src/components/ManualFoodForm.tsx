"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveManualProduct, updateManualProduct } from "@/app/actions/foods";
import { DIET_LABEL, DIETS, MEAL_LABEL, type MealType, NUTRIENT_KEYS, NUTRIENT_META } from "@/lib/nutrition/types";
import { ServingPicker } from "./ServingPicker";
import { useSaving } from "@/components/saving";

const TYPES = [
  ["packaged", "Packaged product"],
  ["dish", "Dish or meal"],
  ["drink", "Drink"],
] as const;

export interface ManualFoodValues {
  id: string;
  name: string;
  type: (typeof TYPES)[number][0];
  diet: string;
  servingSize: number;
  unit: string;
  nutrients: Partial<Record<(typeof NUTRIENT_KEYS)[number], number | null>>;
}

/**
 * Manual food entry: per-serving values from a pack label, recipe card or menu.
 * Saved privately for this user; blank nutrients are stored as unknown, never zero.
 * With `edit` it changes a food entered earlier.
 * After saving, the portion picker opens so the food can be logged straight into the chosen meal.
 */
export function ManualFoodForm({ date, meal, edit }: { date: string; meal: MealType; edit?: ManualFoodValues }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useSaving();
  const [foodId, setFoodId] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  if (done)
    return (
      <div role="status" className="card space-y-3 p-5">
        <p className="flex items-center gap-2 font-semibold text-success">
          <Check size={18} strokeWidth={2.6} /> {done}
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href={`/log?date=${date}&meal=${meal}`} className="btn-primary">
            Back to {MEAL_LABEL[meal].toLowerCase()}
          </Link>
          <Link href={`/dashboard?date=${date}`} className="btn-secondary">
            View day
          </Link>
        </div>
      </div>
    );

  if (foodId)
    return (
      <div className="space-y-3">
        <p className="rounded-xl bg-success-soft px-4 py-3 text-small font-semibold text-success">Saved to your foods. Choose the portion to log it now.</p>
        <ServingPicker foodId={foodId} date={date} mealType={meal} onDone={setDone} onCancel={() => setDone("Saved to your foods. You can log it any time from search.")} />
      </div>
    );

  return (
    <form
      className="card space-y-4 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        start(async () => {
          setError(null);
          try {
            const r = edit ? await updateManualProduct(edit.id, fd as never) : await saveManualProduct(fd as never);
            if (r.ok && edit) router.push(`/food/${edit.id}?date=${date}&meal=${meal}`);
            else if (r.ok && r.foodId) setFoodId(r.foodId);
            else setError(r.ok ? "Couldn't save" : r.error);
          } catch {
            setError("Couldn't reach the server. Check your connection.");
          }
        });
      }}
    >
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-8">
      <div className="space-y-4">
      <fieldset>
        <legend className="label">What is it?</legend>
        <div className="grid grid-cols-1 gap-2 xs:grid-cols-3">
          {TYPES.map(([v, l], i) => (
            <label key={v} className="pick cursor-pointer px-2 has-[:checked]:border-accent has-[:checked]:bg-accent has-[:checked]:text-accent-ink">
              <input type="radio" name="type" value={v} defaultChecked={edit ? edit.type === v : i === 0} className="sr-only" />
              {l}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2 text-sm">
          Name
          <input name="name" defaultValue={edit?.name} required minLength={2} maxLength={edit ? 170 : 100} className="input mt-1" placeholder="e.g. Masala oats, Chicken shawarma roll" />
        </label>
        <label className="text-sm">
          Brand or place <span className="text-muted">(optional)</span>
          <input name="brand" maxLength={60} className="input mt-1" />
        </label>
        <label className="text-sm">
          Diet
          <select name="diet" className="input mt-1" defaultValue={edit?.diet ?? "vegetarian"}>
            {DIETS.map((d) => (
              <option key={d} value={d}>
                {DIET_LABEL[d]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Serving size
          <input name="servingSizeG" defaultValue={edit?.servingSize} type="number" inputMode="decimal" step="0.1" min="0.1" max="2000" required className="input mt-1" />
        </label>
        <label className="text-sm">
          Unit
          <select name="unit" className="input mt-1" defaultValue={edit?.unit ?? "g"}>
            <option value="g">g</option>
            <option value="ml">ml</option>
          </select>
        </label>
      </div>
      </div>
      <fieldset>
        <legend className="label">Nutrition per serving</legend>
        <p className="hint -mt-1 mb-2">Copy what is printed or known. Leave a field blank if you don&apos;t know it: it is saved as unknown, not zero.</p>
        <div className="grid grid-cols-2 gap-3">
          {NUTRIENT_KEYS.map((k) => (
            <label key={k} className="text-sm">
              {NUTRIENT_META[k].label} ({NUTRIENT_META[k].unit})
              <input name={k} defaultValue={edit?.nutrients[k] ?? undefined} type="number" inputMode="decimal" step="0.01" min="0" max="5000" className="input mt-1" />
            </label>
          ))}
        </div>
      </fieldset>
      </div>
      <p className="hint">Allergen information is recorded as unknown for foods you enter, so they are never treated as allergy-safe.</p>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button className="btn-primary w-full lg:w-auto lg:min-w-52" disabled={pending}>
        {pending ? "Saving…" : edit ? "Save changes" : "Save food (private to you)"}
      </button>
    </form>
  );
}
