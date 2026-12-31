import { describe, expect, it } from "vitest";
import { EXERCISES, getExercise } from "./exercises";
import { buildSkeleton, cycleLength, extentX, poseAt, solveIk } from "./figure";
import { CHARACTERS, drawFigure, LOOKS, isCharacter } from "./render";
import { customChangesSchema, type CustomDay, customDaySchema } from "./custom";
import { type WorkoutProfile, customChoices, customDefaults, deriveSettings, generateWeek, isAllowed, profileFingerprint, programSettings, weekStartOf } from "./engine";
import { addDays } from "@/lib/dates";
import { getProgram, PROGRAMS, programStart, programWeek } from "./programs";
import { type SessionLite, progressStepFrom, streaks, summarise } from "./stats";

const base: WorkoutProfile = {
  fitnessGoal: "general_fitness",
  experience: "intermediate",
  minutesPerSession: 30,
  daysPerWeek: 3,
  equipment: [],
  limitations: [],
  age: 30,
  sex: "female",
  weightKg: 65,
  heightCm: 165,
  goalWeightKg: 65,
  activityLevel: "moderate",
  specialNeeds: false,
};
const WEEK = "2026-12-21"; // a Monday
const p = (o: Partial<WorkoutProfile>): WorkoutProfile => ({ ...base, ...o });
const all = (w: ReturnType<typeof generateWeek>) => w.days.flatMap((d) => d.exercises);
const mains = (w: ReturnType<typeof generateWeek>) => w.days.filter((d) => d.kind === "workout").flatMap((d) => d.exercises.filter((e) => e.phase === "main"));

describe("exercise library", () => {
  it("has unique slugs and a distinct animation for every exercise", () => {
    const slugs = new Set(EXERCISES.map((e) => e.slug));
    expect(slugs.size).toBe(EXERCISES.length);
    const anims = new Set(EXERCISES.map((e) => JSON.stringify(e.anim)));
    expect(anims.size).toBe(EXERCISES.length);
  });
  it("gives every exercise instructions, mistakes, safety notes and at least two keyframes", () => {
    for (const e of EXERCISES) {
      expect(e.instructions.length, e.slug).toBeGreaterThanOrEqual(3);
      expect(e.mistakes.length, e.slug).toBeGreaterThanOrEqual(1);
      expect(e.safety.length, e.slug).toBeGreaterThanOrEqual(1);
      expect(e.anim.frames.length, e.slug).toBeGreaterThanOrEqual(2);
      expect(e.muscles.length, e.slug).toBeGreaterThan(0);
    }
  });
  it("keeps every keyframe's body above the floor and limbs at their real length", () => {
    for (const e of EXERCISES) {
      for (const f of e.anim.frames) {
        const s = buildSkeleton(f.pose, e.anim.view);
        for (const [k, v] of Object.entries(s)) if (Array.isArray(v)) expect(v[1], `${e.slug} ${k}`).toBeGreaterThan(-3);
        const len = Math.hypot(s.kneeN[0] - s.hipN[0], s.kneeN[1] - s.hipN[1]);
        expect(len).toBeCloseTo(23, 0);
      }
    }
  });
  it("interpolates poses over a loop", () => {
    const sq = getExercise("bodyweight-squat")!;
    // Frame 0: 750 ms move into standing + 300 ms hold; frame 1: 900 ms move down into the squat.
    expect(cycleLength(sq.anim)).toBe(750 + 300 + 900 + 350);
    const standing = poseAt(sq.anim, 900).pose.hip[1];
    const halfway = poseAt(sq.anim, 1050 + 450).pose.hip[1];
    const bottom = poseAt(sq.anim, 1050 + 900 + 100).pose.hip[1];
    expect(standing).toBe(48.6);
    expect(halfway).toBeLessThan(standing);
    expect(halfway).toBeGreaterThan(bottom);
    expect(bottom).toBe(27);
  });
  it("solves two-link IK within reach exactly", () => {
    const { mid, end } = solveIk([0, 0], [10, -30], 23, 23, "f");
    expect(end[0]).toBeCloseTo(10);
    expect(Math.hypot(mid[0], mid[1])).toBeCloseTo(23);
    expect(mid[0]).toBeGreaterThan(5); // bends forward
  });
});

