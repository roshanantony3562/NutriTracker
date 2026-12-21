import { Droplets, type LucideIcon } from "lucide-react";
import { NUTRIENT_STYLE } from "@/components/ui";
import type { PersonalTargets } from "@/lib/nutrition/personal";

type Key = keyof PersonalTargets;

export const TARGET_META: Record<Key, { label: string; unit: string; icon: LucideIcon; color: string; tint: string }> = {
  energyKcal: { label: "Calories", unit: "kcal", icon: NUTRIENT_STYLE.energyKcal.icon, color: NUTRIENT_STYLE.energyKcal.color, tint: NUTRIENT_STYLE.energyKcal.tint },
  proteinG: { label: "Protein", unit: "g", icon: NUTRIENT_STYLE.proteinG.icon, color: NUTRIENT_STYLE.proteinG.color, tint: NUTRIENT_STYLE.proteinG.tint },
  carbsG: { label: "Carbs", unit: "g", icon: NUTRIENT_STYLE.carbsG.icon, color: NUTRIENT_STYLE.carbsG.color, tint: NUTRIENT_STYLE.carbsG.tint },
  fatG: { label: "Fat", unit: "g", icon: NUTRIENT_STYLE.fatG.icon, color: NUTRIENT_STYLE.fatG.color, tint: NUTRIENT_STYLE.fatG.tint },
  fibreG: { label: "Fibre", unit: "g", icon: NUTRIENT_STYLE.fibreG.icon, color: NUTRIENT_STYLE.fibreG.color, tint: NUTRIENT_STYLE.fibreG.tint },
  waterMl: { label: "Water", unit: "ml", icon: Droplets, color: "var(--water)", tint: "var(--water-soft)" },
};

export const TARGET_KEYS: Key[] = ["energyKcal", "proteinG", "carbsG", "fatG", "fibreG", "waterMl"];

/** Six daily targets as colour-coded tiles (body page). */
export function TargetGrid({ targets, notes }: { targets: PersonalTargets; notes?: Partial<Record<Key, string>> }) {
  return (
    <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
      {TARGET_KEYS.map((k) => {
        const m = TARGET_META[k];
        const I = m.icon;
        const v = targets[k];
        return (
          <li key={k} className="rounded-2xl p-3.5" style={{ background: m.tint }}>
            <span className="well h-9 w-9 bg-surface" style={{ color: m.color }} aria-hidden>
              <I size={18} strokeWidth={2.3} />
            </span>
            <p className="mt-2.5 text-small font-medium text-ink/75">{m.label}</p>
            <p className="text-heading font-bold leading-tight tracking-[-0.02em] text-ink tabular-nums">
              {k === "waterMl" ? (v / 1000).toLocaleString("en-IN", { maximumFractionDigits: 2 }) : v.toLocaleString("en-IN")}
              <span className="ml-1 text-small font-semibold text-ink/70">{k === "waterMl" ? "L" : m.unit}</span>
            </p>
            {notes?.[k] && <p className="mt-0.5 text-caption leading-snug text-ink/70">{notes[k]}</p>}
          </li>
        );
      })}
    </ul>
  );
}
