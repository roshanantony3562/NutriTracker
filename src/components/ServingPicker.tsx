"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { addLogItem } from "@/app/actions/meals";
import { newClientKey } from "@/lib/clientKey";
import { scaleNutrients } from "@/lib/nutrition/calc";
import { FoodThumb, NUTRIENT_STYLE, SourceBadge } from "@/components/ui";
import { MEAL_LABEL, type MealType, type NutrientKey, type NutrientValues } from "@/lib/nutrition/types";
import { useSaving } from "@/components/saving";

interface FoodDetail {
  id: string;
  name: string;
  localNames: string[];
  kind?: string;
  category?: string;
  verified: boolean;
  source: string;
  allergens: string[] | null;
  referenceQty: number;
  referenceUnit: string;
  per: NutrientValues;
  servings: { id: string; label: string; grams: number }[];
}

const show = (v: number | null, unit: string, dp = 1) => (v === null ? "unknown" : `${Math.round(v * 10 ** dp) / 10 ** dp} ${unit}`);

export function ServingPicker({
  foodId,
  date,
  mealType,
  initialQty = 1,
  initialGrams,
  onDone,
  onCancel,
}: {
  foodId: string;
  date: string;
  mealType: MealType;
  initialQty?: number;
  /** An amount said in g or ml ("250 g rice"): fills in the 100 g serving. */
  initialGrams?: number;
  onDone?: (msg: string) => void;
  onCancel?: () => void;
}) {
  const [food, setFood] = useState<FoodDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [servingId, setServingId] = useState("");
  const [qty, setQty] = useState(String(initialQty));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useSaving();
  // One key per picker: a double tap or a retry after a dropped response can't add the item twice.
  const clientKey = useRef<string | null>(null);
  if (clientKey.current === null) clientKey.current = newClientKey();

  useEffect(() => {
    let alive = true;
    setFood(null);
    setLoadError(null);
    fetch(`/api/foods/${foodId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: FoodDetail) => {
        if (!alive) return;
        setFood(d);
        const hundred = initialGrams ? d.servings.find((s) => s.grams === 100) : undefined;
        const first = hundred ?? d.servings[0];
        setServingId(first?.id ?? "");
        if (initialGrams && first) setQty(String(Math.round((initialGrams / first.grams) * 100) / 100));
      })
      .catch(() => alive && setLoadError("Couldn't load this food. Check your connection and try again."));
    return () => {
      alive = false;
    };
  }, [foodId, initialGrams]);

  const serving = food?.servings.find((s) => s.id === servingId);
  const q = Number(qty);
  const valid = serving && Number.isFinite(q) && q > 0 && q <= 50;
  const preview = useMemo(() => {
    if (!food || !serving || !valid) return null;
    return scaleNutrients(food.per, food.referenceQty, q * serving.grams);
  }, [food, serving, valid, q]);

  if (loadError) return <p className="note">{loadError}</p>;
  if (!food) return <p className="py-4 text-sm text-muted">Loading…</p>;

  return (
    <div className="card space-y-5 p-5">
      <div className="flex items-center gap-4">
        <FoodThumb category={food.category ?? ""} kind={food.kind} name={food.name} size={64} />
        <div className="min-w-0 flex-1">
          <p className="text-title font-semibold leading-snug text-ink">{food.name}</p>
          {food.localNames.length > 0 && <p className="truncate text-small text-muted">Also called {food.localNames.join(", ")}</p>}
        </div>
        <Link href={`/food/${food.id}?date=${date}&meal=${mealType}`} className="shrink-0 text-small font-semibold text-accent hover:underline">
          Details
        </Link>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label htmlFor="qty" className="label">
            Quantity
          </label>
          <input id="qty" type="number" inputMode="decimal" min="0.25" max="50" step="0.25" value={qty} onChange={(e) => setQty(e.target.value)} className="input w-24" />
        </div>
        <div className="flex-1">
          <label htmlFor="serving" className="label">
            Serving
          </label>
          <select id="serving" value={servingId} onChange={(e) => setServingId(e.target.value)} className="input">
            {food.servings.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} — {s.grams} {food.referenceUnit}
              </option>
            ))}
          </select>
        </div>
      </div>

      {preview && serving ? (
        <div>
          <p className="mb-2 text-small text-muted">
            {q} × {serving.label} = {Math.round(q * serving.grams)} {food.referenceUnit}
          </p>
          <ul className="grid grid-cols-4 gap-2">
            {(["energyKcal", "proteinG", "carbsG", "fatG"] as NutrientKey[]).map((k) => {
              const s = NUTRIENT_STYLE[k];
              const I = s.icon;
              const v = preview[k];
              return (
                <li key={k} className="flex flex-col items-center rounded-2xl px-1 py-2.5 text-center" style={{ background: s.tint }}>
                  <I size={20} strokeWidth={2.2} style={{ color: s.color }} aria-hidden />
                  <span className="mt-1 text-micro text-muted">{s.short}</span>
                  <b className="text-ui font-semibold text-ink">{v === null ? "?" : k === "energyKcal" ? Math.round(v) : `${Math.round(v * 10) / 10} g`}</b>
                </li>
              );
            })}
          </ul>
          <p className="hint">Fibre {show(preview.fibreG, "g")}. &ldquo;?&rdquo; means unknown, not zero.</p>
        </div>
      ) : (
        <p className="text-xs text-danger">Enter a quantity above 0 and up to 50.</p>
      )}

      <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <SourceBadge verified={food.verified} source={food.source} /> Source: {food.source}
        {food.allergens === null && " · Allergen information unknown"}
      </p>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          className="btn-primary flex-1"
          disabled={!valid || pending}
          onClick={() =>
            start(async () => {
              setError(null);
              const r = await addLogItem({ date, mealType, foodId: food.id, servingId, quantity: q, clientKey: clientKey.current ?? undefined }).catch(() => ({
                ok: false as const,
                error: "Couldn't reach the server. Try again.",
              }));
              if (!r.ok) setError(r.error);
              else onDone?.(`${food.name} (${q} × ${serving?.label ?? "serving"}) added to ${MEAL_LABEL[mealType].toLowerCase()}`);
            })
          }
        >
          {pending ? "Adding…" : `Add to ${MEAL_LABEL[mealType]}`}
        </button>
        {onCancel && (
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}