describe("recommendation engine", () => {
  it("gives different plans to the two example users", () => {
    const a = generateWeek(p({ fitnessGoal: "weight_loss", experience: "beginner", activityLevel: "sedentary", minutesPerSession: 20, weightKg: 92, heightCm: 170 }), WEEK, "user-a");
    const b = generateWeek(p({ fitnessGoal: "muscle_building", experience: "intermediate", activityLevel: "moderate", minutesPerSession: 45, daysPerWeek: 4 }), WEEK, "user-b");
    expect(a.days.map((d) => d.focus)).not.toEqual(b.days.map((d) => d.focus));
    // A: beginner, low impact, short sessions.
    for (const x of all(a)) {
      const e = getExercise(x.slug)!;
      expect(e.difficulty).toBe(1);
      expect(e.impact).toBe("low");
    }
    for (const d of a.days) expect(d.estMinutes).toBeLessThanOrEqual(22);
    // B: more sets and longer rests than A, sessions near 45 min.
    expect(Math.max(...mains(b).map((x) => x.sets))).toBeGreaterThan(Math.max(...mains(a).map((x) => x.sets)));
    expect(mains(b)[0].restSec).toBeGreaterThan(mains(a)[0].restSec);
    const bDays = b.days.filter((d) => d.kind === "workout");
    expect(bDays.length).toBe(4);
    expect(new Set(bDays.map((d) => d.focus))).toEqual(new Set(["upper", "lower"]));
  });

  it("always includes rest days", () => {
    for (const goal of ["weight_loss", "strength", "endurance"] as const) {
      const w = generateWeek(p({ fitnessGoal: goal, experience: "advanced", daysPerWeek: 6 }), WEEK, "u");
      expect(w.days.filter((d) => d.kind === "rest").length).toBeGreaterThanOrEqual(1);
    }
  });

  it("caps beginner training days and difficulty", () => {
    const w = generateWeek(p({ experience: "beginner", daysPerWeek: 6 }), WEEK, "u");
    expect(w.trainingDays).toBe(4);
    expect(all(w).every((x) => getExercise(x.slug)!.difficulty === 1)).toBe(true);
    expect(w.notes.some((n) => n.includes("you asked for 6"))).toBe(true);
  });

  it("never recommends exercises that conflict with limitations", () => {
    const lims = ["knee", "lower_back", "shoulder", "wrist", "ankle", "hip", "neck"] as const;
    for (const l of lims) {
      for (const goal of ["weight_loss", "muscle_building", "endurance"] as const) {
        const w = generateWeek(p({ fitnessGoal: goal, experience: "advanced", limitations: [l], equipment: ["chair", "dumbbells"], daysPerWeek: 5 }), WEEK, `u-${l}`);
        for (const x of all(w)) expect(getExercise(x.slug)!.stress, `${l} → ${x.slug}`).not.toContain(l);
      }
    }
  });

  it("respects no-jumping, no-floor, pregnancy and heart conditions", () => {
    const w1 = generateWeek(p({ experience: "advanced", fitnessGoal: "weight_loss", limitations: ["no_jumping"] }), WEEK, "u");
    expect(all(w1).every((x) => getExercise(x.slug)!.impact === "low")).toBe(true);
    const w2 = generateWeek(p({ limitations: ["no_floor"] }), WEEK, "u");
    expect(all(w2).every((x) => getExercise(x.slug)!.position === "standing")).toBe(true);
    const w3 = generateWeek(p({ limitations: ["pregnancy"] }), WEEK, "u");
    expect(all(w3).every((x) => !["supine", "prone"].includes(getExercise(x.slug)!.position))).toBe(true);
    expect(w3.cautions.length).toBeGreaterThan(0);
    const w4 = generateWeek(p({ experience: "advanced", limitations: ["heart"] }), WEEK, "u");
    expect(all(w4).some((x) => x.slug === "wall-sit" || x.slug === "burpees" || x.slug === "pike-push-up")).toBe(false);
    expect(w4.cautions[0]).toMatch(/doctor/);
  });

  it("only uses equipment the person has", () => {
    const w = generateWeek(p({ experience: "advanced", fitnessGoal: "muscle_building", daysPerWeek: 5 }), WEEK, "u");
    expect(all(w).every((x) => getExercise(x.slug)!.equipment.length === 0)).toBe(true);
    const withDb = generateWeek(p({ experience: "advanced", fitnessGoal: "muscle_building", daysPerWeek: 5, equipment: ["dumbbells"] }), WEEK, "u");
    expect(all(withDb).some((x) => getExercise(x.slug)!.equipment.includes("dumbbells"))).toBe(true);
  });

  it("switches to low impact for older people and higher BMI", () => {
    expect(deriveSettings(p({ age: 67 })).lowImpact).toBe(true);
    expect(deriveSettings(p({ weightKg: 100, heightCm: 170 })).lowImpact).toBe(true);
    expect(deriveSettings(p({})).lowImpact).toBe(false);
  });

  it("fits sessions to the time available", () => {
    for (const m of [10, 15, 20, 30, 45, 60]) {
      const w = generateWeek(p({ minutesPerSession: m }), WEEK, "u");
      for (const d of w.days.filter((x) => x.kind === "workout")) {
        expect(d.estMinutes, `${m} min`).toBeLessThanOrEqual(m + 2);
        expect(d.exercises.filter((x) => x.phase === "main").length).toBeGreaterThanOrEqual(2);
      }
    }
    const short = generateWeek(p({ minutesPerSession: 15 }), WEEK, "u");
    const long = generateWeek(p({ minutesPerSession: 60 }), WEEK, "u");
    expect(all(long).length).toBeGreaterThan(all(short).length);
  });

  it("is deterministic but varies between users and days", () => {
    const prof = p({});
    expect(generateWeek(prof, WEEK, "same")).toEqual(generateWeek(prof, WEEK, "same"));
    const a = generateWeek(prof, WEEK, "alice").days.map((d) => d.exercises.map((x) => x.slug).join());
    const b = generateWeek(prof, WEEK, "bob").days.map((d) => d.exercises.map((x) => x.slug).join());
    expect(a).not.toEqual(b);
    const mon = generateWeek(prof, WEEK, "alice").days[0].exercises.map((x) => x.slug);
    const nextMon = generateWeek(prof, "2026-12-28", "alice").days[0].exercises.map((x) => x.slug);
    expect(mon).not.toEqual(nextMon);
  });

  it("adjusts when the profile changes (fingerprint)", () => {
    expect(profileFingerprint(p({}), 0)).toBe(profileFingerprint(p({}), 0));
    expect(profileFingerprint(p({ weightKg: 70 }), 0)).not.toBe(profileFingerprint(p({}), 0));
    expect(profileFingerprint(p({ experience: "advanced" }), 0)).not.toBe(profileFingerprint(p({}), 0));
    expect(profileFingerprint(p({}), 1)).not.toBe(profileFingerprint(p({}), 0));
  });

  it("progresses reps after consistent training", () => {
    const s0 = deriveSettings(p({}), 0);
    const s2 = deriveSettings(p({}), 2);
    expect(s2.reps).toBe(s0.reps + 4);
  });

  it("isAllowed rejects equipment the person lacks", () => {
    const s = deriveSettings(p({ experience: "advanced" }));
    expect(isAllowed(getExercise("goblet-squat")!, p({ experience: "advanced" }), s)).toBe(false);
  });

  it("finds the Monday of a week", () => {
    expect(weekStartOf("2026-12-22")).toBe("2026-12-21");
    expect(weekStartOf("2026-12-27")).toBe("2026-12-21");
    expect(weekStartOf("2026-12-21")).toBe("2026-12-21");
  });
});

