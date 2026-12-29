"use client";

import Link from "next/link";
import { useState } from "react";
import { deleteLogItem, updateLogItem } from "@/app/actions/meals";
import { FoodThumb } from "@/components/ui";
import { useSaving } from "@/components/saving";

interface Item {
  id: string;
  foodId: string | null;
  foodName: string;
  category: string;
  kind?: string;
  servingLabel: string;
  servingQty: number;
  grams: number;
  unit?: string;
  energyKcal: number | null;
  proteinG: number | null;
  estimated: boolean;
  source: string;
}

interface Serving {
  id: string;
  label: string;
  grams: number;
}

export function MealItemRow({ item, date, meal }: { item: Item; date: string; meal: string }) {
  const [editing, setEditing] = useState(false);
  const [servings, setServings] = useState<Serving[] | null>(null);
  const [unit, setUnit] = useState(item.unit ?? "g");
  const [loading, setLoading] = useState(false);
  const [servingId, setServingId] = useState("");
  const [qty, setQty] = useState(String(item.servingQty));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useSaving();

  async function openEditor() {
    setEditing(true);
    setError(null);
    setQty(String(item.servingQty));
    if (!item.foodId) {
      setError(
        /photo estimate/i.test(item.source)
          ? "This is an AI photo estimate, not a catalogue food, so its portion can't be changed. Delete it and log the food again if it's off."
          : "The original food was removed from the catalogue; this entry can only be deleted.",
      );
      return;
    }
    if (servings) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/foods/${item.foodId}`);
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { servings: Serving[]; referenceUnit?: string };
      setServings(data.servings);
      setUnit(data.referenceUnit ?? "g");
      setServingId(data.servings.find((s) => s.label === item.servingLabel)?.id ?? data.servings[0]?.id ?? "");
    } catch {
      setError("Couldn't load serving options. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }
  const q = Number(qty);
  const qtyValid = Number.isFinite(q) && q > 0 && q <= 50;

  return (
    <li className="py-1.5">
      <div className="flex items-start justify-between gap-3">
        <FoodThumb category={item.category} kind={item.kind} name={item.foodName} size={36} rounded="rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-body font-medium text-ink">
            {item.foodId ? (
              <Link href={`/food/${item.foodId}?date=${date}&meal=${meal}`} className="hover:underline">
                {item.foodName}
              </Link>
            ) : (
              item.foodName
            )}
          </p>
          <p className="text-small text-muted">
            {item.servingQty} × {item.servingLabel} · {Math.round(item.grams)} {item.unit ?? "g"} ·{" "}
            {item.energyKcal === null ? "energy unknown" : `${Math.round(item.energyKcal)} kcal`} ·{" "}
            {item.proteinG === null ? "protein unknown" : `${Math.round(item.proteinG * 10) / 10} g protein`}
            {item.estimated && (
              <span className="ml-1 text-warn" title={item.source}>
                · estimate
              </span>
            )}
          </p>
        </div>
        <div className="-mr-2 flex shrink-0">
          <button type="button" className="btn-ghost text-small" onClick={() => (editing ? setEditing(false) : openEditor())}>
            {editing ? "Close" : "Edit"}
          </button>
          <button
            type="button"
            className="btn-ghost text-small text-danger hover:bg-danger-soft"
            disabled={pending}
            onClick={() => {
              if (!window.confirm(`Remove ${item.foodName}?`)) return;
              start(async () => {
                const r = await deleteLogItem(item.id);
                if (!r.ok) setError(r.error);
              });
            }}
          >
            Delete
          </button>
        </div>
      </div>
      {editing && loading && <p className="mt-1 text-small text-muted">Loading serving options…</p>}
      {editing && servings && (
        <form
          // Any amount the picker accepts (0.1 of a serving) can be saved again; the button checks the range.
          noValidate
          className="mt-2 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            start(async () => {
              const r = await updateLogItem({ itemId: item.id, servingId, quantity: q });
              if (!r.ok) setError(r.error);
              else setEditing(false);
            });
          }}
        >
          <label className="text-xs">
            <span className="sr-only">Quantity</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.25"
              min="0.25"
              max="50"
              className="input w-20 py-1.5"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              aria-label="Quantity"
            />
          </label>
          <select className="input w-auto min-w-0 flex-1 py-1.5" value={servingId} onChange={(e) => setServingId(e.target.value)} aria-label="Serving">
            {servings.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} ({s.grams} {unit})
              </option>
            ))}
          </select>
          <button className="btn-primary py-1.5" disabled={pending || !qtyValid}>
            {pending ? "Saving…" : "Save"}
          </button>
          {!qtyValid && <p className="w-full text-xs text-danger">Enter a quantity above 0 and up to 50.</p>}
        </form>
      )}
      {error && (
        <p role="alert" className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </li>
  );
}
