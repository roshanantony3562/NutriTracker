"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { getExercise } from "@/lib/workout/exercises";
import { extentX } from "@/lib/workout/figure";
import { useCharacter } from "./CharacterContext";
import { Figure3D, FigureStill } from "./Figure3D";

/**
 * Animated tutorial for one exercise: the athlete loops through the movement with a caption for the
 * current phase. Stops when off-screen. Pausing freezes the athlete where they are (you can still turn
 * them) and lists the key positions underneath; under reduced motion only the key positions are shown.
 */
export function ExerciseAnimation({ slug, className = "", tone = "light", paused: pausedProp = false }: { slug: string; className?: string; tone?: "light" | "dark"; paused?: boolean }) {
  const character = useCharacter();
  const ex = getExercise(slug);
  const anim = ex?.anim;
  const ext = useMemo(() => (anim ? extentX(anim) : ([0, 0] as [number, number])), [anim]);
  const [step, setStep] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [visible, setVisible] = useState(true);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const set = () => setReduced(mq.matches);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.1 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const playing = !!anim && !reduced && !userPaused && !pausedProp && visible;

  if (!ex || !anim) {
    // Fallback: no animation available for this exercise.
    return (
      <div className={`flex items-center justify-center rounded-2xl bg-accent-soft p-6 text-center text-ui text-muted ${className}`}>
        Follow the step-by-step instructions below.
      </div>
    );
  }

  const dark = tone === "dark";
  const steps = anim.frames.filter((f) => f.label);
  const describe = `${ex.name}: ${steps.map((f) => f.label).join(", then ")}.`;

  const stills = (
    <ol className={`grid gap-2 ${steps.length === 3 ? "grid-cols-3" : "grid-cols-2"}`} aria-label={describe}>
      {steps.map((f, i) => (
        <li key={i} className={`rounded-2xl p-1.5 ${dark ? "bg-white" : "bg-surface ring-1 ring-line"}`}>
          <FigureStill slug={slug} frame={anim.frames.indexOf(f)} character={character} className="aspect-[160/138] h-auto w-full" />
          <p className="px-1 pb-1 text-caption leading-snug text-ink">
            <b className="mr-1 text-cta">{i + 1}</b>
            {f.label}
          </p>
        </li>
      ))}
    </ol>
  );
  if (reduced)
    return (
      <div ref={box} className={className}>
        {stills}
      </div>
    );

  const caption = anim.frames[step]?.label ?? steps[0]?.label;
  return (
    <div ref={box} className={className}>
      <div className="relative overflow-hidden rounded-[20px] bg-white ring-1 ring-black/5">
        <Figure3D anim={anim} playing={playing} extent={ext} character={character} title={describe} onStep={setStep} />
        <button
          type="button"
          onClick={() => setUserPaused((v) => !v)}
          aria-label={userPaused ? "Play animation" : "Pause animation and show the steps"}
          className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-accent-deep shadow-sm ring-1 ring-line hover:bg-accent-soft"
        >
          {userPaused ? <Play size={17} strokeWidth={2.4} aria-hidden /> : <Pause size={17} strokeWidth={2.4} aria-hidden />}
        </button>
      </div>
      <p className={`mt-2 min-h-[1.5em] text-center text-ui font-semibold ${dark ? "text-white" : "text-ink"}`}>{caption}</p>
      {userPaused && <div className="mt-2">{stills}</div>}
    </div>
  );
}
