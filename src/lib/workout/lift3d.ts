/*
  Lifts the 2D exercise skeleton (side or front view) into 3D joint positions (pure, testable).

  Body frame in 3D: x = the way the athlete faces, y = up, z = across the body (left/right).
  - Side-view exercises: the 2D x/y become 3D x/y; near limbs go to +z and far limbs to -z.
  - Front-view exercises: the 2D x becomes 3D z (across the body); the feet point forward (+x).
  One world unit (≈ 1 cm on a 175 cm athlete) is SCALE three.js units.
*/
import type { Skeleton, Vec } from "./figure";
import type { Character } from "./render";

export type V3 = [number, number, number];
export const SCALE = 0.05;

/** Half-distances across the body (world units). */
export const BODY3D = {
  female: { hip: 4.8, shoulder: 8.8, armOut: 1.2 },
  male: { hip: 4.6, shoulder: 10.2, armOut: 1.6 },
} as const;

export interface Joints3D {
  view: "side" | "front";
  hip: V3;
  spineCtrl: V3;
  neck: V3;
  shoulderN: V3;
  shoulderF: V3;
  elbowN: V3;
  wristN: V3;
  elbowF: V3;
  wristF: V3;
  hipN: V3;
  kneeN: V3;
  ankleN: V3;
  toeN: V3;
  hipF: V3;
  kneeF: V3;
  ankleF: V3;
  toeF: V3;
}

/** `cx` is the world x placed at the origin (the middle of the exercise's movement). */
export function lift(sk: Skeleton, cx: number, character: Character): Joints3D {
  const B = BODY3D[character];
  if (sk.view === "side") {
    const L = (p: Vec, z = 0): V3 => [(p[0] - cx) * SCALE, p[1] * SCALE, z * SCALE];
    return {
      view: "side",
      hip: L(sk.hip),
      spineCtrl: L(sk.spineCtrl),
      neck: L(sk.neck),
      shoulderN: L(sk.shoulderN, B.shoulder),
      shoulderF: L(sk.shoulderF, -B.shoulder),
      elbowN: L(sk.elbowN, B.shoulder + B.armOut),
      wristN: L(sk.wristN, B.shoulder + B.armOut * 0.6),
      elbowF: L(sk.elbowF, -(B.shoulder + B.armOut)),
      wristF: L(sk.wristF, -(B.shoulder + B.armOut * 0.6)),
      hipN: L(sk.hipN, B.hip),
      kneeN: L(sk.kneeN, B.hip),
      ankleN: L(sk.ankleN, B.hip),
      toeN: L(sk.toeN, B.hip),
      hipF: L(sk.hipF, -B.hip),
      kneeF: L(sk.kneeF, -B.hip),
      ankleF: L(sk.ankleF, -B.hip),
      toeF: L(sk.toeF, -B.hip),
    };
  }
  // Front view: across-the-body = -(2D x) so the athlete's right appears on the viewer's left.
  const F = (p: Vec, fwd = 0): V3 => [fwd * SCALE, p[1] * SCALE, -(p[0] - cx) * SCALE];
  const foot = (ankle: Vec, toe: Vec): V3 => {
    const a = F(ankle);
    return [a[0] + 7 * SCALE, Math.max(toe[1], 0) * SCALE, a[2] - (toe[0] - ankle[0]) * 0.4 * SCALE];
  };
  return {
    view: "front",
    hip: F(sk.hip),
    spineCtrl: F(sk.spineCtrl),
    neck: F(sk.neck),
    shoulderN: F(sk.shoulderN),
    shoulderF: F(sk.shoulderF),
    elbowN: F(sk.elbowN, 1),
    wristN: F(sk.wristN, 2),
    elbowF: F(sk.elbowF, 1),
    wristF: F(sk.wristF, 2),
    hipN: F(sk.hipN),
    kneeN: F(sk.kneeN, 1.5),
    ankleN: F(sk.ankleN),
    toeN: foot(sk.ankleN, sk.toeN),
    hipF: F(sk.hipF),
    kneeF: F(sk.kneeF, 1.5),
    ankleF: F(sk.ankleF),
    toeF: foot(sk.ankleF, sk.toeF),
  };
}

/** Point on the spine curve (t: 0 = hip, 1 = neck). */
export function spineAt(j: Joints3D, t: number): V3 {
  const a = (1 - t) * (1 - t);
  const b = 2 * (1 - t) * t;
  const c = t * t;
  return [0, 1, 2].map((i) => a * j.hip[i] + b * j.spineCtrl[i] + c * j.neck[i]) as V3;
}

/** Unit direction of the spine at t. */
export function spineDirAt(j: Joints3D, t: number): V3 {
  const d = [0, 1, 2].map((i) => 2 * (1 - t) * (j.spineCtrl[i] - j.hip[i]) + 2 * t * (j.neck[i] - j.spineCtrl[i]));
  const l = Math.hypot(d[0], d[1], d[2]) || 1;
  return [d[0] / l, d[1] / l, d[2] / l];
}

/** The way the chest faces at t: in side view the spine's normal towards +x; in front view +x. */
export function chestForwardAt(j: Joints3D, t: number): V3 {
  if (j.view === "front") return [1, 0, 0];
  const u = spineDirAt(j, t);
  return [u[1], -u[0], 0];
}
