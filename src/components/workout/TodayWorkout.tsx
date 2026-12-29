"use client";

import { Check, ChevronRight, Clock, Dumbbell, Flame, ListChecks, Play, RotateCcw, Timer } from "lucide-react";
import { useEffect, useState } from "react";
import { completeExercise, undoExercise } from "@/app/actions/workout";
import { ProgressRing } from "@/components/ui";
import type { ExerciseItemDTO, SessionDTO } from "@/lib/workout/data";
import { getExercise } from "@/lib/workout/exercises";
import { clock, prescriptionText } from "@/lib/workout/format";
import { PHASE_LABEL, type Phase } from "@/lib/workout/types";
import { ExerciseSheet } from "./ExerciseSheet";
import { CharacterProvider, useCharacter } from "./CharacterContext";
import { FigureStill } from "./Figure3D";
import type { Character } from "@/lib/workout/render";
import { WorkoutPlayer } from "./WorkoutPlayer";
import { useSaving } from "@/components/saving";

const INTENSITY: Record<string, string> = { low: "Gentle", moderate: "Moderate", high: "Challenging" };

export function TodayWorkout({ session, dateLabel, character }: { session: SessionDTO; dateLabel: string; character: Character }) {
  const [sheet, setSheet] = useState<ExerciseItemDTO | null>(null);
  const [player, setPlayer] = useState<{ at?: number } | null>(null);
  const [, setTick] = useState(0);

  const total = session.exercises.length;
  const done = session.exercises.filter((x) => x.status === "done").length;
  const skipped = session.exercises.filter((x) => x.status === "skipped").length;
  const remaining = total - done - skipped;
  const share = total ? done / total : 0;
  const kcalDone = session.exercises.filter((x) => x.status === "done").reduce((t, x) => t + x.estKcal, 0);
  const rest = session.kind === "rest";
  const live = session.running ? session.activeSeconds + (Date.now() - session.snapshotAt) / 1000 : session.activeSeconds;

  // Keep a running session's clock moving on the card.
  useEffect(() => {
    if (!session.running) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [session.running]);

  const cta =
    session.status === "completed"
      ? remaining > 0
        ? "Continue workout"
        : "Review workout"
      : session.status === "planned"
        ? rest
          ? "Start recovery"
          : "Start workout"
        : session.running
          ? "Back to workout"
          : "Resume workout";

  const phases = (["warmup", "main", "cooldown"] as Phase[]).map((p) => ({ phase: p, items: session.exercises.filter((x) => x.phase === p) })).filter((g) => g.items.length);

  return (
    <CharacterProvider value={character}>
      {/* ---------- Today's workout hero ---------- */}
      <section aria-labelledby="today-h" className="board relative overflow-hidden rounded-[26px] p-5 sm:p-6">
        <span className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-white/[0.06]" aria-hidden />
        <span className="pointer-events-none absolute -bottom-28 right-10 h-48 w-48 rounded-full border-[18px] border-white/[0.05]" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-spice px-3 py-1 text-caption font-bold text-spice-ink">Today · {dateLabel}</span>
          <span className="rounded-full bg-white/12 px-3 py-1 text-caption font-semibold text-white ring-1 ring-white/15">{rest ? "Rest day" : INTENSITY[session.intensity] ?? "Moderate"}</span>
          {session.status === "completed" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-3 py-1 text-caption font-bold text-success">
              <Check size={14} strokeWidth={2.8} aria-hidden /> {remaining === 0 ? "Complete" : "Finished"}
            </span>
          )}
        </div>

        <div className="relative mt-4 flex items-center gap-5">
          <ProgressRing value={share} size={128} stroke={12} color="var(--spice)" track="rgb(255 255 255 / 0.14)" label={`${done} of ${total} exercises completed, ${Math.round(share * 100)}%`}>
            <span className="text-[1.9rem] font-extrabold leading-none tracking-[-0.03em] text-white tabular-nums">{Math.round(share * 100)}%</span>
            <span className="mt-1 text-micro font-medium text-on-accent-muted">
              {done}/{total} done
            </span>
          </ProgressRing>
          <div className="min-w-0">
            <h2 id="today-h" className="text-[1.45rem] font-extrabold leading-tight tracking-[-0.02em] text-white sm:text-[1.6rem]">
              {rest ? "Rest & recover" : session.title}
            </h2>
            {/* The running clock moves on between the server render and the browser, so its text may differ by a second. */}
            <p className="mt-1 text-ui leading-snug text-on-accent-muted" suppressHydrationWarning>
              {rest
                ? "Recovery is when you get stronger. An optional few minutes of gentle mobility if you feel like it."
                : remaining === 0
                  ? "Everything done. Nice work."
                  : session.status === "completed"
                    ? `Finished for today with ${done} of ${total} done. You can still continue.`
                    : `${remaining} exercise${remaining === 1 ? "" : "s"} to go${session.status === "planned" ? "" : `, ${clock(live)} so far`}.`}
            </p>
          </div>
        </div>

        <dl className="relative mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Tile icon={ListChecks} label="Exercises" value={`${total}`} />
          <Tile icon={Clock} label="Est. duration" value={`${session.estMinutes} min`} />
          <Tile icon={Flame} label="Est. calories" value={`≈${session.estKcal}`} hint={kcalDone ? `≈${Math.round(kcalDone)} burned so far` : "estimate"} />
          <Tile icon={Timer} label="Remaining" value={`${remaining}`} />
        </dl>

        <button type="button" onClick={() => setPlayer({})} className="btn-primary relative mt-5 min-h-12 w-full text-lead">
          <Play size={19} strokeWidth={2.6} aria-hidden /> {cta}
        </button>
      </section>

      {/* ---------- Exercise list ---------- */}
      <section aria-labelledby="list-h" className="space-y-5">
        <h2 id="list-h" className="sr-only">
          Today&apos;s exercises
        </h2>
        {phases.map((g) => (
          <div key={g.phase}>
            <div className="mb-2 flex items-baseline justify-between gap-2 px-1">
              <h3 className="text-title font-semibold text-ink">{rest ? "Optional recovery" : PHASE_LABEL[g.phase]}</h3>
              <span className="text-small text-muted">
                {g.items.filter((x) => x.status === "done").length}/{g.items.length} done
              </span>
            </div>
            <ul className="grid gap-2.5 min-[1700px]:grid-cols-2">
              {g.items.map((it) => (
                <ExerciseRow key={it.id} it={it} onOpen={() => setSheet(it)} onStartHere={() => setPlayer({ at: session.exercises.indexOf(it) })} />
              ))}
            </ul>
          </div>
        ))}
      </section>

      <ExerciseSheet slug={sheet?.slug ?? null} rx={sheet} onClose={() => setSheet(null)} />
      {player && <WorkoutPlayer key={session.id} session={session} startAt={player.at} onClose={() => setPlayer(null)} />}
    </CharacterProvider>
  );
}