describe("programs", () => {
  const full: Partial<WorkoutProfile> = { equipment: ["chair", "dumbbells", "bands", "pullup_bar"], experience: "advanced", minutesPerSession: 60 };
  const weekOf = (slug: string, n: number) => programWeek(getProgram(slug)!, WEEK, addDays(WEEK, (n - 1) * 7));

  it("are complete: blocks cover every week, covers and sources exist, and days suit the level", () => {
    for (const g of PROGRAMS) {
      expect(g.blocks.at(-1)!.until, g.slug).toBe(g.weeks);
      expect(g.blocks.every((b, i) => b.until > (g.blocks[i - 1]?.until ?? 0)), g.slug).toBe(true);
      expect(getExercise(g.cover), g.slug).toBeTruthy();
      expect(g.sources.length, g.slug).toBeGreaterThan(0);
      expect(g.days, g.slug).toBeGreaterThanOrEqual(2);
      expect(`${g.name} ${g.summary} ${g.bestFor}`).not.toMatch(/certified/i);
    }
  });

  it("count weeks from the start and end after the last one", () => {
    expect(weekOf("strength", 1)).toMatchObject({ week: 1, block: { name: "Base" } });
    expect(weekOf("strength", 4)).toMatchObject({ week: 4, block: { name: "Heavy" } });
    expect(weekOf("strength", 8)!.block.name).toBe("Easy week");
    expect(weekOf("strength", 9)).toBeNull();
  });

  it("started late in a week still get a whole week 1", () => {
    expect(programStart("2026-12-23", WEEK)).toBe(WEEK); // Wednesday
    expect(programStart("2026-12-24", WEEK)).toBe("2026-12-28"); // Thursday
    const g = getProgram("strength")!;
    expect([WEEK, "2026-12-28", "2027-01-04"].map((w) => programWeek(g, "2026-12-28", w)?.week)).toEqual([1, 1, 2]);
  });

  it("follow the block's sets, reps and rest", () => {
    const w = generateWeek(p(full), WEEK, "u", 0, weekOf("strength", 4));
    expect(w.trainingDays).toBe(3);
    const reps = mains(w).filter((x) => x.reps !== null && !x.perSide);
    expect(reps.every((x) => x.reps === 5 && x.restSec === 120 && x.sets <= 3)).toBe(true);
    expect(w.notes[0]).toContain("week 4 of 8");
  });

  it("give muscle building at least 10 weekly sets of pushing, pulling and legs (ACSM 2026)", () => {
    for (const seed of ["a", "b", "c", "d"]) {
      const w = generateWeek(p({ ...full, experience: "intermediate" }), WEEK, seed, 0, weekOf("muscle-building", 3));
      const sets = (...pat: string[]) => mains(w).filter((x) => getExercise(x.slug)!.patterns.some((q) => pat.includes(q))).reduce((t, x) => t + x.sets, 0);
      expect(sets("push"), `push ${seed}`).toBeGreaterThanOrEqual(10);
      expect(sets("pull"), `pull ${seed}`).toBeGreaterThanOrEqual(10);
      expect(sets("squat", "lunge"), `legs ${seed}`).toBeGreaterThanOrEqual(10);
    }
  });

  it("never break limitations, equipment, level or low impact, in any week", () => {
    const people: Partial<WorkoutProfile>[] = [{ limitations: ["knee", "shoulder"] }, { limitations: ["pregnancy"] }, { limitations: ["heart"] }, { limitations: ["no_floor", "lower_back"] }, { experience: "beginner" }, { age: 70 }, full];
    for (const who of people)
      for (const g of PROGRAMS)
        for (let n = 1; n <= g.weeks; n++) {
          const prof = p({ minutesPerSession: 30, ...who });
          const now = weekOf(g.slug, n)!;
          const s = programSettings(prof, now);
          const w = generateWeek(prof, WEEK, "u", 0, now);
          for (const x of all(w)) expect(isAllowed(getExercise(x.slug)!, prof, s), `${g.slug} ${n} ${x.slug}`).toBe(true);
          for (const d of w.days.filter((d) => d.kind === "workout")) expect(d.exercises.some((x) => x.phase === "main"), `${g.slug} ${JSON.stringify(who)}`).toBe(true);
          if (g.lowImpact) expect(all(w).every((x) => getExercise(x.slug)!.impact === "low")).toBe(true);
          if (prof.limitations.includes("heart") || prof.limitations.includes("pregnancy")) expect(Math.max(...mains(w).map((x) => x.sets))).toBeLessThanOrEqual(2);
        }
  });

  it("change the fingerprint each week, and leave the automatic plan's alone", () => {
    expect(profileFingerprint(p({}), 0, null)).toBe(profileFingerprint(p({}), 0));
    expect(profileFingerprint(p({}), 0, weekOf("fat-loss", 1))).not.toBe(profileFingerprint(p({}), 0));
    expect(profileFingerprint(p({}), 0, weekOf("fat-loss", 1))).not.toBe(profileFingerprint(p({}), 0, weekOf("fat-loss", 2)));
  });
});

