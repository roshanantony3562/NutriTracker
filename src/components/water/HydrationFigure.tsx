"use client";

import { useEffect, useRef } from "react";
import { BODIES, BODY_BOTTOM, BODY_TOP, type Figure } from "./bodyPath";
import css from "./hydration.module.css";

const W = 240;
const H = 400;

/** A repeating wave with water under it. y = 0 is the still surface; it is one wavelength longer than needed so it can loop. */
function wave(length: number, height: number) {
  let d = `M${-length} 0`;
  for (let x = -length; x < W + length; x += length) d += `q${length / 4} ${-height} ${length / 2} 0t${length / 2} 0`;
  return { crest: d, body: `${d}V${H + 40}H${-length}Z` };
}
const BACK = wave(128, 11);
const MIDDLE = wave(192, 9);
const FRONT = wave(160, 8);

/* x stays inside the legs or trunk of both figures; `depth` is how far down the water a bubble starts. */
const BUBBLES = [
  { x: 98, r: 2.6, depth: 0.96, time: 6.4, wait: 0 },
  { x: 142, r: 2, depth: 0.9, time: 7.2, wait: -2.6 },
  { x: 101, r: 1.5, depth: 0.7, time: 5.2, wait: -3.4 },
  { x: 140, r: 3, depth: 0.76, time: 6.8, wait: -4.8 },
  { x: 108, r: 2.2, depth: 0.55, time: 5.8, wait: -1.2 },
  { x: 133, r: 1.6, depth: 0.5, time: 4.9, wait: -3.9 },
  { x: 120, r: 2.8, depth: 0.42, time: 5.5, wait: -2.1 },
  { x: 126, r: 1.4, depth: 0.62, time: 6.1, wait: -0.7 },
];

/** The body, filled from the feet up. `pct` is today's water divided by the goal; `splash` changes when water is added. */
export function HydrationFigure({ figure, pct, splash, label }: { figure: Figure; pct: number; splash: number; label: string }) {
  const body = BODIES[figure];
  const svg = useRef<SVGSVGElement>(null);
  const swell = useRef<SVGGElement>(null);
  const level = Math.min(1, Math.max(0, pct));
  /* A first sip has to show, so any water covers at least the feet. Full goes just past the head, waves included. */
  const height = level === 0 ? -14 : level === 1 ? BODY_BOTTOM - BODY_TOP + 14 : Math.max(level, 0.05) * (BODY_BOTTOM - BODY_TOP);
  const surface = BODY_BOTTOM - height;

  /* New water makes the surface heave, then calm down. */
  useEffect(() => {
    if (!splash || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    swell.current?.animate?.([1, 2.5, 0.7, 1.6, 1].map((s) => ({ transform: `scaleY(${s})` })), { duration: 2200, easing: "ease-in-out" });
  }, [splash]);

  /* No drawing work while the figure is scrolled out of view. */
  useEffect(() => {
    const el = svg.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const seen = new IntersectionObserver(([e]) => el.toggleAttribute("data-still", !e.isIntersecting));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  return (
    <svg ref={svg} role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} className={css.figure}>
      <defs>
        <clipPath id="hydration-body">
          <path d={body.path} />
        </clipPath>
        <linearGradient id="hydration-water" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="390">
          <stop offset="0" stopColor="#5fd6f3" stopOpacity="0.86" />
          <stop offset="0.3" stopColor="#36aef0" stopOpacity="0.92" />
          <stop offset="1" stopColor="#1c69da" />
        </linearGradient>
        <linearGradient id="hydration-glass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="1" stopColor="#dcebfc" stopOpacity="0.8" />
        </linearGradient>
        <linearGradient id="hydration-light" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#ffffff" stopOpacity="0.3" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="hydration-floor">
          <stop offset="0" stopColor="#1c5fb8" stopOpacity="0.32" />
          <stop offset="1" stopColor="#1c5fb8" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx="120" cy="390" rx="84" ry="9" fill="url(#hydration-floor)" />
      <path d={body.path} fill="url(#hydration-glass)" />

      <g clipPath="url(#hydration-body)">
        <g className={css.level} style={{ transform: `translateY(${surface}px)` }}>
          <g ref={swell}>
            <path className={`${css.drift} ${css.back}`} d={BACK.body} fill="#8be6f7" fillOpacity="0.55" />
            <path className={`${css.drift} ${css.middle}`} d={MIDDLE.body} fill="#4cc3f2" fillOpacity="0.5" />
            <g className={`${css.drift} ${css.front}`}>
              <path d={FRONT.body} fill="url(#hydration-water)" />
              <path d={FRONT.crest} fill="none" stroke="#ffffff" strokeOpacity="0.75" strokeWidth="1.4" />
            </g>
          </g>
          {/* light falling through the water */}
          <g className={css.light}>
            <rect x="40" y="8" width="44" height="420" transform="skewX(-8)" fill="url(#hydration-light)" />
            <rect x="122" y="8" width="54" height="420" transform="skewX(-8)" fill="url(#hydration-light)" />
            <rect x="206" y="8" width="44" height="420" transform="skewX(-8)" fill="url(#hydration-light)" />
          </g>
          {level > 0 &&
            BUBBLES.map((b) => (
              <g
                key={b.x}
                className={css.bubble}
                style={{ ["--from" as string]: `${b.depth * height}px`, animationDuration: `${b.time}s`, animationDelay: `${b.wait}s` }}
              >
                <circle cx={b.x} cy="0" r={b.r} fill="#ffffff" fillOpacity="0.22" stroke="#ffffff" strokeOpacity="0.8" strokeWidth="0.7" />
                <circle cx={b.x - b.r * 0.35} cy={-b.r * 0.35} r={b.r * 0.25} fill="#ffffff" />
              </g>
            ))}
        </g>
        {splash > 0 && (
          <g key={splash} className={css.sheen}>
            <rect x="-120" y="0" width="100" height="400" transform="skewX(-10)" fill="url(#hydration-light)" />
          </g>
        )}
      </g>

      {/* the glass itself: baked edge shading (plain inside, no highlights), so nothing here is recomputed per frame */}
      <image href={body.shade} width={W} height={H} />
      <path d={body.path} fill="none" stroke="#8fbdec" strokeOpacity="0.75" strokeWidth="1" />
    </svg>
  );
}
