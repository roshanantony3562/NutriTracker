/* Formatting shared by server pages and client components. */

export interface Prescription {
  sets: number;
  reps: number | null;
  durationSec: number | null;
  restSec: number;
  perSide: boolean;
}

export const DIFFICULTY_LABEL = { 1: "Beginner", 2: "Intermediate", 3: "Advanced" } as const;

/** "3 × 12 reps", "40 s each side". */
export function prescriptionText(p: Prescription): string {
  const side = p.perSide ? " each side" : "";
  const amount = p.reps !== null ? `${p.reps} reps${side}` : `${p.durationSec ?? 30} s${side}`;
  return p.sets > 1 ? `${p.sets} × ${amount}` : amount;
}

/** Seconds as m:ss (or h:mm:ss). */
export function clock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
}
