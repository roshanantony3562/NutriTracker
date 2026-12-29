"use client";

import { BookOpen, Check, ChevronLeft, ChevronRight, Minus, Pause, Play, Plus, SkipForward, Trophy, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { completeExercise, finishWorkout, logSet, pauseWorkout, skipExercise, startWorkout } from "@/app/actions/workout";
import type { ExerciseItemDTO, SessionDTO } from "@/lib/workout/data";
import { clock, prescriptionText } from "@/lib/workout/format";
import { PHASE_LABEL, type Phase } from "@/lib/workout/types";
import { ExerciseAnimation } from "./ExerciseAnimation";
import { ExerciseSheet } from "./ExerciseSheet";
import { useSaving } from "@/components/saving";

function buzz() {
  try {
    navigator.vibrate?.(180);
  } catch {
    /* not supported */
  }
}

type Mode = "work" | "rest";

/**
 * Follow-along player. The server is the source of truth: every finished set and exercise is
 * saved straight away, so closing the app or refreshing resumes at the same place.
 */
export function WorkoutPlayer({ session, startAt, onClose }: { session: SessionDTO; startAt?: number; onClose: () => void }) {
  const items = session.exercises;
  const firstPending = Math.max(0, items.findIndex((x) => x.status === "pending"));
  const [idx, setIdx] = useState(() => (startAt !== undefined ? startAt : firstPending));
  const item: ExerciseItemDTO | undefined = items[idx];
  const [mode, setMode] = useState<Mode>("work");
  const [setNo, setSetNo] = useState(() => Math.min((item?.setsDone ?? 0) + 1, item?.sets ?? 1));
  const [reps, setReps] = useState(item?.reps ?? 10);
  const [left, setLeft] = useState<number | null>(null); // countdown seconds (timed work or rest)
  const [ticking, setTicking] = useState(false);
  const [side, setSide] = useState<1 | 2>(1);
  const [paused, setPaused] = useState(!session.running && session.status !== "planned");
  const [error, setError] = useState<string | null>(null);
  const [tutorial, setTutorial] = useState(false);
  const [pending, start] = useSaving();
  const [, setNow] = useState(0);
  const workSec = useRef(0); // seconds spent on the current exercise (for "duration" tracking)
  /** "Finish" was pressed, perhaps with exercises left. Opening the player again continues the workout. */
  const [ended, setEnded] = useState(false);
  const allHandled = items.every((x) => x.status !== "pending");
  const finished = ended || (session.status === "completed" && allHandled);

  const run = useCallback(
    (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) => {
      setError(null);
      start(async () => {
        try {
          const r = await fn();
          if (!r.ok) setError(r.error ?? "Couldn't save. Try again.");
          else after?.();
        } catch {
          setError("Couldn't reach the server. Your last saved step is kept; try again.");
        }
      });
    },
    [start],
  );

  // Opening the player starts (or resumes) the session timer.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || finished) return;
    started.current = true;
    if (!session.running) run(() => startWorkout(session.id), () => setPaused(false));
  }, [finished, run, session.id, session.running]);

  // Keep the screen awake while the player is open, where the browser allows it.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => undefined);
    return () => {
      lock?.release().catch(() => undefined);
    };
  }, []);

  // Reset per-exercise state when moving to another exercise.
  useEffect(() => {
    const it = items[idx];
    if (!it) return;
    setMode("work");
    setSetNo(Math.min(it.setsDone + 1, it.sets));
    setReps(it.reps ?? 10);
    setLeft(it.durationSec);
    setTicking(false);
    setSide(1);
    workSec.current = 0;
    // Only when the exercise changes, not when its saved progress refreshes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx]);

  // One-second clock: session timer, countdowns and time-on-exercise.
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(Date.now());
      if (paused) return;
      workSec.current += mode === "work" ? 1 : 0;
      if (ticking) setLeft((v) => (v === null ? v : v - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [paused, ticking, mode]);

  const nextPendingAfter = useCallback(
    (from: number) => {
      for (let i = from + 1; i < items.length; i++) if (items[i].status === "pending") return i;
      for (let i = 0; i < from; i++) if (items[i].status === "pending") return i;
      return -1;
    },
    [items],
  );

  const completeCurrent = useCallback(() => {
    if (!item) return;
    const id = item.id;
    const goTo = nextPendingAfter(idx);
    run(
      () => completeExercise({ itemId: id, repsDone: item.reps !== null ? reps : null, secondsDone: Math.max(1, workSec.current) }),
      () => {
        if (goTo >= 0) setIdx(goTo);
      },
    );
  }, [idx, item, nextPendingAfter, reps, run]);

  const finishSet = useCallback(() => {
    if (!item) return;
    buzz();
    if (setNo < item.sets) {
      const n = setNo;
      run(() => logSet({ itemId: item.id, setsDone: n }));
      setMode("rest");
      setLeft(item.restSec || 15);
      setTicking(true);
    } else {
      completeCurrent();
    }
  }, [completeCurrent, item, run, setNo]);

  // Countdown reached zero.
  useEffect(() => {
    if (left === null || left > 0 || !ticking || !item) return;
    setTicking(false);
    if (mode === "rest") {
      buzz();
      setMode("work");
      setSetNo((n) => Math.min(n + 1, item.sets));
      setLeft(item.durationSec);
      setSide(1);
    } else if (item.perSide && side === 1) {
      buzz();
      setSide(2);
      setLeft(item.durationSec);
      setTicking(true);
    } else {
      finishSet();
    }
  }, [left, ticking, mode, item, side, finishSet]);

  const elapsed = session.activeSeconds + (session.running && !paused ? (Date.now() - session.snapshotAt) / 1000 : 0);
  const doneCount = items.filter((x) => x.status === "done").length;

  const togglePause = () => {
    if (paused) run(() => startWorkout(session.id), () => setPaused(false));
    else {
      setPaused(true);
      run(() => pauseWorkout(session.id));
    }
  };
  const close = () => {
    if (!paused && !finished) run(() => pauseWorkout(session.id));
    onClose();
  };

  const segments = useMemo(() => items.map((x, i) => ({ id: x.id, status: x.status, current: i === idx })), [items, idx]);

  if (finished || !item) {
    const kcal = items.filter((x) => x.status === "done").reduce((t, x) => t + x.estKcal, 0);
    return (
      <Shell>
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <span className="flex h-24 w-24 items-center justify-center rounded-full bg-spice text-spice-ink shadow-[0_18px_40px_-18px_rgb(244_180_26/0.9)]">
            <Trophy size={44} strokeWidth={2} aria-hidden />
          </span>
          <h2 className="mt-6 text-[1.75rem] font-extrabold tracking-[-0.02em] text-white">{allHandled ? "Workout complete" : "Workout finished"}</h2>
          <p className="mt-1 text-ui text-on-accent-muted">
            {allHandled ? "Saved to your history. Great work showing up today." : `Saved to your history with ${doneCount} of ${items.length} exercises done. You can continue it later today.`}
          </p>
          <dl className="mt-6 grid w-full max-w-sm grid-cols-3 gap-2">
            <Stat label="Exercises" value={`${doneCount}/${items.length}`} />
            <Stat label="Active time" value={clock(elapsed)} />
            <Stat label="Est. kcal" value={`≈${Math.round(kcal)}`} />
          </dl>
          <p className="mt-2 text-micro text-on-accent-muted">Calories are an estimate from exercise type, time and your weight.</p>
          <button type="button" onClick={onClose} className="btn-primary mt-8 w-full max-w-sm">
            Done
          </button>
        </div>
      </Shell>
    );
  }

  const phase = item.phase as Phase;
  const phaseItems = items.filter((x) => x.phase === phase);
  const timed = item.durationSec !== null;
  const isDone = item.status !== "pending";

  return (
    <Shell>
      {/* Header: close, session clock, pause */}
      <div className="flex items-center justify-between gap-2 px-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <button type="button" onClick={close} aria-label="Close player (progress is saved)" className="flex h-11 w-11 items-center justify-center rounded-full text-white hover:bg-white/10">
          <X size={22} strokeWidth={2.3} />
        </button>
        <div className="text-center" aria-live="off">
          <p className="text-micro font-medium uppercase tracking-[0.08em] text-on-accent-muted">{paused ? "Paused" : "Workout time"}</p>
          <p className="text-lead font-bold tabular-nums text-white">{clock(elapsed)}</p>
        </div>
        <button
          type="button"
          onClick={togglePause}
          disabled={pending}
          aria-label={paused ? "Resume workout" : "Pause workout"}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/12 text-white ring-1 ring-white/20 hover:bg-white/20"
        >
          {paused ? <Play size={20} strokeWidth={2.4} /> : <Pause size={20} strokeWidth={2.4} />}
        </button>
      </div>

      {/* Progress: one segment per exercise */}
      <ol className="mt-3 flex gap-1 px-4" aria-label={`${doneCount} of ${items.length} exercises done`}>
        {segments.map((s) => (
          <li
            key={s.id}
            className={`h-1.5 flex-1 rounded-full ${s.status === "done" ? "bg-spice" : s.status === "skipped" ? "bg-white/35" : s.current ? "bg-white" : "bg-white/15"}`}
          />
        ))}
      </ol>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col overflow-y-auto px-4 pb-4 pt-4 lg:grid lg:max-w-5xl lg:grid-cols-[1.15fr_1fr] lg:grid-rows-[1fr_auto_auto_auto_1fr] lg:gap-x-12">
        <p className="text-center text-caption font-semibold uppercase tracking-[0.08em] text-spice lg:col-start-2 lg:row-start-1 lg:self-end">
          {PHASE_LABEL[phase]} · {phaseItems.indexOf(item) + 1} of {phaseItems.length}
        </p>
        <h2 className="mt-1 text-center text-[1.5rem] font-extrabold leading-tight tracking-[-0.02em] text-white lg:col-start-2 lg:row-start-2 lg:text-[2rem]">{item.name}</h2>
        <p className="mt-0.5 text-center text-ui text-on-accent-muted lg:col-start-2 lg:row-start-3">
          {prescriptionText(item)}
          {item.restSec > 0 && ` · rest ${item.restSec} s`}
        </p>

        <div className="relative mt-3 lg:col-start-1 lg:row-span-5 lg:row-start-1 lg:mt-0 lg:self-center">
          <ExerciseAnimation slug={item.slug} tone="dark" paused={paused} className="mx-auto w-full max-w-[22rem] lg:max-w-[min(34rem,68dvh)]" />
          {paused && (
            <button type="button" onClick={togglePause} className="absolute inset-0 flex items-center justify-center rounded-[20px] bg-[#121214]/55 backdrop-blur-[1px]">
              <span className="inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-5 text-body font-bold text-accent-night shadow-lg">
                <Play size={18} strokeWidth={2.6} /> Resume
              </span>
            </button>
          )}
        </div>

        {/* Work / rest panel */}
        <div className="mt-4 rounded-[22px] bg-white/8 p-4 ring-1 ring-white/12 lg:col-start-2 lg:row-start-4 lg:p-6">
          {isDone ? (
            <p className="flex items-center justify-center gap-2 py-3 text-body font-semibold text-white">
              <Check size={20} strokeWidth={2.6} className="text-spice" aria-hidden /> {item.status === "done" ? "Done" : "Skipped"}. Move on when you&apos;re ready.
            </p>
          ) : mode === "rest" ? (
            <div className="text-center">
              <p className="text-caption font-semibold uppercase tracking-[0.08em] text-on-accent-muted">Rest</p>
              <p className="text-[3rem] font-extrabold leading-none tabular-nums text-white" aria-live="polite" aria-atomic>
                {clock(left ?? 0)}
              </p>
              <p className="mt-1 text-small text-on-accent-muted">
                Next: set {Math.min(setNo + 1, item.sets)} of {item.sets}
              </p>
              <div className="mt-3 flex justify-center gap-2">
                <button type="button" onClick={() => setLeft((v) => (v ?? 0) + 15)} className="inline-flex min-h-11 items-center rounded-xl px-4 text-ui font-semibold text-white ring-1 ring-white/25 hover:bg-white/10">
                  +15 s
                </button>
                <button type="button" onClick={() => setLeft(0)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white px-4 text-ui font-bold text-accent-night hover:bg-spice-soft">
                  Skip rest <SkipForward size={16} strokeWidth={2.4} />
                </button>
              </div>
            </div>
          ) : (
            <div>
              <p className="text-center text-caption font-semibold uppercase tracking-[0.08em] text-on-accent-muted">
                Set {setNo} of {item.sets}
                {timed && item.perSide && ` · ${side === 1 ? "first side" : "second side"}`}
              </p>
              {timed ? (
                <div className="mt-1 text-center">
                  <p className="text-[3rem] font-extrabold leading-none tabular-nums text-white" aria-live="polite" aria-atomic>
                    {clock(left ?? item.durationSec ?? 0)}
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setTicking((t) => !t)}
                      disabled={paused}
                      className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-white text-body font-bold text-accent-night hover:bg-spice-soft disabled:opacity-50"
                    >
                      {ticking ? <Pause size={18} strokeWidth={2.6} /> : <Play size={18} strokeWidth={2.6} />}
                      {ticking ? "Pause timer" : left !== null && left < (item.durationSec ?? 0) ? "Continue" : "Start timer"}
                    </button>
                    <button type="button" onClick={finishSet} disabled={pending || paused} className="btn-primary min-h-12 px-4">
                      <Check size={18} strokeWidth={2.6} /> Done
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-2">
                  <div className="flex items-center justify-center gap-4">
                    <button type="button" onClick={() => setReps((r) => Math.max(0, r - 1))} aria-label="One rep fewer" className="flex h-12 w-12 items-center justify-center rounded-full text-white ring-1 ring-white/25 hover:bg-white/10">
                      <Minus size={20} strokeWidth={2.6} />
                    </button>
                    <p className="min-w-[5.5rem] text-center">
                      <span className="block text-[3rem] font-extrabold leading-none tabular-nums text-white">{reps}</span>
                      <span className="text-small text-on-accent-muted">reps done{item.perSide ? " each side" : ""}</span>
                    </p>
                    <button type="button" onClick={() => setReps((r) => Math.min(500, r + 1))} aria-label="One rep more" className="flex h-12 w-12 items-center justify-center rounded-full text-white ring-1 ring-white/25 hover:bg-white/10">
                      <Plus size={20} strokeWidth={2.6} />
                    </button>
                  </div>
                  <button type="button" onClick={finishSet} disabled={pending || paused} className="btn-primary mt-4 min-h-12 w-full">
                    <Check size={18} strokeWidth={2.6} /> {setNo < item.sets ? "Set done, rest" : "Exercise done"}
                  </button>
                </div>
              )}
            </div>
          )}
          {error && (
            <p role="alert" className="mt-3 rounded-xl bg-danger-soft px-3 py-2 text-small text-danger">
              {error}
            </p>
          )}
        </div>
      </div>

      {/* Footer navigation */}
      <div className="border-t border-white/10 bg-black/10 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2">
        <div className="mx-auto flex max-w-md items-center justify-between gap-1">
          <FootBtn onClick={() => setIdx((i) => Math.max(0, i - 1))} disabled={idx === 0} label="Previous">
            <ChevronLeft size={20} strokeWidth={2.4} />
          </FootBtn>
          <FootBtn onClick={() => setTutorial(true)} label="How to">
            <BookOpen size={19} strokeWidth={2.2} />
          </FootBtn>
          {!isDone && (
            <FootBtn
              onClick={() => {
                const goTo = nextPendingAfter(idx);
                run(() => skipExercise(item.id), () => goTo >= 0 && setIdx(goTo));
              }}
              disabled={pending}
              label="Skip"
            >
              <SkipForward size={19} strokeWidth={2.2} />
            </FootBtn>
          )}
          <FootBtn
            onClick={() => {
              if (window.confirm(doneCount < items.length ? `Finish now? ${items.length - doneCount} exercise(s) aren't done; your progress so far is saved.` : "Finish workout?")) run(() => finishWorkout(session.id), () => setEnded(true));
            }}
            disabled={pending}
            label="Finish"
          >
            <Trophy size={19} strokeWidth={2.2} />
          </FootBtn>
          <FootBtn onClick={() => setIdx((i) => Math.min(items.length - 1, i + 1))} disabled={idx >= items.length - 1} label="Next">
            <ChevronRight size={20} strokeWidth={2.4} />
          </FootBtn>
        </div>
      </div>

      <ExerciseSheet slug={tutorial ? item.slug : null} rx={item} onClose={() => setTutorial(false)} />
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div role="dialog" aria-modal="true" aria-label="Workout player" className="fixed inset-0 z-[60] flex flex-col bg-accent-night text-white">
      <span className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#14676a]" aria-hidden />
      <span className="pointer-events-none absolute -bottom-32 -left-20 h-72 w-72 rounded-full bg-[#115a6b]" aria-hidden />
      <div className="relative flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/10 px-2 py-3 ring-1 ring-white/15">
      <dt className="text-micro text-on-accent-muted">{label}</dt>
      <dd className="mt-0.5 text-lead font-bold tabular-nums text-white">{value}</dd>
    </div>
  );
}

function FootBtn({ onClick, disabled, label, children }: { onClick: () => void; disabled?: boolean; label: string; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="flex min-h-12 min-w-14 flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-micro font-medium text-on-accent-muted hover:bg-white/10 hover:text-white disabled:opacity-35">
      {children}
      {label}
    </button>
  );
}
