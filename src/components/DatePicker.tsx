"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

/* Pure ISO-date helpers (UTC arithmetic, so no time-zone drift in the browser). */
const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const plusDays = (s: string, n: number) => {
  const d = toDate(s);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};
const monthStart = (s: string) => `${s.slice(0, 7)}-01`;
const plusMonths = (s: string, n: number) => {
  const d = toDate(monthStart(s));
  d.setUTCMonth(d.getUTCMonth() + n);
  return iso(d);
};
const fmt = (s: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { ...o, timeZone: "UTC" }).format(toDate(s));
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

/**
 * The date label of the day switcher, as a button that opens a month calendar.
 * Future days are disabled (logs can't be written ahead); days with something logged get a dot.
 */
export function DatePicker({
  date,
  today,
  basePath,
  extraQuery = "",
  label,
  marked = [],
}: {
  date: string;
  /** Today in the app's time zone, from the server. */
  today: string;
  /** Page the day links to, as `${basePath}?date=YYYY-MM-DD${extraQuery}`. */
  basePath: string;
  extraQuery?: string;
  label: React.ReactNode;
  /** Days that have entries (shown with a dot). */
  marked?: string[];
}) {
  const router = useRouter();
  const href = (d: string) => `${basePath}?date=${d}${extraQuery}`;
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(monthStart(date)); // first day of the month shown
  const [focus, setFocus] = useState(date); // the day with keyboard focus
  const wrap = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const markedSet = new Set(marked);

  // Reset to the selected day whenever it opens.
  const toggle = () => {
    setOpen((o) => {
      if (!o) {
        setView(monthStart(date));
        setFocus(date);
      }
      return !o;
    });
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  // Move real focus to the focused day (keyboard navigation).
  useEffect(() => {
    if (open) grid.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus();
  }, [open, focus, view]);

  const go = (d: string) => {
    setOpen(false);
    if (d !== date) router.push(href(d));
    trigger.current?.focus();
  };

  const moveFocus = (d: string) => {
    const clamped = d > today ? today : d;
    setFocus(clamped);
    if (monthStart(clamped) !== view) setView(monthStart(clamped));
  };

  const onKey = (e: React.KeyboardEvent) => {
    const keys: Record<string, () => void> = {
      ArrowLeft: () => moveFocus(plusDays(focus, -1)),
      ArrowRight: () => moveFocus(plusDays(focus, 1)),
      ArrowUp: () => moveFocus(plusDays(focus, -7)),
      ArrowDown: () => moveFocus(plusDays(focus, 7)),
      PageUp: () => moveFocus(plusMonths(focus, -1).slice(0, 8) + focus.slice(8)),
      PageDown: () => moveFocus(plusMonths(focus, 1).slice(0, 8) + focus.slice(8)),
      Home: () => moveFocus(plusDays(focus, -((toDate(focus).getUTCDay() + 6) % 7))),
      End: () => moveFocus(plusDays(focus, 6 - ((toDate(focus).getUTCDay() + 6) % 7))),
      Escape: () => {
        setOpen(false);
        trigger.current?.focus();
      },
    };
    const k = keys[e.key];
    if (k) {
      e.preventDefault();
      k();
    }
  };

  // Month grid (Monday first).
  const lead = (toDate(view).getUTCDay() + 6) % 7;
  const days: string[] = [];
  for (let d = view; d.slice(0, 7) === view.slice(0, 7); d = plusDays(d, 1)) days.push(d);
  const canNext = plusMonths(view, 1) <= today;

  return (
    <div ref={wrap} className="relative">
      <button
        ref={trigger}
        type="button"
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        className="inline-flex min-h-9 min-w-[150px] items-center justify-center gap-1.5 rounded-full px-2.5 text-center text-ui hover:bg-accent-soft"
      >
        <CalendarDays size={15} strokeWidth={2.4} className="shrink-0 text-accent-deep" aria-hidden />
        <span>{label}</span>
        <span className="sr-only">, choose a date</span>
      </button>

      {open && (
        <div
          id={id}
          role="dialog"
          aria-label="Choose a date"
          onKeyDown={onKey}
          className="absolute left-1/2 top-full z-40 mt-2 w-[19.5rem] -translate-x-1/2 rounded-3xl bg-surface p-4 shadow-[0_24px_48px_-20px_rgb(20_20_22/0.45)] ring-1 ring-line md:left-0 md:translate-x-0"
        >
          <div className="mb-3 flex items-center justify-between">
            <button type="button" onClick={() => setView(plusMonths(view, -1))} className="flex h-9 w-9 items-center justify-center rounded-full text-accent-deep hover:bg-accent-soft" aria-label="Previous month">
              <ChevronLeft size={18} strokeWidth={2.4} />
            </button>
            <p className="text-ui font-semibold text-ink" aria-live="polite">
              {fmt(view, { month: "long", year: "numeric" })}
            </p>
            <button
              type="button"
              onClick={() => canNext && setView(plusMonths(view, 1))}
              disabled={!canNext}
              className="flex h-9 w-9 items-center justify-center rounded-full text-accent-deep hover:bg-accent-soft disabled:opacity-30 disabled:hover:bg-transparent"
              aria-label="Next month"
            >
              <ChevronRight size={18} strokeWidth={2.4} />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-micro font-semibold text-muted" aria-hidden>
            {WEEKDAYS.map((w) => (
              <span key={w} className="py-1">
                {w}
              </span>
            ))}
          </div>
          <div ref={grid} role="grid" aria-label={fmt(view, { month: "long", year: "numeric" })} className="mt-1 grid grid-cols-7 gap-1">
            {Array.from({ length: lead }, (_, i) => (
              <span key={`x${i}`} aria-hidden />
            ))}
            {days.map((d) => {
              const future = d > today;
              const selected = d === date;
              const isToday = d === today;
              const has = markedSet.has(d);
              return (
                <button
                  key={d}
                  type="button"
                  data-day={d}
                  role="gridcell"
                  tabIndex={d === focus ? 0 : -1}
                  disabled={future}
                  aria-selected={selected}
                  aria-current={isToday ? "date" : undefined}
                  aria-label={`${fmt(d, { weekday: "long", day: "numeric", month: "long" })}${has ? ", has entries" : ""}${future ? ", not available yet" : ""}`}
                  onClick={() => go(d)}
                  className={`relative flex aspect-square items-center justify-center rounded-full text-ui tabular-nums outline-none transition focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 ${
                    selected
                      ? "bg-accent-night font-bold text-white"
                      : future
                        ? "cursor-not-allowed text-muted/40"
                        : isToday
                          ? "font-bold text-cta ring-1 ring-cta/50 hover:bg-accent-soft"
                          : "text-ink hover:bg-accent-soft"
                  }`}
                >
                  {Number(d.slice(8))}
                  {has && <span className={`absolute bottom-1 h-1 w-1 rounded-full ${selected ? "bg-spice" : "bg-cta"}`} aria-hidden />}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-small">
            <span className="flex items-center gap-1.5 text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-cta" aria-hidden /> Has entries
            </span>
            <div className="flex gap-1">
              <button type="button" onClick={() => go(plusDays(today, -1))} className="min-h-9 rounded-full px-3 font-semibold text-accent-deep hover:bg-accent-soft">
                Yesterday
              </button>
              <button type="button" onClick={() => go(today)} className="min-h-9 rounded-full bg-accent-soft px-3 font-semibold text-accent-deep hover:brightness-95">
                Today
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
