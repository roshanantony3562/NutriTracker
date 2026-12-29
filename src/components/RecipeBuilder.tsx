"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createRecipe, updateRecipe } from "@/app/actions/foods";
import { FoodThumb } from "@/components/ui";
import { MEAL_LABEL, MEAL_TYPES, type MealType } from "@/lib/nutrition/types";
import { useSaving } from "@/components/saving";

interface Ing {
  foodId: string;
  name: string;
  category: string;
  kind?: string;
  grams: string;
}

type Hit = { id: string; name: string; category: string; kind: string };

function IngredientSearch({ onAdd }: { onAdd: (i: Hit) => void }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Hit[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  useEffect(() => {
    if (!q.trim()) {
      setRes([]);
      setStatus("idle");
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setStatus("loading");
      fetch(`/api/foods/search?kind=ingredient&q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((d: { results: Hit[] }) => {
          setRes(d.results.slice(0, 8));
          setStatus("done");
        })
        .catch((e: Error) => {
          if (e.name !== "AbortError") setStatus("error");
        });
    }, 200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);
  return (
    <div>
      <label htmlFor="ing-q" className="label">
        Add ingredient
      </label>
      <input id="ing-q" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search e.g. kadala, onion, coconut" />
      {status === "loading" && res.length === 0 && <p className="hint">Searching…</p>}
      {status === "done" && res.length === 0 && <p className="hint">No ingredient matches “{q}”. Try another name.</p>}
      {status === "error" && <p className="hint text-danger">Search failed. Check your connection and try again.</p>}
      {res.length > 0 && (
        <ul className="mt-1 divide-y divide-line rounded-xl border border-line bg-surface">
          {res.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-accent-soft"
                onClick={() => {
                  onAdd(r);
                  setQ("");
                }}
              >
                <FoodThumb category={r.category} kind={r.kind} name={r.name} size={28} rounded="rounded-lg" />
                <span className="min-w-0 flex-1">{r.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export interface RecipeValues {
  id: string;
  name: string;
  servings: number;
  yieldGrams: number | null;
  prepMinutes: number | null;
  notes: string;
  meals: MealType[];
  ingredients: Ing[];
}

/** `back` = the day and meal being logged ("?date=…&meal=…"), kept for the food page. With `edit` it changes a saved recipe. */
export function RecipeBuilder({ back = "", edit }: { back?: string; edit?: RecipeValues }) {
  const router = useRouter();
  const [name, setName] = useState(edit?.name ?? "");
  const [servings, setServings] = useState(String(edit?.servings ?? 2));
  const [yieldGrams, setYield] = useState(String(edit?.yieldGrams ?? ""));
  const [prep, setPrep] = useState(String(edit?.prepMinutes ?? ""));
  const [notes, setNotes] = useState(edit?.notes ?? "");
  const [meals, setMeals] = useState<MealType[]>(edit?.meals ?? ["lunch", "dinner"]);
  const [ings, setIngs] = useState<Ing[]>(edit?.ingredients ?? []);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useSaving();

  return (
    <form
      className="card space-y-4 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const recipe = {
            name,
            servings: Number(servings),
            yieldGrams: yieldGrams || null,
            prepMinutes: prep || null,
            notes,
            mealTypes: meals,
            ingredients: ings.map((i) => ({ foodId: i.foodId, grams: Number(i.grams) })),
          };
          const r = await (edit ? updateRecipe(edit.id, recipe) : createRecipe(recipe)).catch(() => ({ ok: false as const, error: "Couldn't reach the server. Try again.", foodId: undefined }));
          if (!r.ok) setError(r.error);
          else router.push(`/food/${r.foodId}${back}`);
        });
      }}
    >
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-8">
      <div className="space-y-4">
      <div>
        <label htmlFor="rname" className="label">
          Recipe name
        </label>
        <input id="rname" className="input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Amma's sambar" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="servings" className="label">
            Servings it makes
          </label>
          <input id="servings" type="number" min={1} max={50} className="input" required value={servings} onChange={(e) => setServings(e.target.value)} />
        </div>
        <div>
          <label htmlFor="yield" className="label">
            Cooked weight (g)
          </label>
          <input id="yield" type="number" min={1} className="input" value={yieldGrams} onChange={(e) => setYield(e.target.value)} placeholder="optional" />
          <p className="hint">Blank = sum of raw ingredients.</p>
        </div>

        <div>
          <label htmlFor="prep" className="label">
            Prep time (min)
          </label>
          <input id="prep" type="number" min={0} className="input" value={prep} onChange={(e) => setPrep(e.target.value)} placeholder="optional" />
        </div>
      </div>
      <fieldset>
        <legend className="label">Usually eaten at</legend>
        <div className="flex flex-wrap gap-3 text-sm">
          {MEAL_TYPES.map((m) => (
            <label key={m} className="flex items-center gap-1.5">
              <input type="checkbox" checked={meals.includes(m)} onChange={(e) => setMeals((cur) => (e.target.checked ? [...cur, m] : cur.filter((x) => x !== m)))} />
              {MEAL_LABEL[m]}
            </label>
          ))}
        </div>
      </fieldset>

      </div>
      <div className="space-y-4">
      <IngredientSearch onAdd={(r) => setIngs((cur) => (cur.some((c) => c.foodId === r.id) ? cur : [...cur, { foodId: r.id, name: r.name, category: r.category, kind: r.kind, grams: "100" }]))} />
      {ings.length > 0 && (
        <ul className="panel divide-y divide-line">
          {ings.map((i, idx) => (
            <li key={i.foodId} className="flex items-center gap-2 px-3 py-2">
              <FoodThumb category={i.category} kind={i.kind} name={i.name} size={28} rounded="rounded-lg" />
              <span className="min-w-0 flex-1 text-sm">{i.name}</span>
              <label className="sr-only" htmlFor={`g-${i.foodId}`}>
                Grams of {i.name}
              </label>
              <input
                id={`g-${i.foodId}`}
                type="number"
                min={0.1}
                step="any"
                required
                className="input w-24 py-1.5"
                value={i.grams}
                onChange={(e) => setIngs((cur) => cur.map((c, j) => (j === idx ? { ...c, grams: e.target.value } : c)))}
              />
              <span className="text-xs text-muted">g</span>
              <button type="button" className="btn-ghost text-xs text-danger" onClick={() => setIngs((cur) => cur.filter((_, j) => j !== idx))}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <div>
        <label htmlFor="notes" className="label">
          Notes / assumptions
        </label>
        <textarea id="notes" className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
      </div>
      </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button className="btn-primary w-full lg:w-auto lg:min-w-52" disabled={pending || ings.length === 0 || !name.trim()}>
        {pending ? "Calculating…" : edit ? "Save changes" : "Save recipe"}
      </button>
      <p className="text-xs text-muted">Nutrition is calculated from catalogue ingredient estimates. Review the breakdown on the next screen.</p>
    </form>
  );
}
