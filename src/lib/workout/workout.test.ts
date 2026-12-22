import { describe, expect, it } from "vitest";
import { EXERCISES, getExercise } from "./exercises";
import { buildSkeleton, cycleLength, extentX, poseAt, solveIk } from "./figure";
import { CHARACTERS, drawFigure, FIGURE_COLORS, isCharacter } from "./render";
import { BODY3D, chestForwardAt, lift, SCALE, spineAt } from "./lift3d";
import { type WorkoutProfile, deriveSettings, generateWeek, isAllowed, profileFingerprint, weekStartOf } from "./engine";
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
    expect(standing).toBe(49);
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
    for (const c of [FIGURE_COLORS.top, FIGURE_COLORS.neon, FIGURE_COLORS.skin, FIGURE_COLORS.hair]) {
      expect(f).toContain(c);
      expect(m).toContain(c);
    }
    expect(f).not.toBe(m);
  });

  it("recognises only the two characters", () => {
    expect(isCharacter("female")).toBe(true);
    expect(isCharacter("male")).toBe(true);
    expect(isCharacter("other")).toBe(false);
  });
});

describe("3D lift of the skeleton", () => {
  it("gives finite 3D joints for every frame of every exercise, both athletes", () => {
    for (const ex of EXERCISES) {
      const [lo, hi] = extentX(ex.anim);
      const cx = (lo + hi) / 2;
      for (const c of CHARACTERS)
        for (let s = 0; s < 8; s++) {
          const j = lift(buildSkeleton(poseAt(ex.anim, (cycleLength(ex.anim) * s) / 8).pose, ex.anim.view), cx, c);
          for (const [k, v] of Object.entries(j)) if (Array.isArray(v)) expect(v.every(Number.isFinite), `${ex.slug} ${c} ${k}`).toBe(true);
        }
    }
  });

  it("side view: near and far limbs sit either side of the body; front view keeps the 2D spread", () => {
    const squat = getExercise("bodyweight-squat")!.anim;
    const j = lift(buildSkeleton(squat.frames[0].pose, "side"), 0, "male");
    expect(j.hipN[2]).toBeCloseTo(BODY3D.male.hip * SCALE);
    expect(j.hipF[2]).toBeCloseTo(-BODY3D.male.hip * SCALE);
    expect(j.shoulderN[2]).toBeGreaterThan(j.hipN[2]); // shoulders wider than hips
    expect(j.hip[1]).toBeGreaterThan(0); // above the floor
    expect(spineAt(j, 1)).toEqual(j.neck);
    expect(chestForwardAt(j, 0.5)[0]).toBeGreaterThan(0); // chest faces +x when standing

    const jacks = getExercise("jumping-jacks")!.anim;
    const f = lift(buildSkeleton(jacks.frames[1].pose, "front"), 0, "female");
    expect(Math.sign(f.wristN[2])).toBe(-Math.sign(f.wristF[2])); // arms out to opposite sides
    expect(f.toeN[0]).toBeGreaterThan(f.ankleN[0]); // feet point forward
  });
});
