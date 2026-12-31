import { describe, expect, it } from "vitest";
import { EXERCISES, getExercise } from "./exercises";
import { buildSkeleton, cycleLength, extentX, poseAt } from "./figure";
import { CHARACTERS } from "./render";
import { ARM, BONES, LEG, type RigPose, solveRig } from "./rig";

const STEP = 1000 / 60;
type Joint = keyof RigPose["joints"];

/** Every exercise solved at 60 fps for both athletes. */
const runs = CHARACTERS.flatMap((character) =>
  EXERCISES.map((e) => {
    const [lo, hi] = extentX(e.anim);
    const total = cycleLength(e.anim);
    const n = Math.round(total / STEP);
    const frames = Array.from({ length: n }, (_, i) => {
      const { pose } = poseAt(e.anim, (total * i) / n);
      return { pose, rig: solveRig(pose, { view: e.anim.view, character, cx: (lo + hi) / 2, hands: e.anim.hands, props: e.anim.props, armCircles: e.anim.armCircles }) };
    });
    return { name: `${e.slug} (${character})`, e, total, frames };
  }),
);
/** Bend at the middle joint in degrees: 0 = straight. */
const bend = (r: RigPose, a: Joint, b: Joint, c: Joint) => (r.joints[b].clone().sub(r.joints[a]).angleTo(r.joints[c].clone().sub(r.joints[b])) * 180) / Math.PI;

/** Hands may move faster than the rest of the body. */
const limit = (key: Joint, hands: number, rest: number) => (key.startsWith("wrist") ? hands : rest);

/** Collects limits that were broken; asserting once is far quicker than once per joint per frame. */
function checker() {
  const broken: string[] = [];
  return {
    below: (v: number, max: number, what: () => string) => void (v < max || broken.push(`${what()}: ${v} is not below ${max}`)),
    above: (v: number, min: number, what: () => string) => void (v > min || broken.push(`${what()}: ${v} is not above ${min}`)),
    done: () => expect(broken.slice(0, 12)).toEqual([]),
  };
}

