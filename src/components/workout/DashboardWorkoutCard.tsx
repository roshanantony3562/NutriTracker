import { ArrowRight, Check, Clock, Dumbbell, Flame, Moon } from "lucide-react";
import Link from "next/link";
import type { SessionDTO } from "@/lib/workout/data";
import { getExercise } from "@/lib/workout/exercises";
import { FigureStill } from "./Figure3D";
import type { Character } from "@/lib/workout/render";

/** Home-page card for today's workout (replaces the old next-meal suggestion card). */
export function DashboardWorkoutCard({ session, style, character = "female" }: { session: SessionDTO | null; style?: React.CSSProperties; character?: Character }) {
  if (!session) {
    const demo = getExercise("bodyweight-squat")!;
    return (
      <section aria-labelledby="wk-h" className="rise card overflow-hidden lg:flex lg:flex-1 lg:flex-col" style={style}>
        <div className="relative flex items-center gap-4 bg-board px-5 py-4 lg:flex-1">
          <span className="flex h-20 w-24 shrink-0 items-center justify-center rounded-2xl bg-white 2xl:h-32 2xl:w-32">
            <FigureStill slug={demo.slug} character={character} className="h-full w-full" />
          </span>
          <div className="min-w-0">
            <span className="inline-flex rounded-full bg-spice px-2.5 py-0.5 text-caption font-bold text-spice-ink">New</span>
            <h2 id="wk-h" className="mt-1 text-title font-bold text-white">
              Workouts made for you
            </h2>
          </div>
        </div>
        <div className="p-5">
          <p className="text-ui leading-snug text-muted">Answer a few questions and get a daily plan for your goal and your time, with an animated tutorial for every exercise.</p>
          <Link href="/workout/profile?setup=1" className="btn-primary mt-4 w-full">
            Set up my workouts <ArrowRight size={17} strokeWidth={2.4} aria-hidden />
          </Link>
        </div>
      </section>
    );
  }

  const total = session.exercises.length;
  const done = session.exercises.filter((x) => x.status === "done").length;
  const rest = session.kind === "rest";
  const complete = session.status === "completed" && session.exercises.every((x) => x.status !== "pending");
  const lead = getExercise(session.exercises.find((x) => x.phase === "main")?.slug ?? session.exercises[0]?.slug ?? "");
  const share = total ? done / total : 0;

  return (
    <section aria-labelledby="wk-h" className="rise card overflow-hidden lg:flex lg:flex-1 lg:flex-col" style={style}>
      <div className="relative flex items-center gap-4 bg-board px-5 py-4 lg:flex-1">
        <span className="flex h-20 w-24 shrink-0 items-center justify-center rounded-2xl bg-white 2xl:h-32 2xl:w-32">
          {rest ? <Moon size={34} strokeWidth={1.8} className="text-accent" aria-hidden /> : lead ? <FigureStill slug={lead.slug} character={character} className="h-full w-full" /> : <Dumbbell size={30} aria-hidden />}
        </span>
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1 rounded-full bg-spice px-2.5 py-0.5 text-caption font-bold text-spice-ink">
            {complete ? <Check size={13} strokeWidth={3} aria-hidden /> : null}
            {rest ? "Rest day" : complete ? "Done today" : "Today's workout"}
          </span>
          <h2 id="wk-h" className="mt-1 truncate text-title font-bold text-white">
            {rest ? "Rest & recover" : session.title}
          </h2>
          <p className="flex flex-wrap gap-x-3 text-small text-on-accent-muted">
            <span className="inline-flex items-center gap-1">
              <Clock size={13} strokeWidth={2.4} aria-hidden /> {session.estMinutes} min
            </span>
            <span className="inline-flex items-center gap-1">
              <Flame size={13} strokeWidth={2.4} aria-hidden /> ≈{session.estKcal} kcal (est.)
            </span>
          </p>
        </div>
      </div>
      <div className="p-5">
        {rest ? (
          <p className="text-ui leading-snug text-muted">No training today: rest helps your body adapt. A few minutes of gentle mobility is there if you want it.</p>
        ) : (
          <>
            <p className="flex items-baseline justify-between text-ui">
              <span className="font-semibold text-ink">
                {done}/{total} exercises
              </span>
              <span className="text-small text-muted">{Math.round(share * 100)}% complete</span>
            </p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" aria-hidden>
              <div className="bar-fill h-full rounded-full bg-cta" style={{ width: `${share * 100}%` }} />
            </div>
          </>
        )}
        <Link href="/workout" className={`${complete || rest ? "btn-secondary" : "btn-primary"} mt-4 w-full`}>
          {rest ? "See this week" : complete ? "View workout" : session.status === "planned" ? "Start workout" : "Continue workout"} <ArrowRight size={17} strokeWidth={2.4} aria-hidden />
        </Link>
      </div>
    </section>
  );
}
