"use client";

import { useEffect, useRef, useState } from "react";
import type { Figure } from "./bodyPath";
import css from "./hydration.module.css";
import { HydrationFigure } from "./HydrationFigure";

const litres = (ml: number) => (ml / 1000).toLocaleString("en-IN", { maximumFractionDigits: 2 });

/** Counts from the number on screen to the new one. The first render shows the saved value straight away. */
function useCount(value: number) {
  const [shown, setShown] = useState(value);
  const now = useRef(value);
  useEffect(() => {
    const from = now.current;
    if (from === value) return;
    const time = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1100;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(t) {
      const p = time ? Math.min(1, Math.max(0, (t - start) / time)) : 1;
      now.current = p === 1 ? value : from + (value - from) * (1 - (1 - p) ** 4);
      setShown(now.current);
      if (p < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return shown;
}

/** One 250 ml tumbler; the one being drunk now is part full. */
function Glass({ fill, order }: { fill: number; order: number }) {
  return (
    <svg viewBox="0 0 24 30" className={css.glass} aria-hidden>
      <path d="M3 2.5h18l-2.2 23a2.4 2.4 0 0 1-2.4 2.2H7.6a2.4 2.4 0 0 1-2.4-2.2z" fill="#ffffff" fillOpacity="0.8" />
      <g clipPath="url(#hydration-glass-shape)">
        <rect className={css.glassWater} style={{ transform: `scaleY(${fill})`, transitionDelay: `${(order % 8) * 45}ms` }} x="2" y="6" width="20" height="21.7" fill="url(#hydration-glass-water)" />
      </g>
      <path d="M3 2.5h18l-2.2 23a2.4 2.4 0 0 1-2.4 2.2H7.6a2.4 2.4 0 0 1-2.4-2.2z" fill="none" stroke={fill > 0 ? "#2f7fdc" : "#a9c8ea"} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M7 8.5l1.2 13" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/**
 * The hydration card. It only draws what the server read from the saved entries (`totalMl`, `goalMl`, `pct`), so each
 * animation runs when the saved data has changed. `children` is the form that adds water.
 */
export function HydrationHero({
  figure,
  date,
  totalMl,
  goalMl,
  pct,
  status,
  glassMl,
  children,
}: {
  figure: Figure;
  date: string;
  totalMl: number;
  goalMl: number;
  pct: number;
  status: string;
  glassMl: number;
  children: React.ReactNode;
}) {
  /* What changed since the last render, on the same day. Moving to another day is not a drink. */
  const [last, setLast] = useState({ date, totalMl });
  const [change, setChange] = useState({ id: 0, splash: 0, ml: 0 });
  if (last.date !== date || last.totalMl !== totalMl) {
    const ml = last.date === date ? totalMl - last.totalMl : 0;
    setLast({ date, totalMl });
    setChange({ id: change.id + 1, splash: ml > 0 ? change.splash + 1 : change.splash, ml });
  }

  const shownPct = useCount(Math.round(pct * 100));
  const shownTotal = useCount(totalMl);
  const goalGlasses = Math.max(1, Math.round(goalMl / glassMl));
  const fullGlasses = Math.floor(totalMl / glassMl);
  const glasses = Math.max(goalGlasses, Math.ceil(totalMl / glassMl));
  const gap = goalMl - shownTotal;

  return (
    <section aria-labelledby="today" className={`rise ${css.card}`}>
      <div className={css.stage}>
        <HydrationFigure figure={figure} pct={pct} splash={change.splash} label={`${litres(totalMl)} of ${litres(goalMl)} litres`} />
        {change.ml > 0 && (
          <span key={change.id} className={css.added} aria-hidden>
            +{change.ml.toLocaleString("en-IN")} ml
          </span>
        )}
      </div>

      <div className={css.panel}>
        <div>
          <h2 id="today" className={css.status}>
            {status}
          </h2>
          <div className={css.numbers}>
            <p className={css.percent}>
              <span className="sr-only">{Math.round(pct * 100)}% of your goal</span>
              <span aria-hidden>
                {Math.round(shownPct)}
                <small>%</small>
              </span>
            </p>
            <dl className={css.amounts}>
              <div>
                <dt>Consumed</dt>
                <dd>
                  <span className="sr-only">{litres(totalMl)} litres</span>
                  <span aria-hidden>{litres(Math.round(shownTotal / 10) * 10)} L</span>
                </dd>
              </div>
              <div>
                <dt>{totalMl > goalMl ? "Above goal" : "Remaining"}</dt>
                <dd>
                  <span className="sr-only">{litres(Math.abs(goalMl - totalMl))} litres</span>
                  <span aria-hidden>{litres(Math.round(Math.abs(gap) / 10) * 10)} L</span>
                </dd>
              </div>
              <div>
                <dt>Goal</dt>
                <dd>{litres(goalMl)} L</dd>
              </div>
            </dl>
          </div>
        </div>

        {children}

        <div>
          <svg width="0" height="0" className="absolute" aria-hidden>
            <defs>
              <clipPath id="hydration-glass-shape">
                <path d="M3 2.5h18l-2.2 23a2.4 2.4 0 0 1-2.4 2.2H7.6a2.4 2.4 0 0 1-2.4-2.2z" />
              </clipPath>
              <linearGradient id="hydration-glass-water" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#6fd8f4" />
                <stop offset="1" stopColor="#2b7fe4" />
              </linearGradient>
            </defs>
          </svg>
          <div role="img" className={css.glasses} aria-label={`${fullGlasses} of ${goalGlasses} glasses of ${glassMl} ml`}>
            {Array.from({ length: glasses }, (_, i) => (
              <Glass key={i} order={i} fill={Math.min(1, Math.max(0, totalMl / glassMl - i))} />
            ))}
          </div>
          <p className={css.note}>
            {fullGlasses} of {goalGlasses} glasses · one glass is {glassMl} ml
          </p>
        </div>
      </div>

      <p role="status" className="sr-only">
        {change.ml > 0 ? `${change.ml} ml added. ` : change.ml < 0 ? `${-change.ml} ml removed. ` : ""}
        {change.ml !== 0 && `${litres(totalMl)} of ${litres(goalMl)} litres.`}
      </p>
    </section>
  );
}
