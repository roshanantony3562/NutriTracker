"use client";

import { useEffect, useId, useRef, useState } from "react";

export interface WeightPoint {
  date: string; // YYYY-MM-DD
  weightKg: number;
}

const DAY = 86_400_000;
const t = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const shortDate = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(t(iso)));
const longDate = (iso: string) => new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(t(iso)));
const kg = (v: number) => v.toLocaleString("en-IN", { maximumFractionDigits: 1 });

function niceStep(range: number) {
  for (const s of [0.5, 1, 2, 5, 10, 20, 50]) if (range / s <= 5) return s;
  return 100;
}

/**
 * Weight over time: one 2px line with a light wash, a dashed goal reference line labelled at its end,
 * hairline gridlines, and a crosshair + tooltip (pointer or arrow keys). The history list on the page is the table view.
 */
export function WeightChart({ points, goalKg }: { points: WeightPoint[]; goalKg: number | null }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  const gradId = useId();

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (points.length === 0) return null;

  const H = 220;
  const pad = { l: 40, r: goalKg !== null ? 78 : 16, t: 14, b: 28 };
  const iw = w - pad.l - pad.r;
  const ih = H - pad.t - pad.b;

  const values = points.map((p) => p.weightKg).concat(goalKg !== null ? [goalKg] : []);
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi - lo < 2) {
    lo -= 1;
    hi += 1;
  }
  const step = niceStep(hi - lo);
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(Math.round(v * 10) / 10);

  const t0 = t(points[0].date);
  const t1 = t(points[points.length - 1].date);
  const span = Math.max(t1 - t0, DAY);
  const x = (iso: string) => (points.length === 1 ? pad.l + iw / 2 : pad.l + ((t(iso) - t0) / span) * iw);
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * ih;

  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(p.weightKg).toFixed(1)}`).join("");
  const area = points.length > 1 ? `${line}L${x(points[points.length - 1].date).toFixed(1)},${pad.t + ih}L${x(points[0].date).toFixed(1)},${pad.t + ih}Z` : "";
  const last = points[points.length - 1];
  const active = hover !== null ? points[hover] : null;

  const nearest = (clientX: number) => {
    const box = wrap.current?.getBoundingClientRect();
    if (!box) return;
    const px = clientX - box.left;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.date) - px) < Math.abs(x(points[best].date) - px)) best = i;
    });
    setHover(best);
  };

  const first = points[0];
  const summary = `Weight chart: ${points.length} ${points.length === 1 ? "entry" : "entries"} from ${longDate(first.date)} (${kg(first.weightKg)} kg) to ${longDate(last.date)} (${kg(last.weightKg)} kg)${goalKg !== null ? `. Goal ${kg(goalKg)} kg` : ""}. Use the arrow keys to read each entry.`;

  return (
    <div
      ref={wrap}
      className="relative select-none rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
      tabIndex={0}
      role="group"
      aria-label={summary}
      onPointerMove={(e) => nearest(e.clientX)}
      onPointerLeave={() => setHover(null)}
      onBlur={() => setHover(null)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          const d = e.key === "ArrowLeft" ? -1 : 1;
          setHover((h) => Math.min(points.length - 1, Math.max(0, (h ?? (d > 0 ? -1 : points.length)) + d)));
        } else if (e.key === "Escape") setHover(null);
      }}
    >
      <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} className="block max-w-full" aria-hidden>
        <defs>
          <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--accent)" stopOpacity="0.14" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Gridlines + y ticks */}
        {ticks.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={pad.l + iw} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={1} />
            <text x={pad.l - 8} y={y(v)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--muted)" className="tabular-nums">
              {kg(v)}
            </text>
          </g>
        ))}

        {/* X labels: first and last date */}
        <text x={x(first.date)} y={H - 8} textAnchor={points.length === 1 ? "middle" : "start"} fontSize={11} fill="var(--muted)">
          {shortDate(first.date)}
        </text>
        {points.length > 1 && (
          <text x={x(last.date)} y={H - 8} textAnchor="end" fontSize={11} fill="var(--muted)">
            {shortDate(last.date)}
          </text>
        )}

        {area && <path d={area} fill={`url(#${gradId})`} />}

        {/* Goal reference line: under the data line, labelled with name and number */}
        {goalKg !== null && (
          <g>
            <line x1={pad.l} x2={pad.l + iw} y1={y(goalKg)} y2={y(goalKg)} stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="6 4" />
            <text x={pad.l + iw + 8} y={y(goalKg)} dy="0.32em" fontSize={11.5} fontWeight={600} fill="var(--muted)">
              Goal {kg(goalKg)}
            </text>
          </g>
        )}

        <path d={line} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

        {/* Crosshair */}
        {active && <line x1={x(active.date)} x2={x(active.date)} y1={pad.t} y2={pad.t + ih} stroke="var(--line-strong)" strokeWidth={1} />}

        {/* Latest point (end marker), and the hovered point */}
        <circle cx={x(last.date)} cy={y(last.weightKg)} r={5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />
        {active && active !== last && <circle cx={x(active.date)} cy={y(active.weightKg)} r={5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />}
      </svg>

      {active && (
        <div
          role="status"
          className="pointer-events-none absolute top-1 z-10 rounded-xl bg-accent-night px-3 py-2 text-white shadow-lg"
          style={{
            left: Math.min(Math.max(x(active.date) - 60, 0), w - 132),
            width: 132,
          }}
        >
          <b className="block text-ui font-bold tabular-nums">{kg(active.weightKg)} kg</b>
          <span className="block text-caption text-on-accent-muted">{longDate(active.date)}</span>
        </div>
      )}
    </div>
  );
}