describe("exercise motion in 3D", () => {
  it("keeps bones at their real length and joints within a human range", () => {
    const c = checker();
    for (const { name, frames } of runs)
      for (const { rig } of frames)
        for (const s of ["R", "L"] as const) {
          const j = rig.joints;
          c.below(Math.abs(j[`knee${s}`].distanceTo(j[`hip${s}`]) - LEG.thigh), 1e-3, () => name);
          c.below(Math.abs(j[`ankle${s}`].distanceTo(j[`knee${s}`]) - LEG.shin), 1e-3, () => name);
          c.below(Math.abs(j[`elbow${s}`].distanceTo(j[`shoulder${s}`]) - ARM.upper), 1e-3, () => name);
          c.below(Math.abs(j[`wrist${s}`].distanceTo(j[`elbow${s}`]) - ARM.fore), 1e-3, () => name);
          c.below(bend(rig, `hip${s}`, `knee${s}`, `ankle${s}`), 160, () => `${name} knee`);
          c.below(bend(rig, `shoulder${s}`, `elbow${s}`, `wrist${s}`), 155, () => `${name} elbow`);
        }
    c.done();
  });

  it("never bends a knee or an elbow backwards", () => {
    const c = checker();
    for (const { name, e, frames } of runs) {
      if (e.anim.view !== "side") continue;
      for (const { pose } of frames) {
        const s = buildSkeleton(pose, "side");
        const turn = (a: number[], b: number[], c: number[]) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
        for (const [h, k, a] of [[s.hipN, s.kneeN, s.ankleN], [s.hipF, s.kneeF, s.ankleF]]) c.below(turn(h, k, a) / (23 * 23), 0.08, () => `${name} knee`);
        for (const [h, k, a] of [[s.shoulderN, s.elbowN, s.wristN], [s.shoulderF, s.elbowF, s.wristF]]) c.above(turn(h, k, a) / (19 * 17), -0.08, () => `${name} elbow`);
      }
    }
    c.done();
  });

  it("moves without jumps, including where the loop restarts", () => {
    const c = checker();
    for (const { name, frames } of runs) {
      const n = frames.length;
      for (const key of Object.keys(frames[0].rig.joints) as Joint[])
        for (let i = 0; i < n; i++) {
          const [p, q, r] = [0, 1, 2].map((k) => frames[(i + k) % n].rig.joints[key]);
          c.below(p.distanceTo(q), limit(key, 9.5, 7.8), () => `${name} ${key} @${i}`);
          // Change of velocity between neighbouring frames.
          c.below(q.clone().multiplyScalar(2).sub(p).sub(r).length(), limit(key, 2.8, 2.5), () => `${name} ${key} jerk @${i}`);
        }
      for (const b of BONES)
        for (let i = 0; i < n; i++) c.below((frames[i].rig.bones[b].rot.angleTo(frames[(i + 1) % n].rig.bones[b].rot) * 180) / Math.PI, b === "tail" || b.startsWith("toes") ? 40 : 28, () => `${name} ${b} turn @${i}`);
    }
    c.done();
  });

  it("keeps hands and feet out of the floor", () => {
    const c = checker();
    for (const { name, frames } of runs)
      frames.forEach(({ rig }, i) => {
        for (const s of ["R", "L"] as const) {
          for (const k of ["ankle", "ball", "knee"] as const) c.above(rig.joints[`${k}${s}`].y, k === "ball" ? 0 : 2, () => `${name} ${k}${s} @${i}`);
          c.above(rig.joints[`wrist${s}`].y, 1, () => `${name} wrist${s} @${i}`);
          c.above(rig.joints[`elbow${s}`].y, 1.2, () => `${name} elbow${s} @${i}`);
        }
      });
    c.done();
  });

  it("keeps planted feet and hands still", () => {
    const c = checker();
    for (const { name, e, frames } of runs) {
      const n = frames.length;
      for (let i = 0; i < n; i++) {
        const [p, q] = [frames[i], frames[(i + 1) % n]];
        for (const [limb, near, joint] of [["l", true, "ball"], ["m", false, "ball"], ["a", true, "wrist"], ["b", false, "wrist"]] as const) {
          const [u, v] = [p.pose[limb], q.pose[limb]];
          if (Array.isArray(u) || Array.isArray(v) || !("at" in u) || !("at" in v)) continue;
          // Same target in the world (front view mirrors the far side around the hip).
          const world = (l: { at: [number, number] }, hx: number) => (e.anim.view === "front" && !near ? 2 * hx - l.at[0] : l.at[0]);
          if (Math.abs(world(u, p.pose.hip[0]) - world(v, q.pose.hip[0])) > 1e-3 || Math.abs(u.at[1] - v.at[1]) > 1e-3) continue;
          // A hand swinging across the body has a target that moves out of the drawing plane.
          const z = limb === "a" ? "za" : limb === "b" ? "zb" : limb === "l" ? "zl" : "zm";
          if (joint === "wrist" && Math.abs((p.pose[z] ?? 0) - (q.pose[z] ?? 0)) > 1e-2) continue;
          const side = near === (e.anim.view === "side") ? "R" : "L";
          const d = p.rig.joints[`${joint}${side}`].distanceTo(q.rig.joints[`${joint}${side}`]);
          c.below(d, 0.12, () => `${name} ${joint}${side} slides @${i}`);
        }
      }
    }
    c.done();
  });

  it("marches with one foot always down, the opposite arm forward and the weight over the standing leg", () => {
    const { frames } = runs.find((r) => r.name === "march-in-place (female)")!;
    let [right, left] = [false, false];
    for (const { rig } of frames) {
      const j = rig.joints;
      expect(Math.min(j.ankleR.y, j.ankleL.y)).toBeLessThan(3.6);
      if (j.ankleR.y > 14) {
        right = true;
        expect(j.wristL.x).toBeGreaterThan(j.wristR.x);
        expect(rig.bones.pelvis.pos.z).toBeLessThan(0);
      }
      if (j.ankleL.y > 14) {
        left = true;
        expect(j.wristR.x).toBeGreaterThan(j.wristL.x);
        expect(rig.bones.pelvis.pos.z).toBeGreaterThan(0);
      }
    }
    expect(right && left).toBe(true);
  });

  it("jumps like a falling body and leaves the ground", () => {
    const { frames } = runs.find((r) => r.name === "squat-jumps (male)")!;
    expect(Math.max(...frames.map(({ rig }) => Math.min(rig.joints.ballR.y, rig.joints.ballL.y)))).toBeGreaterThan(5);
  });

  it("captions every moment with a labelled step", () => {
    for (const e of EXERCISES) for (let i = 0; i < 40; i++) expect(e.anim.frames[poseAt(e.anim, (cycleLength(e.anim) * i) / 40).frame].label, e.slug).toBeTruthy();
    expect(getExercise("march-in-place")!.anim.frames.filter((f) => f.label)).toHaveLength(2);
  });
});
