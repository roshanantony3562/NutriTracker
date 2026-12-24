"use client";

import { Check, LoaderCircle, NotebookPen, ScanSearch } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { logPhotoEstimate } from "@/app/actions/assistant";
import type { PhotoAnalysis } from "@/lib/ai/gemini";
import { newClientKey } from "@/lib/clientKey";
import { nextMealType } from "@/lib/engine/mealType";
import { MEAL_LABEL, MEAL_TYPES, type MealType } from "@/lib/nutrition/types";
import { useSaving } from "@/components/saving";

/* ------------------------------------------------------------------ */
/* Image helpers (browser)                                              */
/* ------------------------------------------------------------------ */

/**
 * Redraw a photo at most `maxSide` px on its long side as JPEG. Phone photos are several MB; this
 * keeps uploads small and fast on mobile data. Returns null when the browser can't decode the file
 * (for example HEIC on most Android browsers); the caller then sends the original.
 */
async function redraw(file: Blob, maxSide: number, quality: number): Promise<Blob | null> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * k));
    const h = Math.max(1, Math.round(bmp.height * k));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    return await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
  } catch {
    return null;
  }
}

/** The photo to upload (≤1280 px JPEG, or the original if it can't be decoded here). */
export async function photoForUpload(file: File): Promise<Blob> {
  return (await redraw(file, 1280, 0.85)) ?? file;
}

/** A small preview for the chat bubble, as a data URL (kept with the chat in this tab). */
export async function photoThumb(file: File): Promise<string | undefined> {
  const blob = await redraw(file, 320, 0.72);
  if (!blob) return undefined;
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(typeof r.result === "string" ? r.result : undefined);
    r.onerror = () => resolve(undefined);
    r.readAsDataURL(blob);
  });
}

/** Plain-text version of an estimate, kept as the model's chat turn so follow-up questions have it. */
export function photoSummary(a: PhotoAnalysis): string {
  if (!a.recognized) return `I couldn't identify food in that photo. ${a.note}`.trim();
  const t = totals(a.foods.map(() => true), a.foods, 1);
  return [
    `Photo estimate (${a.confidence} confidence):`,
    ...a.foods.map((f) => `- ${f.name}: ${f.portion}, about ${Math.round(f.energyKcal)} kcal, protein ${f.proteinG} g, carbs ${f.carbsG} g, fat ${f.fatG} g, fibre ${f.fibreG} g`),
    `Total about ${t.energyKcal} kcal. These are estimates from a photo.`,
  ].join("\n");
}

/* ------------------------------------------------------------------ */
/* Nutrition card                                                        */
/* ------------------------------------------------------------------ */

type Totals = { energyKcal: number; proteinG: number; carbsG: number; fatG: number; fibreG: number };

function totals(picked: boolean[], foods: PhotoAnalysis["foods"], scale: number): Totals {
  const sum = (k: keyof Totals) => foods.reduce((s, f, i) => (picked[i] ? s + f[k] : s), 0) * scale;
  const r1 = (v: number) => Math.round(v * 10) / 10;
  return { energyKcal: Math.round(sum("energyKcal")), proteinG: r1(sum("proteinG")), carbsG: r1(sum("carbsG")), fatG: r1(sum("fatG")), fibreG: r1(sum("fibreG")) };
}

const SCALES: [number, string][] = [
  [0.5, "½×"],
  [1, "1×"],
  [1.5, "1½×"],
  [2, "2×"],
];

const TILES: [keyof Totals, string, string, string][] = [
  ["energyKcal", "kcal", "var(--kcal)", "var(--kcal-soft)"],
  ["proteinG", "protein", "var(--protein)", "var(--protein-soft)"],
  ["carbsG", "carbs", "var(--carbs)", "var(--carbs-soft)"],
  ["fatG", "fat", "var(--fat)", "var(--fat-soft)"],
  ["fibreG", "fibre", "var(--fibre)", "var(--fibre-soft)"],
];

const CONFIDENCE: Record<PhotoAnalysis["confidence"], { label: string; cls: string }> = {
  high: { label: "High confidence", cls: "bg-[#e2f5ea] text-[#1f7a3d]" },
  medium: { label: "Medium confidence", cls: "bg-[#fff3d6] text-[#8a5a00]" },
  low: { label: "Low confidence", cls: "bg-[#fde8ec] text-[#a3223c]" },
};

const chipCls = (on: boolean) =>
  `min-h-9 rounded-full px-3 text-small font-semibold transition ${on ? "bg-[var(--aqua-navy)] text-white" : "bg-white/70 text-[var(--aqua-ink)] hover:bg-white"}`;

/**
 * The estimate inside the chat: photo, foods found, a nutrient breakdown for the chosen amount,
 * and "Add to today's log". `logged` is the saved message once added (kept with the chat).
 */
