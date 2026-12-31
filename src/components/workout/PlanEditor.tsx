"use client";

import { ArrowDown, ArrowUp, Plus, Repeat2, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { saveCustomDays } from "@/app/actions/workout";
import { useSaving } from "@/components/saving";
import { type CustomDay, type CustomItem, LIMITS, WEEKDAYS } from "@/lib/workout/custom";
import { priceItem } from "@/lib/workout/engine";
import { type ExerciseDef, getExercise, type Pattern } from "@/lib/workout/exercises";
import { DIFFICULTY_LABEL } from "@/lib/workout/format";
import type { Character } from "@/lib/workout/render";
import { PHASE_LABEL, type Phase } from "@/lib/workout/types";
import { CharacterProvider } from "./CharacterContext";
import { PATTERN_LABEL, searchText, Thumb } from "./ExerciseLibrary";
import { ExerciseSheet } from "./ExerciseSheet";

type Plan = Pick<CustomDay, "kind" | "title" | "items">;
export interface EditorDay {
  weekday: number;
  isToday: boolean;
  /** When a change to this day takes effect: a day that has passed or was started keeps its workout. */
  applies: "this week" | "next week";
  started: boolean;
  auto: Plan;
  saved: CustomDay | null;
  suggestion: { title: string; items: CustomItem[] };
}
export interface EditorChoice {
  slug: string;
  main: CustomItem;
  gentle: CustomItem;
}

const PHASES: Phase[] = ["warmup", "main", "cooldown"];
const same = (a: Plan, b: Plan) => a.kind === b.kind && (a.kind === "rest" || JSON.stringify([a.title, a.items.map(row)]) === JSON.stringify([b.title, b.items.map(row)]));
const row = (x: CustomItem) => [x.slug, x.phase, x.sets, x.reps, x.durationSec, x.restSec];
const steps = (from: number, to: number, by: number, current: number) => {
  const xs = Array.from({ length: Math.floor((to - from) / by) + 1 }, (_, i) => from + i * by);
  return xs.includes(current) ? xs : [...xs, current].sort((a, b) => a - b);
};

/** Edit any weekday of the plan. Nothing is saved until "Save changes"; a day left alone stays automatic. */
export function PlanEditor({ days, choices, character, weightKg, maxSets, suggestedDays, level }: { days: EditorDay[]; choices: EditorChoice[]; character: Character; weightKg: number | null; maxSets: number; suggestedDays: number; level: number }) {
  const [at, setAt] = useState(() => days.find((d) => d.isToday)?.weekday ?? 0);
  // Unsaved edits by weekday. null: back to the automatic plan.
  const [drafts, setDrafts] = useState<Record<number, Plan | null>>({});
  const [lastWorkout, setLastWorkout] = useState<Record<number, Plan>>({});
  const [picking, setPicking] = useState<{ phase: Phase; swap?: string } | null>(null);
  const [tutorial, setTutorial] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useSaving();

  const allowed = new Map(choices.map((c) => [c.slug, c]));
  const planOf = (d: EditorDay): Plan => (d.weekday in drafts ? (drafts[d.weekday] ?? d.auto) : (d.saved ?? d.auto));
  const isOwn = (d: EditorDay) => (d.weekday in drafts ? drafts[d.weekday] !== null : !!d.saved);
  const day = days[at];
  const plan = planOf(day);
  const own = isOwn(day);
  const name = WEEKDAYS[at];
  const changed = Object.keys(drafts).map(Number).sort();
  const training = days.filter((d) => planOf(d).kind === "workout").length;
  const minutes = Math.round(plan.items.reduce((t, x) => t + (priceItem(x, weightKg)?.estSec ?? 0), 0) / 60);

  useEffect(() => {
    if (!changed.length) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed.length]);

  /** Keep a draft only while it differs from what's saved. */
  const set = (next: Plan | null) => {
    setMessage(null);
    setDrafts((all) => {
      const rest = { ...all };
      delete rest[at];
      const back = next === null || same(next, day.auto);
      const unchanged = back ? !day.saved : !!day.saved && same(next, day.saved);
      return unchanged ? rest : { ...rest, [at]: back ? null : next };
    });
  };
  const setItems = (items: CustomItem[]) => set({ ...plan, items: PHASES.flatMap((p) => items.filter((x) => x.phase === p)) });
  const patch = (slug: string, p: Partial<CustomItem>) => setItems(plan.items.map((x) => (x.slug === slug ? { ...x, ...p } : x)));
  const move = (slug: string, by: -1 | 1) => {
    const items = [...plan.items];
    const i = items.findIndex((x) => x.slug === slug);
    [items[i], items[i + by]] = [items[i + by], items[i]];
    setItems(items);
  };
  const setKind = (kind: Plan["kind"]) => {
    if (kind === plan.kind) return;
    if (kind === "rest") {
      setLastWorkout((all) => ({ ...all, [at]: plan }));
      set({ kind, title: "", items: [] });
    } else {
      const from = lastWorkout[at] ?? [day.saved, day.auto].find((p) => p?.kind === "workout") ?? day.suggestion;
      set({ kind, title: from.title, items: from.items.map((x) => ({ ...x, sets: Math.min(x.sets, maxSets) })) });
    }
  };
  const pick = (slug: string) => {
    const c = allowed.get(slug);
    if (!c || !picking) return;
    const { phase, swap } = picking;
    const fresh: CustomItem = { ...(phase === "main" ? c.main : c.gentle), phase };
    setItems(swap ? plan.items.map((x) => (x.slug === swap ? { ...fresh, sets: x.sets, restSec: x.restSec } : x)) : [...plan.items, fresh]);
    setPicking(null);
  };

  const save = () =>
    start(async () => {
      setMessage(null);
      const empty = changed.find((w) => drafts[w]?.kind === "workout" && !drafts[w]?.items.length);
      if (empty !== undefined) {
        setAt(empty);
        return setMessage({ ok: false, text: `Add at least one exercise to ${WEEKDAYS[empty]}, or make it a rest day.` });
      }
      try {
        const r = await saveCustomDays(changed.map((weekday) => ({ weekday, day: drafts[weekday] ? { weekday, ...drafts[weekday] } : null })));
        if (!r.ok) return setMessage({ ok: false, text: r.error ?? "Something went wrong. Please try again." });
        const later = changed.filter((w) => days[w].applies === "next week").map((w) => WEEKDAYS[w]);
        setDrafts({});
        setLastWorkout({});
        setMessage({ ok: true, text: `Saved. ${later.length ? `${later.join(", ")}: your change starts next week.` : "Your plan is updated."}` });
      } catch {
        setMessage({ ok: false, text: "Couldn't reach the server. Your changes are still here; try again." });
      }
    });

  return (
    <CharacterProvider value={character}>
      <div className="space-y-5">
        {/* ---------- The week ---------- */}
        <div role="group" aria-label="Day to edit" className="card grid grid-cols-7 gap-1 p-2 sm:gap-2 sm:p-3">
          {days.map((d) => (
            <button
              key={d.weekday}
              type="button"
              aria-pressed={d.weekday === at}
              aria-label={`${WEEKDAYS[d.weekday]}: ${planOf(d).kind === "rest" ? "rest day" : planOf(d).title || "My workout"}${isOwn(d) ? ", set by you" : ", automatic"}${d.weekday in drafts ? ", not saved yet" : ""}`}
              onClick={() => {
                setAt(d.weekday);
                if (!message?.ok) setMessage(null);
              }}
              className="flex min-h-16 min-w-0 flex-col items-center justify-center rounded-xl px-0.5 py-2 text-ink transition hover:bg-accent-soft aria-pressed:bg-accent aria-pressed:text-accent-ink"
            >
              <span className="text-ui font-semibold">{WEEKDAYS[d.weekday].slice(0, 3)}</span>
              <span className="text-micro opacity-80">{planOf(d).kind === "rest" ? "Rest" : "Train"}</span>
              <span className="mt-0.5 h-4 text-micro font-semibold">{d.weekday in drafts ? "Edited" : isOwn(d) ? "Yours" : ""}</span>
            </button>
          ))}
        </div>

        {training > suggestedDays && (
          <p className="rounded-2xl bg-warn-soft px-4 py-3 text-ui leading-snug text-warn">
            {training} training days a week is more than the {suggestedDays} we&apos;d suggest for you now.{training === 7 ? " Keep at least one rest day so your body can recover." : ""}
          </p>
        )}

        {/* ---------- The chosen day ---------- */}
        <section aria-labelledby="day-h" className="space-y-5">
          <div className="card space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="day-h" className="text-heading font-bold leading-tight text-ink">
                  {name}
                </h2>
                <p className="mt-0.5 text-small text-muted">
                  {own ? "Set by you, the same every week." : "Automatic: changes with your plan."}
                  {plan.kind === "workout" && ` About ${minutes} min.`}
                </p>
              </div>
              <div role="group" aria-label={`${name} is a`} className="flex gap-2">
                {(["workout", "rest"] as const).map((k) => (
                  <button key={k} type="button" className="pick min-h-11" aria-pressed={plan.kind === k} onClick={() => setKind(k)}>
                    {k === "workout" ? "Training day" : "Rest day"}
                  </button>
                ))}
              </div>
            </div>
            {plan.kind === "workout" && (
              <label className="block max-w-md text-caption font-medium text-muted">
                Workout name
                <input className="input mt-1" value={plan.title} maxLength={LIMITS.title} placeholder="My workout" autoComplete="off" onChange={(e) => set({ ...plan, title: e.target.value })} />
              </label>
            )}
            {day.applies === "next week" && (
              <p className="text-small leading-snug text-muted">{day.started ? "You've already started today's workout, so changes here begin next week." : `This week's ${name} has passed, so changes here begin next week.`}</p>
            )}
            {own && (
              <button type="button" className="btn-secondary" onClick={() => set(null)}>
                Use the automatic plan for {name}
              </button>
            )}
          </div>

          {plan.kind === "rest" ? (
            <p className="card p-5 text-ui leading-snug text-muted">A rest day, with a few optional minutes of gentle mobility. To add exercises, make it a training day.</p>
          ) : (
            PHASES.map((phase) => {
              const items = plan.items.filter((x) => x.phase === phase);
              return (
                <div key={phase}>
                  <h3 className="mb-2 px-1 text-title font-semibold text-ink">{PHASE_LABEL[phase]}</h3>
                  {items.length > 0 && (
                    <ul className="grid gap-2.5 xl:grid-cols-2">
                      {items.map((x, i) => (
                        <ItemRow
                          key={x.slug}
                          x={x}
                          suitable={allowed.has(x.slug)}
                          harder={(getExercise(x.slug)?.difficulty ?? 1) > level}
                          maxSets={maxSets}
                          first={i === 0}
                          last={i === items.length - 1}
                          onOpen={() => setTutorial(x.slug)}
                          onPatch={(p) => patch(x.slug, p)}
                          onMove={(by) => move(x.slug, by)}
                          onSwap={() => setPicking({ phase, swap: x.slug })}
                          onRemove={() => setItems(plan.items.filter((y) => y.slug !== x.slug))}
                        />
                      ))}
                    </ul>
                  )}
                  <button type="button" className="btn-secondary mt-2.5" disabled={plan.items.length >= LIMITS.items} aria-label={`Add exercise to ${PHASE_LABEL[phase]}`} onClick={() => setPicking({ phase })}>
                    <Plus size={18} strokeWidth={2.4} aria-hidden /> Add exercise
                  </button>
                </div>
              );
            })
          )}
        </section>

        {/* ---------- Saving ---------- */}
        {(changed.length > 0 || message) && (
          <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[45] mr-[4.5rem] rounded-2xl bg-white p-3 shadow-card ring-1 ring-line-strong md:bottom-4 md:mr-24">
            {message && (
              <p role={message.ok ? "status" : "alert"} className={`text-ui leading-snug ${message.ok ? "text-success" : "text-danger"}`}>
                {message.text}
              </p>
            )}
            {changed.length > 0 && (
              <div className={`flex flex-wrap items-center gap-2 ${message ? "mt-2" : ""}`}>
                <p className="mr-auto w-full text-small text-muted sm:w-auto">Not saved: {changed.map((w) => WEEKDAYS[w].slice(0, 3)).join(", ")}</p>
                <button
                  type="button"
                  className="btn-ghost min-h-11"
                  disabled={pending}
                  onClick={() => {
                    setDrafts({});
                    setMessage(null);
                  }}
                >
                  Discard
                </button>
                <button type="button" className="btn-primary" disabled={pending} onClick={save}>
                  {pending ? "Saving…" : "Save changes"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <Picker picking={picking} choices={choices} used={new Set(plan.items.map((x) => x.slug))} level={level} onPick={pick} onClose={() => setPicking(null)} />
      <ExerciseSheet slug={tutorial} onClose={() => setTutorial(null)} />
    </CharacterProvider>
  );
}

const ICON_BTN = "flex h-11 w-11 items-center justify-center rounded-full text-accent-deep transition hover:bg-accent-soft disabled:opacity-30";

function ItemRow({ x, suitable, harder, maxSets, first, last, onOpen, onPatch, onMove, onSwap, onRemove }: { x: CustomItem; suitable: boolean; harder: boolean; maxSets: number; first: boolean; last: boolean; onOpen: () => void; onPatch: (p: Partial<CustomItem>) => void; onMove: (by: -1 | 1) => void; onSwap: () => void; onRemove: () => void }) {
  const ex = getExercise(x.slug);
  if (!ex) return null;
  const side = ex.perSide ? " each side" : "";
  return (
    <li className="card p-3">
      <div className="flex items-center gap-3">
        <button type="button" onClick={onOpen} aria-label={`${ex.name}: open tutorial`} className="w-20 shrink-0 rounded-xl">
          <Thumb slug={x.slug} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-body font-semibold leading-snug text-ink">{ex.name}</p>
          <p className="text-caption leading-snug text-muted">{ex.muscles.slice(0, 3).join(", ")}</p>
          {!suitable ? <p className="mt-0.5 text-caption font-semibold text-danger">Doesn&apos;t suit your limitations or equipment. Swap or remove it.</p> : harder && <p className="mt-0.5 text-caption font-semibold text-warn">Harder than your level</p>}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Choice label="Sets" name={ex.name} value={x.sets} options={steps(1, maxSets, 1, x.sets)} onChange={(sets) => onPatch({ sets })} />
        {x.reps !== null ? (
          <Choice label={`Reps${side}`} name={ex.name} value={x.reps} options={steps(1, LIMITS.reps, 1, x.reps)} onChange={(reps) => onPatch({ reps })} />
        ) : (
          <Choice label={`Time${side}`} name={ex.name} unit=" s" value={x.durationSec ?? 30} options={steps(LIMITS.minSec, LIMITS.maxSec, 5, x.durationSec ?? 30)} onChange={(durationSec) => onPatch({ durationSec })} />
        )}
        <Choice label="Rest" name={ex.name} unit=" s" value={x.restSec} options={steps(0, LIMITS.rest, 15, x.restSec)} onChange={(restSec) => onPatch({ restSec })} />
      </div>
      <div className="mt-1.5 flex items-center justify-between">
        <div className="flex">
          <button type="button" className={ICON_BTN} disabled={first} aria-label={`Move ${ex.name} up`} onClick={() => onMove(-1)}>
            <ArrowUp size={19} strokeWidth={2.3} aria-hidden />
          </button>
          <button type="button" className={ICON_BTN} disabled={last} aria-label={`Move ${ex.name} down`} onClick={() => onMove(1)}>
            <ArrowDown size={19} strokeWidth={2.3} aria-hidden />
          </button>
        </div>
        <div className="flex">
          <button type="button" className="btn-ghost min-h-11" aria-label={`Swap ${ex.name}`} onClick={onSwap}>
            <Repeat2 size={17} strokeWidth={2.3} aria-hidden /> Swap
          </button>
          <button type="button" className="btn-ghost min-h-11 text-danger" aria-label={`Remove ${ex.name}`} onClick={onRemove}>
            Remove
          </button>
        </div>
      </div>
    </li>
  );
}

function Choice({ label, name, value, options, unit = "", onChange }: { label: string; name: string; value: number; options: number[]; unit?: string; onChange: (v: number) => void }) {
  return (
    <label className="flex min-w-0 flex-col justify-end text-caption font-medium leading-tight text-muted">
      {label}
      <select className="input mt-1 px-2.5 tabular-nums" aria-label={`${label}, ${name}`} value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
            {unit}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Choose an exercise to add or swap in: only those that suit the person's limitations and equipment. */
function Picker({ picking, choices, used, level, onPick, onClose }: { picking: { phase: Phase; swap?: string } | null; choices: EditorChoice[]; used: Set<string>; level: number; onPick: (slug: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState("");
  const [pattern, setPattern] = useState<Pattern | "">("");
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (picking && !d.open) {
      setQ("");
      setPattern("");
      d.showModal();
    }
    if (!picking && d.open) d.close();
  }, [picking]);

  const old = picking?.swap ? getExercise(picking.swap) : undefined;
  const alike = (e: ExerciseDef) => (old ? old.patterns.filter((p) => e.patterns.includes(p)).length : 0);
  const pool = picking ? choices.flatMap((c) => getExercise(c.slug) ?? []).filter((e) => !used.has(e.slug) && (picking.phase === "main" || e.phases.includes(picking.phase))) : [];
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = pool.filter((e) => (!pattern || e.patterns.includes(pattern)) && words.every((w) => searchText(e).includes(w))).sort((a, b) => alike(b) - alike(a));
  const patterns = (Object.keys(PATTERN_LABEL) as Pattern[]).filter((p) => pool.some((e) => e.patterns.includes(p)));

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby="picker-h"
      className="m-0 mt-auto h-[88dvh] w-full max-w-none overflow-y-auto rounded-t-[28px] bg-bg p-0 text-ink shadow-2xl backdrop:bg-[#121214]/55 sm:m-auto sm:max-w-2xl sm:rounded-[28px] lg:max-w-4xl"
    >
      {picking && (
        <>
          <div className="sticky top-0 z-10 space-y-3 bg-bg px-4 pb-3 pt-4 sm:px-5">
            <div className="flex items-center justify-between gap-3">
              <h2 id="picker-h" className="text-title font-bold leading-tight">
                {old ? `Swap ${old.name}` : `Add to ${PHASE_LABEL[picking.phase]}`}
              </h2>
              <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink shadow-card hover:bg-accent-soft">
                <X size={20} strokeWidth={2.3} />
              </button>
            </div>
            <div className="grid grid-cols-[1fr_8.5rem] gap-2">
              <div className="relative">
                <Search size={18} strokeWidth={2.2} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
                <input type="search" aria-label="Search exercises" placeholder="Search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} className="input pl-10" />
              </div>
              <select aria-label="Type" value={pattern} onChange={(e) => setPattern(e.target.value as Pattern | "")} className="input px-2.5">
                <option value="">All types</option>
                {patterns.map((p) => (
                  <option key={p} value={p}>
                    {PATTERN_LABEL[p]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:px-5">
            <p role="status" className="mb-3 text-small text-muted">
              {shown.length ? `${shown.length} that suit your limitations and equipment` : pool.length ? "Nothing matches. Try another word or type." : "Every suitable exercise is already in this day."}
            </p>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {shown.map((e) => (
                <li key={e.slug}>
                  <button type="button" onClick={() => onPick(e.slug)} aria-label={`${old ? "Swap in" : "Add"} ${e.name}`} className="card flex h-full w-full flex-col p-2.5 text-left">
                    <Thumb slug={e.slug} />
                    <span className="mt-2 block px-1 text-ui font-semibold leading-snug">{e.name}</span>
                    <span className="mt-0.5 block px-1 pb-1 text-caption leading-snug text-muted">
                      {DIFFICULTY_LABEL[e.difficulty]}, {e.muscles.slice(0, 2).join(", ")}
                    </span>
                    {e.difficulty > level && <span className="block px-1 pb-1 text-caption font-semibold text-warn">Harder than your level</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </dialog>
  );
}
