"use client";

import { useOptimistic } from "react";
import { setDemoCharacter } from "@/app/actions/demoCharacter";
import type { Character } from "@/lib/workout/render";
import { useSaving } from "@/components/saving";

/** "Demo: Woman | Man" segmented switch for the exercise figures. */
export function CharacterSwitch({ value }: { value: Character }) {
  const [shown, setShown] = useOptimistic(value);
  const [, start] = useSaving();
  const pick = (c: Character) => {
    if (c === shown) return;
    start(async () => {
      setShown(c);
      await setDemoCharacter(c);
    });
  };
  return (
    <div className="flex items-center gap-2 text-small">
      <span id="demo-label" className="font-medium text-muted">
        Demo athlete
      </span>
      <div role="radiogroup" aria-labelledby="demo-label" className="inline-flex rounded-full bg-bg p-1 ring-1 ring-line">
        {(
          [
            ["female", "Woman"],
            ["male", "Man"],
          ] as const
        ).map(([c, label]) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={shown === c}
            onClick={() => pick(c)}
            className={`min-h-9 rounded-full px-3.5 font-semibold transition ${shown === c ? "bg-accent-night text-white shadow-sm" : "text-ink hover:bg-surface"}`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