export function PhotoCard({ analysis, thumb, logged, onLogged }: { analysis: PhotoAnalysis; thumb?: string; logged?: string; onLogged: (msg: string) => void }) {
  const { foods } = analysis;
  const [picked, setPicked] = useState<boolean[]>(() => foods.map(() => true));
  const [scale, setScale] = useState(1);
  const [meal, setMeal] = useState<MealType>(() => nextMealType([], new Date().getHours()));
  const [error, setError] = useState<string | null>(null);
  const [key] = useState(newClientKey);
  const [pending, start] = useSaving();
  const t = totals(picked, foods, scale);
  const count = picked.filter(Boolean).length;
  const conf = CONFIDENCE[analysis.confidence];

  function add() {
    setError(null);
    start(async () => {
      const r = await logPhotoEstimate({ mealType: meal, scale, foods: foods.filter((_, i) => picked[i]), clientKey: key }).catch(() => ({
        ok: false as const,
        error: "Couldn't reach the server. Check your connection.",
      }));
      if (r.ok) onLogged(r.message ?? "Added to your log");
      else setError(r.error);
    });
  }

  return (
    <div className="space-y-4">
      {/* Header: photo, title, confidence */}
      <div className="flex items-center gap-3">
        {thumb ? (
          // eslint-disable-next-line @next/next/no-img-element -- local data URL preview
          <img src={thumb} alt="Your food photo" className="h-16 w-16 shrink-0 rounded-2xl object-cover shadow-[0_8px_16px_-10px_rgb(16_41_79/0.7)]" />
        ) : (
          <span className="glass flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-[var(--aqua-blue)]" aria-hidden>
            <ScanSearch size={26} strokeWidth={2} />
          </span>
        )}
        <div className="min-w-0">
          <p className="text-lead font-bold leading-tight">Food photo estimate</p>
          <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-micro font-semibold ${conf.cls}`}>{conf.label}</span>
        </div>
      </div>

      {/* Foods found */}
      <ul className="space-y-1.5" aria-label="Foods found">
        {foods.map((f, i) => (
          <li key={i}>
            <label className={`flex items-center gap-3 rounded-2xl bg-white/60 px-3 py-2.5 ${foods.length > 1 && !logged ? "cursor-pointer" : ""}`}>
              {foods.length > 1 && (
                <input
                  type="checkbox"
                  checked={picked[i]}
                  disabled={Boolean(logged)}
                  onChange={(e) => setPicked((p) => p.map((v, j) => (j === i ? e.target.checked : v)))}
                  className="h-5 w-5 shrink-0 accent-[var(--aqua-navy)]"
                />
              )}
              <span className={`min-w-0 flex-1 ${picked[i] ? "" : "opacity-50"}`}>
                <span className="block text-body font-semibold leading-snug">{f.name}</span>
                <span className="block text-small text-[var(--aqua-muted)]">
                  {f.portion} · ~{Math.round(f.grams)} g
                </span>
              </span>
              <span className={`shrink-0 text-ui font-bold ${picked[i] ? "" : "opacity-50"}`}>{Math.round(f.energyKcal * scale)} kcal</span>
            </label>
          </li>
        ))}
      </ul>

      {/* Breakdown for what's picked, at the chosen amount */}
      <div>
        <p className="mb-2 text-caption font-semibold uppercase tracking-[0.06em] text-[var(--aqua-muted)]">
          {count === foods.length ? "Total" : `Total for ${count} of ${foods.length}`}
          {scale !== 1 ? ` · ${SCALES.find(([s]) => s === scale)?.[1] ?? `${scale}×`} amount` : ""}
        </p>
        <ul className="grid grid-cols-5 gap-1.5 text-center" aria-label="Estimated nutrients">
          {TILES.map(([k, label, color, soft]) => (
            <li key={k} className="rounded-2xl px-0.5 py-2" style={{ background: soft }}>
              <b className="block text-ui font-bold leading-tight" style={{ color }}>
                {t[k]}
                {k === "energyKcal" ? "" : <span className="text-micro font-semibold"> g</span>}
              </b>
              <span className="text-micro text-[var(--aqua-muted)]">{label}</span>
            </li>
          ))}
        </ul>
      </div>

      {logged ? (
        <p role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl bg-[#e2f5ea] px-4 py-3 text-small font-semibold text-[#1f7a3d]">
          <Check size={17} strokeWidth={2.6} aria-hidden /> {logged}.
          <Link href="/log" className="underline">
            View log
          </Link>
        </p>
      ) : (
        <>
          <div className="space-y-2.5">
            <div role="radiogroup" aria-label="How much you ate" className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-small font-semibold">Amount</span>
              {SCALES.map(([s, l]) => (
                <button key={s} type="button" role="radio" aria-checked={scale === s} onClick={() => setScale(s)} className={chipCls(scale === s)}>
                  {l}
                </button>
              ))}
            </div>
            <div role="radiogroup" aria-label="Meal" className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-small font-semibold">Meal</span>
              {MEAL_TYPES.map((m) => (
                <button key={m} type="button" role="radio" aria-checked={meal === m} onClick={() => setMeal(m)} className={chipCls(meal === m)}>
                  {MEAL_LABEL[m]}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={add}
            disabled={pending || count === 0}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--aqua-navy)] px-6 text-body font-semibold text-white shadow-[0_14px_24px_-14px_rgb(16_41_79/0.9)] transition hover:bg-[var(--aqua-navy-hover)] disabled:opacity-60"
          >
            {pending ? <LoaderCircle size={18} className="animate-spin" aria-hidden /> : <NotebookPen size={18} strokeWidth={2.2} aria-hidden />}
            {pending ? "Adding…" : `Add ${count === 1 ? "it" : `${count} foods`} to today's ${MEAL_LABEL[meal].toLowerCase()}`}
          </button>
          {error && (
            <p role="alert" className="text-small font-medium text-[#a3223c]">
              {error}
            </p>
          )}
        </>
      )}

      <p className="border-t border-[#9fbbe6]/50 pt-3 text-caption leading-snug text-[var(--aqua-muted)]">
        These values are AI estimates from a photo, not measurements. Hidden oil, ghee, coconut and portion size can change them a lot.
        {analysis.note ? ` ${analysis.note}` : ""} Entries are saved as estimates; you can edit or delete them in your log.
      </p>
    </div>
  );
}