function Tile({ icon: I, label, value, hint }: { icon: typeof Clock; label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl bg-white/[0.08] px-3 py-2.5 ring-1 ring-white/10">
      <dt className="flex items-center gap-1 text-micro font-medium text-on-accent-muted">
        <I size={13} strokeWidth={2.4} aria-hidden /> {label}
      </dt>
      <dd className="mt-0.5 text-title font-bold leading-tight text-white tabular-nums">{value}</dd>
      {hint && <dd className="text-micro text-on-accent-muted">{hint}</dd>}
    </div>
  );
}

function ExerciseRow({ it, onOpen, onStartHere }: { it: ExerciseItemDTO; onOpen: () => void; onStartHere: () => void }) {
  const character = useCharacter();
  const ex = getExercise(it.slug);
  const [pending, start] = useSaving();
  const [err, setErr] = useState<string | null>(null);
  const isDone = it.status === "done";
  const skipped = it.status === "skipped";
  const toggle = () =>
    start(async () => {
      setErr(null);
      try {
        const r = isDone || skipped ? await undoExercise(it.id) : await completeExercise({ itemId: it.id });
        if (!r.ok) setErr(r.error);
      } catch {
        setErr("Couldn't save. Check your connection.");
      }
    });

  return (
    <li className={`card flex items-center gap-3 p-2.5 pr-3 transition ${isDone ? "bg-[#f6fbf7]" : ""}`}>
      <button type="button" onClick={onOpen} className="hover-lift flex min-w-0 flex-1 items-center gap-3 rounded-2xl text-left" aria-label={`${it.name}: open tutorial`}>
        <span className={`relative flex h-[4.5rem] w-[5.5rem] shrink-0 items-center justify-center overflow-hidden rounded-2xl ${isDone ? "bg-success-soft" : "bg-[#fbf3ee]"}`}>
          {ex ? <FigureStill slug={ex.slug} character={character} className="hover-zoom h-full w-full" /> : <Dumbbell size={26} aria-hidden />}
        </span>
        <span className="min-w-0">
          <span className={`block truncate text-body font-semibold ${skipped ? "text-muted line-through" : "text-ink"}`}>{it.name}</span>
          <span className="block text-small text-muted">
            {prescriptionText(it)}
            {it.restSec > 0 && ` · rest ${it.restSec}s`}
          </span>
          {ex && <span className="block truncate text-caption text-muted">{ex.muscles.slice(0, 3).join(" · ")}</span>}
          {err && (
            <span role="alert" className="block text-caption text-danger">
              {err}
            </span>
          )}
        </span>
      </button>
      <div className="flex shrink-0 items-center gap-1">
        {!isDone && !skipped && (
          <button type="button" onClick={onStartHere} aria-label={`Start from ${it.name}`} className="hidden h-10 w-10 items-center justify-center rounded-full text-accent hover:bg-accent-soft sm:flex">
            <ChevronRight size={20} strokeWidth={2.4} />
          </button>
        )}
        <button
          type="button"
          onClick={toggle}
          disabled={pending}
          aria-pressed={isDone}
          aria-label={isDone ? `Mark ${it.name} as not done` : skipped ? `Undo skip for ${it.name}` : `Mark ${it.name} as done`}
          className={`flex h-11 w-11 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-50 ${
            isDone ? "bg-success text-white" : skipped ? "bg-line text-muted" : "bg-surface text-muted ring-2 ring-line-strong hover:text-success hover:ring-success"
          }`}
        >
          {skipped ? <RotateCcw size={18} strokeWidth={2.4} /> : <Check size={20} strokeWidth={2.8} />}
        </button>
      </div>
    </li>
  );
}