describe("workout stats", () => {
  const s = (date: string, kind: string, status: string, done = 6, total = 6): SessionLite => ({ date, kind, status, done, total, activeSeconds: 1200, kcal: 100 });

  it("counts streaks across rest days and ignores today's unfinished workout", () => {
    const list = [
      s("2026-12-14", "workout", "planned", 0),
      s("2026-12-15", "workout", "completed"),
      s("2026-12-16", "rest", "planned", 0, 3),
      s("2026-12-17", "workout", "completed"),
      s("2026-12-18", "workout", "completed", 3, 6),
      s("2026-12-19", "rest", "planned", 0, 3),
      s("2026-12-20", "workout", "planned", 0),
    ];
    expect(streaks(list, "2026-12-20")).toEqual({ current: 3, longest: 3 });
    expect(streaks(list, "2026-12-21").current).toBe(0); // yesterday's workout was missed
  });

  it("does not count a workout finished with under half the exercises", () => {
    expect(streaks([s("2026-12-20", "workout", "completed", 2, 6)], "2026-12-20").current).toBe(0);
  });

  it("summarises consistency without counting today's unfinished workout as missed", () => {
    const list = [s("2026-12-19", "workout", "completed"), s("2026-12-20", "workout", "planned", 0), s("2026-12-21", "workout", "planned", 0)];
    const sum = summarise(list, "2026-12-15", "2026-12-21", "2026-12-21");
    expect(sum).toMatchObject({ scheduled: 2, completed: 1, consistency: 50, exercisesDone: 6 });
  });

  it("raises the progression step only after consistent fortnights", () => {
    const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => {
      const d = new Date(`${from}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + i);
      return s(d.toISOString().slice(0, 10), i % 2 ? "rest" : "workout", "completed");
    });
    expect(progressStepFrom([], "2026-12-22")).toBe(0);
    expect(progressStepFrom(days("2026-12-08", 14), "2026-12-22")).toBe(1);
    expect(progressStepFrom(days("2026-11-24", 28), "2026-12-22")).toBe(2);
  });
});

describe("customized days", () => {
  const item = (slug: string, o = {}) => ({ slug, phase: "main" as const, sets: 3, reps: 12, durationSec: null, restSec: 60, ...o });
  const mon: CustomDay = { weekday: 0, kind: "workout", title: "Push day", items: [item("push-up"), item("bodyweight-squat")] };
  const slugs = (w: ReturnType<typeof generateWeek>, d: number) => w.days[d].exercises.map((x) => x.slug);

  it("changes nothing for someone who doesn't customize", () => {
    expect(generateWeek(p({}), WEEK, "u", 0, null, [])).toEqual(generateWeek(p({}), WEEK, "u"));
    expect(profileFingerprint(p({}), 0, null, [])).toBe(profileFingerprint(p({}), 0));
    expect(profileFingerprint(p({}), 0, null, [mon])).not.toBe(profileFingerprint(p({}), 0));
  });
  it("replaces only the chosen day, with the same exercises every week", () => {
    const auto = generateWeek(p({}), WEEK, "u");
    const w = generateWeek(p({}), WEEK, "u", 0, null, [mon]);
    expect(w.days[0]).toMatchObject({ kind: "workout", title: "Push day" });
    expect(w.days[0].exercises.map((x) => [x.slug, x.sets, x.reps, x.restSec])).toEqual([["push-up", 3, 12, 60], ["bodyweight-squat", 3, 12, 60]]);
    expect(w.days.slice(1)).toEqual(auto.days.slice(1));
    expect(slugs(generateWeek(p({}), "2026-12-28", "u", 0, null, [mon]), 0)).toEqual(slugs(w, 0));
  });
  it("turns a training day into rest and a rest day into training", () => {
    const w = generateWeek(p({}), WEEK, "u", 0, null, [{ weekday: 0, kind: "rest", title: "", items: [] }, { ...mon, weekday: 6 }]);
    expect([w.days[0].kind, w.days[6].kind, w.trainingDays]).toEqual(["rest", "workout", 3]);
  });
  it("drops exercises that a new limitation rules out, says so, and falls back when nothing is left", () => {
    const knee = generateWeek(p({ limitations: ["knee"] }), WEEK, "u", 0, null, [mon]);
    expect(slugs(knee, 0)).toEqual(["push-up"]);
    expect(knee.notes.some((n) => n.startsWith("Left out of your Monday"))).toBe(true);
    const none = generateWeek(p({ limitations: ["no_floor", "knee"] }), WEEK, "u", 0, null, [mon]);
    expect(none.days[0].exercises.length).toBeGreaterThan(2);
    expect(none.notes.some((n) => n.includes("that day is automatic"))).toBe(true);
  });
  it("allows harder exercises but never unsafe ones, and caps sets with a heart condition", () => {
    const pr = p({ experience: "beginner" });
    expect(customChoices(pr, deriveSettings(pr)).some((e) => e.difficulty === 3)).toBe(true);
    const heart = p({ experience: "advanced", limitations: ["heart", "wrist"] });
    const ok = customChoices(heart, deriveSettings(heart));
    expect(ok.every((e) => e.difficulty < 3 && e.impact === "low" && !e.stress.includes("wrist"))).toBe(true);
    expect(generateWeek(heart, WEEK, "u", 0, null, [{ ...mon, items: [item("bodyweight-squat", { sets: 6 })] }]).days[0].exercises[0].sets).toBe(2);
  });
  it("gives every exercise starting numbers that pass validation", () => {
    for (const exp of ["beginner", "intermediate", "advanced"] as const) {
      for (const goal of ["strength", "endurance", "general_fitness"] as const) {
        const pr = p({ experience: exp, fitnessGoal: goal, activityLevel: "extreme", equipment: ["chair", "dumbbells", "bands", "pullup_bar"] });
        for (const e of customChoices(pr, deriveSettings(pr, 2))) for (const ph of ["main", "warmup"] as const) {
          const r = customDaySchema.safeParse({ ...mon, items: [customDefaults(e, pr, deriveSettings(pr, 2), ph)] });
          expect(r.success, `${e.slug} ${ph}`).toBe(true);
        }
      }
    }
  });
  it("refuses bad input", () => {
    const bad = (d: unknown) => expect(customDaySchema.safeParse(d).success).toBe(false);
    bad({ ...mon, items: [] });
    bad({ ...mon, items: [item("push-up"), item("push-up")] });
    bad({ ...mon, items: [item("nope")] });
    bad({ ...mon, items: [item("push-up", { sets: 99 })] });
    bad({ ...mon, items: [item("push-up", { reps: null, durationSec: 30 })] });
    bad({ ...mon, weekday: 7 });
    expect(customChangesSchema.safeParse([{ weekday: 1, day: mon }]).success).toBe(false);
  });
});

describe("character renderer (female / male demo athlete)", () => {
  const frames = EXERCISES.flatMap((e) => e.anim.frames.map((f) => ({ e, sk: buildSkeleton(f.pose, e.anim.view) })));

  it("draws every frame of every exercise for both characters with finite coordinates", () => {
    for (const ch of CHARACTERS) {
      for (const { e, sk } of frames) {
        const ext = extentX(e.anim);
        const prims = drawFigure(sk, e.anim, (ext[0] + ext[1]) / 2, ext, ch);
        expect(prims.length).toBeGreaterThan(20);
        const text = JSON.stringify(prims);
        expect(text, `${e.slug} ${ch}`).not.toMatch(/NaN|null|Infinity/);
      }
    }
  });

  it("uses the reference outfit colours and differs between the two athletes", () => {
    const e = EXERCISES.find((x) => x.slug === "bodyweight-squat")!;
    const sk = buildSkeleton(e.anim.frames[0].pose, e.anim.view);
    const ext = extentX(e.anim);
    const f = JSON.stringify(drawFigure(sk, e.anim, 0, ext, "female"));
    const m = JSON.stringify(drawFigure(sk, e.anim, 0, ext, "male"));
    for (const k of ["top", "bottom", "skin", "hair", "shoe"] as const) {
      expect(f).toContain(LOOKS.female[k]);
      expect(m).toContain(LOOKS.male[k]);
    }
    expect(f).not.toBe(m);
  });

  it("recognises only the two characters", () => {
    expect(isCharacter("female")).toBe(true);
    expect(isCharacter("male")).toBe(true);
    expect(isCharacter("other")).toBe(false);
  });
});
