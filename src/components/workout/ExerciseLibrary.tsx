"use client";

import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { EXERCISES, type ExerciseDef, type Pattern } from "@/lib/workout/exercises";
import { DIFFICULTY_LABEL } from "@/lib/workout/format";
import type { Character } from "@/lib/workout/render";
import { EQUIPMENT_LABEL } from "@/lib/workout/types";
import { CharacterProvider, useCharacter } from "./CharacterContext";
import { CharacterSwitch } from "./CharacterSwitch";
import { ExerciseSheet } from "./ExerciseSheet";
import { FigureStill } from "./Figure3D";

const PATTERN_LABEL: Record<Pattern, string> = {
  cardio: "Cardio",
  squat: "Squat",
  lunge: "Lunge",
  hinge: "Hip hinge",
  calf: "Calves",
  push: "Push",
  pull: "Pull",
  shoulders: "Shoulders",
  arms: "Arms",
  core: "Core",
  mobility: "Mobility",
  stretch: "Stretch",
};
const PATTERNS = (Object.keys(PATTERN_LABEL) as Pattern[]).filter((p) => EXERCISES.some((e) => e.patterns.includes(p)));
const LEVELS = [1, 2, 3] as const;

const searchText = (e: ExerciseDef) => [e.name, ...e.muscles, ...e.patterns.map((p) => PATTERN_LABEL[p]), ...e.equipment.map((q) => EQUIPMENT_LABEL[q])].join(" ").toLowerCase();

/** Searchable grid of every exercise; each card opens the same animated tutorial people see in their workout. */
export function ExerciseLibrary({ character }: { character: Character }) {
  const [q, setQ] = useState("");
  const [pattern, setPattern] = useState<Pattern | "">("");
  const [level, setLevel] = useState<0 | 1 | 2 | 3>(0);
  const [open, setOpen] = useState<string | null>(null);

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = EXERCISES.filter((e) => (!pattern || e.patterns.includes(pattern)) && (!level || e.difficulty === level) && words.every((w) => searchText(e).includes(w)));
  const filtered = !!(q || pattern || level);

  return (
    <CharacterProvider value={character}>
      <div className="space-y-4">
        <div className="card space-y-3 p-4 lg:flex lg:items-end lg:gap-3 lg:space-y-0">
          <div className="relative lg:flex-1">
            <label htmlFor="exq" className="sr-only">
              Search exercises
            </label>
            <Search size={18} strokeWidth={2.2} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
            <input id="exq" type="search" value={q} onChange={(e) => setQ(e.target.value)} className="input pl-10" placeholder="Search by name, muscle or equipment" autoComplete="off" />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:max-w-md lg:w-[26rem]">
            <label className="text-caption font-medium text-muted">
              Type
              <select value={pattern} onChange={(e) => setPattern(e.target.value as Pattern | "")} className="input mt-1">
                <option value="">All types</option>
                {PATTERNS.map((p) => (
                  <option key={p} value={p}>
                    {PATTERN_LABEL[p]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-caption font-medium text-muted">
              Difficulty
              <select value={level} onChange={(e) => setLevel(Number(e.target.value) as 0 | 1 | 2 | 3)} className="input mt-1">
                <option value={0}>All levels</option>
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {DIFFICULTY_LABEL[l]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-ui text-muted" role="status">
            {filtered ? `${shown.length} of ${EXERCISES.length} exercises` : `${EXERCISES.length} exercises`}
          </p>
          <CharacterSwitch value={character} />
        </div>

        {shown.length === 0 ? (
          <div className="card p-6 text-center text-ui text-muted">
            <p>No exercise matches these filters.</p>
            <button
              type="button"
              className="btn-secondary mt-3"
              onClick={() => {
                setQ("");
                setPattern("");
                setLevel(0);
              }}
            >
              Clear filters
            </button>
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
            {shown.map((e) => (
              <li key={e.slug}>
                <button type="button" onClick={() => setOpen(e.slug)} aria-label={`${e.name}: open tutorial`} className="card flex h-full w-full flex-col p-2.5 text-left">
                  <Thumb slug={e.slug} />
                  <span className="mt-2 block px-1 text-ui font-semibold leading-snug">{e.name}</span>
                  <span className="mt-0.5 block px-1 pb-1 text-caption leading-snug text-muted">
                    {DIFFICULTY_LABEL[e.difficulty]} · {e.muscles.join(", ")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <ExerciseSheet slug={open} onClose={() => setOpen(null)} />
    </CharacterProvider>
  );
}

/** A still of the exercise, drawn only once its card comes near the screen (there are dozens of them). */
function Thumb({ slug }: { slug: string }) {
  const character = useCharacter();
  const box = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el || near) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "300px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  return (
    <span ref={box} className="block aspect-[160/138] w-full overflow-hidden rounded-xl bg-bg">
      {near && <FigureStill slug={slug} character={character} className="hover-zoom h-full w-full" />}
    </span>
  );
}
