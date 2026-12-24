"use client";

import { GlassWater, Milk, Plus } from "lucide-react";
import { useState } from "react";
import { addWater } from "@/app/actions/water";
import { useSaving } from "@/components/saving";

export function WaterQuickAdd({ date, custom = false }: { date: string; custom?: boolean }) {
  const [pending, start] = useSaving();
  const [error, setError] = useState<string | null>(null);
  const [ml, setMl] = useState("");
  const add = (amount: number) =>
    start(async () => {
      setError(null);
      const r = await addWater({ date, ml: amount });
      if (!r.ok) setError(r.error);
      else setMl("");
    });
  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        {[150, 250, 500].map((a, i) => (
          <button
            key={a}
            type="button"
            className="tap flex flex-col items-center gap-1 rounded-[20px] border border-[#cfe3fb] bg-[#f3f8ff] px-2 py-3 text-water-ink disabled:opacity-60"
            disabled={pending}
            onClick={() => add(a)}
            aria-label={`Add ${a} ml of water`}
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-water shadow-sm" aria-hidden>
              {i === 2 ? <Milk size={18} strokeWidth={2.2} /> : <GlassWater size={i === 0 ? 15 : 18} strokeWidth={2.2} />}
            </span>
            <span className="inline-flex items-center gap-0.5 text-ui font-bold">
              <Plus size={14} strokeWidth={2.8} aria-hidden />
              {a} ml
            </span>
          </button>
        ))}
      </div>
      {custom && (
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add(Number(ml));
          }}
        >
          <label htmlFor="custom-ml" className="sr-only">
            Custom amount in ml
          </label>
          <input
            id="custom-ml"
            type="number"
            inputMode="numeric"
            min={10}
            max={3000}
            placeholder="Custom ml"
            className="input"
            value={ml}
            onChange={(e) => setMl(e.target.value)}
          />
          <button className="btn-primary shrink-0" disabled={pending || !ml}>
            <Plus size={17} strokeWidth={2.6} /> Add Water
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
