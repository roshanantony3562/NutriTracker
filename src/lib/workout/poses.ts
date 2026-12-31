import { dir, type Keyframe, type Limb, type Pose, type Vec, type Bend } from "./figure";

/* ---------- Pose helpers ----------
   Keyframes with a label are the steps people see; unlabelled ones only shape the path between them
   (a foot clearing the floor, both feet down between steps, take-off and landing). */
export const ik = (x: number, y: number, bend: Bend = "f"): Limb => ({ at: [x, y] as Vec, bend });
export const rel = (x: number, y: number, bend: Bend = "d"): Limb => ({ rel: [x, y] as Vec, bend });
export const HIP = 48.6; // standing hip height, knees unlocked
export const ARM_N: Limb = [2, 12];
export const ARM_F: Limb = [0, 10];
export const stand = (x = 0, over: Partial<Pose> = {}): Pose => ({ hip: [x, HIP], t: 180, a: ARM_N, b: ARM_F, l: ik(x, 3), m: ik(x, 3), ...over });

/** On the ball of the foot: the ankle for a foot whose flat position has its ankle at x, heel raised to `pitch` (90 = flat). */
export const onBall = (x: number, pitch: number, bend: Bend = "f"): Limb => {
  const [f, u] = [dir(pitch), dir(pitch + 90)];
  return ik(x + 6.4 - 6.4 * f[0] + 2 * u[0], 1 - 6.4 * f[1] + 2 * u[1], bend);
};

/** Toes tucked under in a plank: ankle height and foot angle. */
export const TUCK = { y: 7.6, foot: 8 };
/** A straight body from the ankles at (x, y), rising at `deg` to the shoulders. */
export const line = (x: number, y: number, deg: number): Pick<Pose, "hip" | "t"> => {
  const d = dir(90 + deg);
  return { hip: [x + 45.9 * d[0], y + 45.9 * d[1]], t: 90 + deg };
};
/** Plank on straight or bent arms: hands at (hx, hy), toes tucked at x. */
export const plank = (x: number, deg: number, hx: number, hy = 1, over: Partial<Pose> = {}): Pose => ({
  ...line(x, TUCK.y, deg),
  a: ik(hx, hy, "b"),
  b: ik(hx, hy, "b"),
  l: ik(x, TUCK.y, "d"),
  m: ik(x, TUCK.y, "d"),
  ft: TUCK.foot,
  gz: 0,
  za: 1.5,
  zb: 1.5,
  ea: 40,
  eb: 40,
  ...over,
});
/** Push-up from the knees: the knees stay at x, thighs and trunk in one line. */
export const kneePlank = (x: number, deg: number, hx: number): Pose => {
  const d = dir(90 + deg);
  return { hip: [x + 23 * d[0], 3.4 + 23 * d[1]], t: 90 + deg, a: ik(hx, 1, "b"), b: ik(hx, 1, "b"), l: [deg - 90, -128], m: [deg - 90, -128], ft: -120, gz: 0, za: 1.5, zb: 1.5, ea: 40, eb: 40 };
};

/** Hands-and-knees base (bird dog, cat-cow). */
export const QUAD: Pose = { hip: [-14, 26], t: 112, h: -8, a: ik(12, 1, "b"), b: ik(12, 1, "b"), l: [0, -90], m: [0, -90], ft: -92, gz: 0, za: 0, zb: 0 };
/** Lying on the back, head to the left, feet to the right. */
export const SUPINE: Pick<Pose, "hip" | "t" | "gz"> = { hip: [0, 8.2], t: -90, gz: 0 };
export const ARMS_DOWN: Pick<Pose, "a" | "b" | "za" | "zb"> = { a: [79, 80], b: [79, 80], za: 4, zb: 4 };
export const HANDS_ON_HIPS: Pick<Pose, "a" | "b" | "za" | "zb" | "ea" | "eb"> = { a: rel(1, -23, "b"), b: rel(1, -23, "b"), za: 0.4, zb: 0.4, ea: 62, eb: 62 };
/** Fists by the chin. */
export const GUARD: Pick<Pose, "a" | "b" | "za" | "zb" | "ea" | "eb"> = { a: rel(12, 2), b: rel(12, 2), za: -4, zb: -4, ea: 8, eb: 8 };

export const swapGrip = (l: Limb): Limb => (!Array.isArray(l) && "to" in l && !("from" in l) && l.to !== "head" ? { to: l.to === "ankleN" ? "ankleF" : "ankleN", bend: l.bend } : l);
/** The same position with left and right swapped (side view). */
export const other = (p: Pose): Pose => ({
  ...p,
  a: swapGrip(p.b),
  b: swapGrip(p.a),
  l: p.m,
  m: p.l,
  fl: p.fm,
  fm: p.fl,
  za: p.zb,
  zb: p.za,
  ea: p.eb,
  eb: p.ea,
  zl: p.zm,
  zm: p.zl,
  kl: p.km,
  km: p.kl,
  sw: p.sw === undefined ? undefined : -p.sw,
  tw: p.tw === undefined ? undefined : -p.tw,
  ht: p.ht === undefined ? undefined : -p.ht,
  pw: p.pw === undefined ? undefined : -p.pw,
  rl: p.rl === undefined ? undefined : -p.rl,
});
export const flip = (f: Keyframe, label?: string): Keyframe => ({ ...f, label: label ?? f.label, pose: other(f.pose) });

/** Stepping on the spot: one knee up over a planted foot, both feet down, then the other side. */
export function gait(up: Pose, down: Pose, lift: number, drop: number, hold: number, labels: [string, string]): Keyframe[] {
  const top: Keyframe = { pose: up, label: labels[0], move: lift, hold };
  const mid: Keyframe = { pose: down, move: drop, hold: 0 };
  return [top, mid, flip(top, labels[1]), flip(mid)];
}
