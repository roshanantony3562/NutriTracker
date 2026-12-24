"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { type Animation, poseAt } from "@/lib/workout/figure";
import { getExercise } from "@/lib/workout/exercises";
import type { Character } from "@/lib/workout/render";
import { FigureSvg, keyPose } from "./FigureSvg";

/** Studio backdrop behind the athlete: keeps white shoes and shirts readable. */
export const STUDIO = "bg-[radial-gradient(ellipse_at_50%_38%,#f7f6f4,#dcdbd9)]";

const VIEWS = [
  ["front", "Front"],
  ["side", "Side"],
  ["back", "Back"],
] as const;
type View = (typeof VIEWS)[number][0];

type Model3D = typeof import("@/lib/workout/model3d");

/* Three.js is loaded on demand (only on pages that show a figure), once. */
let modPromise: Promise<Model3D | null> | null = null;
function load3D(): Promise<Model3D | null> {
  modPromise ??= import("@/lib/workout/model3d").then((m) => (m.webglAvailable() ? m : null)).catch(() => null);
  return modPromise;
}

/**
 * The live athlete for the tutorial. It keeps its own clock, so nothing in React re-renders per frame:
 * pausing holds the exact position, playing carries on from it, and turning the camera never touches it.
 * Shows the 2D figure until the 3D one is ready, and keeps it when WebGL isn't available.
 */
