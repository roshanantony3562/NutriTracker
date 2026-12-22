"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { type Animation, type Pose } from "@/lib/workout/figure";
import { getExercise } from "@/lib/workout/exercises";
import type { Character } from "@/lib/workout/render";
import { FigureSvg, keyPose } from "./FigureSvg";

type Model3D = typeof import("@/lib/workout/model3d");

/* Three.js is loaded on demand (only on pages that show a figure), once. */
let modPromise: Promise<Model3D | null> | null = null;
function load3D(): Promise<Model3D | null> {
  modPromise ??= import("@/lib/workout/model3d").then((m) => (m.webglAvailable() ? m : null)).catch(() => null);
  return modPromise;
}

/**
 * The live 3D athlete for the tutorial: plays `pose` every frame; drag to turn the camera.
 * Shows the 2D figure until three.js has loaded, and keeps it when WebGL isn't available.
 */
export function Figure3D({ anim, pose, character, extent, title }: { anim: Animation; pose: Pose; character: Character; extent: [number, number]; title?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<InstanceType<Model3D["AthleteScene"]> | null>(null);
  const [ready, setReady] = useState<"loading" | "3d" | "2d">("loading");
  const [turned, setTurned] = useState(false);
  const poseRef = useRef(pose);
  poseRef.current = pose;

  // Create the scene once.
  useEffect(() => {
    let alive = true;
    let ro: ResizeObserver | null = null;
    load3D().then((m) => {
      if (!alive) return;
      const el = canvas.current;
      if (!m || !el) return setReady("2d");
      try {
        const s = new m.AthleteScene(el, { interactive: true });
        scene.current = s;
        const size = () => {
          const r = el.getBoundingClientRect();
          if (r.width > 0) s.resize(r.width, r.height);
          s.render();
        };
        ro = new ResizeObserver(size);
        ro.observe(el);
        s.onUserTurn(() => setTurned(true));
        setReady("3d");
      } catch {
        setReady("2d");
      }
    });
    return () => {
      alive = false;
      ro?.disconnect();
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  // Exercise or athlete changed.
  useEffect(() => {
    const s = scene.current;
    if (ready !== "3d" || !s) return;
    s.setCharacter(character);
    s.setExercise(anim);
    setTurned(false);
    s.setPose(poseRef.current);
    s.render();
  }, [ready, anim, character]);

  // Every frame.
  useEffect(() => {
    const s = scene.current;
    if (ready !== "3d" || !s) return;
    s.setPose(pose);
    s.render();
  }, [ready, pose]);

  return (
    <div className="relative aspect-[160/138] w-full">
      {ready !== "3d" && <FigureSvg anim={anim} pose={pose} extent={extent} character={character} className="absolute inset-0 h-full w-full" title={title} />}
      <canvas
        ref={canvas}
        role={title ? "img" : undefined}
        aria-label={title}
        className={`absolute inset-0 h-full w-full touch-none cursor-grab active:cursor-grabbing ${ready === "3d" ? "" : "invisible"}`}
      />
      {ready === "3d" && (
        <span className="pointer-events-none absolute bottom-2 left-2.5 rounded-full bg-white/85 px-2 py-0.5 text-caption font-semibold text-muted">
          Drag to turn
        </span>
      )}
      {ready === "3d" && turned && (
        <button
          type="button"
          onClick={() => {
            scene.current?.resetView();
            scene.current?.render();
            setTurned(false);
          }}
          className="absolute bottom-2 right-2 inline-flex min-h-9 items-center gap-1 rounded-full bg-white/90 px-3 text-caption font-semibold text-accent-deep shadow-sm ring-1 ring-line hover:bg-accent-soft"
        >
          <RotateCcw size={13} strokeWidth={2.6} aria-hidden /> Reset view
        </button>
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
  if (src) return <img src={src} alt={title ?? ""} className={`object-contain ${className}`} draggable={false} />;
  return <FigureSvg anim={anim} pose={pose} character={character} className={className} title={title} />;
}
