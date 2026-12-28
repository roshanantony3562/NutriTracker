"use client";

import { CircleAlert, Clock, Dumbbell, ShieldCheck, Target, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { getExercise } from "@/lib/workout/exercises";
import { EQUIPMENT_LABEL } from "@/lib/workout/types";
import { DIFFICULTY_LABEL, type Prescription, prescriptionText } from "@/lib/workout/format";
import { ExerciseAnimation } from "./ExerciseAnimation";

/** Full tutorial for one exercise in a modal sheet (bottom sheet on phones, centred dialog on wider screens). */
export function ExerciseSheet({ slug, rx, onClose }: { slug: string | null; rx?: Prescription | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const ex = slug ? getExercise(slug) : undefined;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (slug && !d.open) d.showModal();
    if (!slug && d.open) d.close();
  }, [slug]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby="ex-sheet-title"
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-[28px] bg-bg p-0 text-ink shadow-2xl backdrop:bg-[#121214]/55 backdrop:backdrop-blur-[2px] sm:m-auto sm:max-w-xl sm:rounded-[28px] lg:max-w-4xl"
    >
      {ex && (
        <div className="pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-bg/95 px-5 pb-2 pt-4 backdrop-blur">
            <span className="mx-auto h-1.5 w-10 rounded-full bg-line-strong sm:hidden" aria-hidden />
          </div>
          <div className="flex items-start justify-between gap-3 px-5">
            <div className="min-w-0">
              <h2 id="ex-sheet-title" className="text-heading font-bold leading-tight">
                {ex.name}
              </h2>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <span className="tag tag-accent">{DIFFICULTY_LABEL[ex.difficulty]}</span>
                <span className={`tag ${ex.impact === "low" ? "bg-success-soft text-success" : "tag-warn"}`}>{ex.impact === "low" ? "Low impact" : "High impact"}</span>
                {ex.equipment.map((q) => (
                  <span key={q} className="tag tag-muted">
                    <Dumbbell size={12} strokeWidth={2.4} aria-hidden /> {EQUIPMENT_LABEL[q]}
                  </span>
                ))}
              </div>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink shadow-card hover:bg-accent-soft">
              <X size={20} strokeWidth={2.3} />
            </button>
          </div>

          {/* lg: the demo and targets on the left, the written steps beside them. */}
          <div className="lg:grid lg:grid-cols-2 lg:items-start">
          <div>
          <div className="px-5 pt-4">
            <ExerciseAnimation slug={ex.slug} />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 px-5">
            {rx && (
              <div className="rounded-2xl bg-surface p-3 shadow-card">
                <p className="text-caption font-medium text-muted">Your target</p>
                <p className="mt-0.5 text-lead font-bold">{prescriptionText(rx)}</p>
              </div>
            )}
            {rx && (
              <div className="rounded-2xl bg-surface p-3 shadow-card">
                <p className="flex items-center gap-1 text-caption font-medium text-muted">
                  <Clock size={13} strokeWidth={2.4} aria-hidden /> Rest
                </p>
                <p className="mt-0.5 text-lead font-bold">{rx.restSec > 0 ? `${rx.restSec} s between sets` : "Flow straight on"}</p>
              </div>
            )}
            <div className={`rounded-2xl bg-surface p-3 shadow-card ${rx ? "col-span-2" : "col-span-2"}`}>
              <p className="flex items-center gap-1 text-caption font-medium text-muted">
                <Target size={13} strokeWidth={2.4} aria-hidden /> Target muscles
              </p>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {ex.muscles.map((m) => (
                  <li key={m} className="chip bg-[#fde5df] text-[#a8321b]">
                    {m}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          </div>
          <div>
          <section className="mt-5 px-5 lg:mt-4" aria-labelledby="ex-how">
            <h3 id="ex-how" className="text-title font-semibold">
              How to do it
            </h3>
            <ol className="mt-2 space-y-2.5">
              {ex.instructions.map((s, i) => (
                <li key={s} className="flex gap-3 text-ui leading-snug">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-spice text-caption font-bold text-spice-ink" aria-hidden>
                    {i + 1}
                  </span>
                  <span className="pt-0.5">{s}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="mt-5 px-5" aria-labelledby="ex-mistakes">
            <h3 id="ex-mistakes" className="flex items-center gap-1.5 text-title font-semibold">
              <CircleAlert size={18} strokeWidth={2.3} className="text-cta" aria-hidden /> Common mistakes
            </h3>
            <ul className="mt-2 space-y-1.5">
              {ex.mistakes.map((m) => (
                <li key={m} className="flex gap-2 text-ui leading-snug text-ink">
                  <span className="mt-[0.55em] h-1.5 w-1.5 shrink-0 rounded-full bg-cta" aria-hidden />
                  {m}
                </li>
              ))}
            </ul>
          </section>

          <section className="mx-5 mt-5 rounded-2xl bg-success-soft p-4" aria-labelledby="ex-safety">
            <h3 id="ex-safety" className="flex items-center gap-1.5 text-ui font-semibold text-success">
              <ShieldCheck size={18} strokeWidth={2.3} aria-hidden /> Safety
            </h3>
            <ul className="mt-1.5 space-y-1 text-ui leading-snug text-ink">
              {ex.safety.map((m) => (
                <li key={m}>{m}</li>
              ))}
              <li>Stop if you feel sharp pain, dizziness or chest discomfort.</li>
            </ul>
          </section>
          </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