export function Figure3D({
  anim,
  playing,
  character,
  extent,
  title,
  onStep,
}: {
  anim: Animation;
  playing: boolean;
  character: Character;
  extent: [number, number];
  title?: string;
  /** The keyframe whose caption applies now; called only when it changes. */
  onStep?: (frame: number) => void;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const scene = useRef<InstanceType<Model3D["AthleteScene"]> | null>(null);
  const [ready, setReady] = useState<"loading" | "3d" | "2d">("loading");
  /** The camera angle: the exercise's own, a standard one, or wherever the person dragged it. */
  const [view, setView] = useState<View | "home" | "free">("home");
  const clock = useRef(0);
  const step = useRef(-1);
  const [flat, setFlat] = useState(() => poseAt(anim, 0).pose);
  const onStepRef = useRef(onStep);
  useEffect(() => {
    onStepRef.current = onStep;
  });

  // Create the scene once. The canvas belongs to the scene, so its WebGL context can be released with it.
  useEffect(() => {
    let alive = true;
    let ro: ResizeObserver | null = null;
    let made: InstanceType<Model3D["AthleteScene"]> | null = null;
    const box = holder.current;
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing";
    canvas.setAttribute("aria-hidden", "true");
    const lost = () => alive && setReady("2d");
    load3D().then((m) => {
      if (!alive) return;
      if (!m || !box) return setReady("2d");
      try {
        const s = new m.AthleteScene(canvas, { interactive: true });
        made = scene.current = s;
        box.append(canvas);
        canvas.addEventListener("webglcontextlost", lost);
        ro = new ResizeObserver(() => {
          const r = box.getBoundingClientRect();
          if (r.width > 0) s.resize(r.width, r.height);
          s.render();
        });
        ro.observe(box);
        s.onUserTurn(() => setView("free"));
        setReady("3d");
      } catch {
        setReady("2d");
      }
    });
    return () => {
      alive = false;
      ro?.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      made?.dispose();
      canvas.remove();
      scene.current = null;
    };
  }, []);

  // Another exercise starts from its beginning.
  useEffect(() => {
    clock.current = 0;
    step.current = -1;
  }, [anim]);

  // Exercise or athlete changed.
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    if (ready !== "3d") return;
    let alive = true;
    load3D().then(async (m) => {
      try {
        await m?.prepareAthlete(character);
        const s = scene.current;
        if (!alive || !s) return;
        s.setCharacter(character);
        s.setExercise(anim);
        setView("home");
        s.setTime(clock.current);
        s.render();
        setShown(character);
      } catch {
        if (alive) setReady("2d");
      }
    });
    return () => {
      alive = false;
    };
  }, [ready, anim, character]);

  // The clock.
  const live = ready === "3d" && shown !== null;
  useEffect(() => {
    const show = (dt: number) => {
      const s = scene.current;
      if (live && s) {
        s.setTime(clock.current);
        s.render();
        if (dt) s.pace(dt);
      } else setFlat(poseAt(anim, clock.current).pose);
      const { frame } = poseAt(anim, clock.current);
      if (frame !== step.current) {
        step.current = frame;
        onStepRef.current?.(frame);
      }
    };
    if (!playing) return;
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      const dt = last ? now - last : 0;
      last = now;
      // After a stall (tab in the background, slow page) carry on from here rather than jumping ahead.
      clock.current += Math.min(dt, 80);
      show(dt);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, live, anim]);

  return (
    <div className="w-full">
      <div className={`relative aspect-[160/138] w-full ${STUDIO}`} role={title ? "img" : undefined} aria-label={title}>
        {!live && <FigureSvg anim={anim} pose={flat} extent={extent} character={character} className="absolute inset-0 h-full w-full" />}
        <div ref={holder} className={`absolute inset-0 ${live ? "" : "invisible"}`} />
        {live && view === "home" && (
          <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-full bg-white/85 px-2 py-0.5 text-caption font-semibold text-muted">Drag to turn</span>
        )}
      </div>
      {/* Below the picture, so nothing covers the feet. The row keeps its height while the athlete loads. */}
      {ready !== "2d" && (
        <div className={`flex min-h-[3.25rem] items-center justify-between gap-2 border-t border-line px-2 py-1.5 ${live ? "" : "invisible"}`}>
          <div role="group" aria-label="Camera angle" className="inline-flex rounded-full bg-bg p-0.5 ring-1 ring-line">
            {VIEWS.map(([v, label]) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => {
                  scene.current?.viewFrom(v);
                  setView(v);
                }}
                className={`min-h-9 rounded-full px-3 text-caption font-semibold ${view === v ? "bg-accent-night text-white" : "text-accent-deep hover:bg-accent-soft"}`}
              >
                {label}
              </button>
            ))}
          </div>
          {view !== "home" && (
            <button
              type="button"
              onClick={() => {
                scene.current?.resetView();
                setView("home");
              }}
              className="inline-flex min-h-9 items-center gap-1 rounded-full bg-white px-3 text-caption font-semibold text-accent-deep ring-1 ring-line hover:bg-accent-soft"
            >
              <RotateCcw size={13} strokeWidth={2.6} aria-hidden /> Reset<span className="sr-only"> view</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * A still 3D render of one position (thumbnails and the step strip), drawn by one shared off-screen
 * renderer and shown as an image. The 2D figure shows until it is ready, or if WebGL isn't available.
 */
export function FigureStill({
  slug,
  frame,
  character,
  className = "",
  title,
}: {
  slug: string;
  /** Keyframe index; defaults to the exercise's key position. */
  frame?: number;
  character: Character;
  className?: string;
  title?: string;
}) {
  const ex = getExercise(slug);
  const anim = ex?.anim;
  const pose = anim ? (frame === undefined ? keyPose(anim) : anim.frames[frame]?.pose ?? keyPose(anim)) : null;
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!anim || !pose) return;
    let alive = true;
    load3D().then(async (m) => {
      if (!m || !alive) return;
      try {
        const url = await m.snapshot(`${slug}#${frame ?? "key"}`, anim, pose, character);
        if (alive) setSrc(url);
      } catch {
        /* keep the 2D figure */
      }
    });
    return () => {
      alive = false;
    };
  }, [slug, frame, character, anim, pose]);

  if (!anim || !pose) return null;
  // eslint-disable-next-line @next/next/no-img-element -- a generated data URL; next/image can't optimise it
  if (src) return <img src={src} alt={title ?? ""} className={`rounded-xl object-contain ${STUDIO} ${className}`} draggable={false} />;
  return <FigureSvg anim={anim} pose={pose} character={character} className={className} title={title} />;
}
