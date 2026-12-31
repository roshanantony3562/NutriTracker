"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { addWater } from "@/app/actions/water";
import { useSaving } from "@/components/saving";
import css from "@/components/water/hydration.module.css";

const PRESETS = [
  { ml: 150, shape: "M9 13h14l-1.6 14.4a1.8 1.8 0 0 1-1.8 1.6h-7.2a1.8 1.8 0 0 1-1.8-1.6z", water: "M9.9 19h12.2l-.9 8.2a1.8 1.8 0 0 1-1.8 1.8h-6.8a1.8 1.8 0 0 1-1.8-1.8z" },
  { ml: 250, shape: "M7 5h18l-2 22.2a2 2 0 0 1-2 1.8H11a2 2 0 0 1-2-1.8z", water: "M7.8 12h16.4L23 27.2a2 2 0 0 1-2 1.8H11a2 2 0 0 1-2-1.8z" },
  { ml: 500, shape: "M13 2h6v4.5c0 2 4 3.2 4 7V27a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2V13.5c0-3.8 4-5 4-7z", water: "M9 15h14v12a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2z" },
];

export function WaterQuickAdd({ date, custom = false }: { date: string; custom?: boolean }) {
  const [pending, start] = useSaving();
  const [error, setError] = useState<string | null>(null);
  const [ml, setMl] = useState("");
  const add = (amount: number) =>
    start(async () => {
      setError(null);
      try {
        const r = await addWater({ date, ml: amount });
        if (!r.ok) setError(r.error);
        else setMl("");
      } catch {
        setError("Couldn't reach the server. Check your connection.");
      }
    });
  return (
    <div>
      <div className={css.presets}>
        {PRESETS.map((p) => (
          <button key={p.ml} type="button" className={css.preset} disabled={pending} onClick={() => add(p.ml)} aria-label={`Add ${p.ml} ml of water`}>
            <svg viewBox="0 0 32 32" aria-hidden>
              <path d={p.water} fill="#4fb4f1" />
              <path d={p.shape} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
            </svg>
            <span>+ {p.ml} ml</span>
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
          <button className={css.submit} disabled={pending || !ml}>
            <Plus size={17} strokeWidth={2.6} /> Add Water
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-2 text-small text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
