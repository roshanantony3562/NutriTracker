"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { getExercise } from "@/lib/workout/exercises";
import { extentX, poseAt } from "@/lib/workout/figure";
import { useCharacter } from "./CharacterContext";
import { Figure3D, FigureStill } from "./Figure3D";

/**
 * Animated tutorial for one exercise: the stick figure loops through the movement's keyframes,
 * with a caption for the current phase. Pauses when off-screen; under reduced motion (or when the
 * person presses pause) it shows the key positions side by side instead of moving.
 */
export function ExerciseAnimation({ slug, className = "", tone = "light", paused: pausedProp = false }: { slug: string; className?: string; tone?: "light" | "dark"; paused?: boolean }) {
  const character = useCharacter();
  const ex = getExercise(slug);
  const anim = ex?.anim;
  const ext = useMemo(() => (anim ? extentX(anim) : ([0, 0] as [number, number])), [anim]);
  const [t, setT] = useState(0);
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
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      setT((v) => v + (now - last));
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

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

  // Still strip: reduced motion or paused by the person.
  if (reduced || userPaused) {
    const frames = anim.wrap ? anim.frames.slice(1) : anim.frames;
    return (
      <div ref={box} className={className}>
        <ol className={`grid gap-2 ${frames.length >= 4 ? "grid-cols-2" : frames.length === 3 ? "grid-cols-3" : "grid-cols-2"}`} aria-label={describe}>
          {frames.map((f, i) => (
            <li key={i} className={`rounded-2xl p-1.5 ${dark ? "bg-white" : "bg-surface ring-1 ring-line"}`}>
              <FigureStill slug={slug} frame={anim.frames.indexOf(f)} character={character} className="aspect-[160/138] h-auto w-full" />
              <p className="px-1 pb-1 text-caption leading-snug text-ink">
                <b className="mr-1 text-cta">{i + 1}</b>
                {f.label}
              </p>
            </li>
          ))}
        </ol>
        {!reduced && (
          <button type="button" onClick={() => setUserPaused(false)} className={`mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-small font-semibold ${dark ? "text-white hover:bg-white/10" : "text-accent hover:bg-accent-soft"}`}>
            <Play size={16} strokeWidth={2.4} aria-hidden /> Play animation
          </button>
        )}
      </div>
    );
  }

  const { pose, frame } = poseAt(anim, t);
  const caption = anim.frames[frame]?.label ?? steps[0]?.label;
  return (
    <div ref={box} className={className}>
      <div className="relative overflow-hidden rounded-[20px] bg-white ring-1 ring-black/5">
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#faf5f1] to-transparent" aria-hidden />
        <Figure3D anim={anim} pose={pose} extent={ext} character={character} title={describe} />
        <button
          type="button"
          onClick={() => setUserPaused(true)}
          aria-label="Pause animation and show the steps"
          className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-accent-deep shadow-sm ring-1 ring-line hover:bg-accent-soft"
        >
          <Pause size={17} strokeWidth={2.4} />
        </button>
      </div>
      <p className={`mt-2 min-h-[1.5em] text-center text-ui font-semibold ${dark ? "text-white" : "text-ink"}`}>{caption}</p>
    </div>
  );
}
