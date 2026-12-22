/*
  Stick-figure geometry for the exercise tutorials (pure, no DOM: used by the animation
  component, tests and the preview script).

  World coordinates: y up, the floor is y = 0, the figure faces +x.
  Angles are absolute, in degrees: 0 points straight down, 90 forward (+x), 180 up, -90 back.
  A limb is either two angles [upper, lower] or an IK target that the joint bends towards.
*/

export type Vec = [number, number];

/** Point the hand/ankle at a target: `at` is in world space, `rel` is relative to the shoulder (arms) or hip (legs),
 *  `to` names another computed point. `bend` picks which of the two solutions the elbow/knee takes. */
export type IkSpec =
  | { at: Vec; bend: Bend }
  | { rel: Vec; bend: Bend }
  | { to: "ankleN" | "ankleF" | "head"; bend: Bend };
export type Bend = "f" | "b" | "u" | "d";
export type Limb = [number, number] | IkSpec;

export interface Pose {
  /** Hip (pelvis) position in world space. */
  hip: Vec;
  /** Torso angle, hip → neck. 180 = upright. */
  t: number;
  /** Head tilt relative to the torso line (degrees). */
  h?: number;
  /** Spine curve: + rounds the back (towards the figure's back), - arches it. */
  c?: number;
  /** Near arm, far arm, near leg, far leg. */
  a: Limb;
  b: Limb;
  l: Limb;
  m: Limb;
  /** Foot angle override (absolute) for both feet, e.g. 50 for raised heels. */
  ft?: number;
}

export interface Keyframe {
  pose: Pose;
  /** Caption shown while this position is held/approached. */
  label?: string;
  /** Milliseconds to move from the previous keyframe into this one. */
  move?: number;
  /** Milliseconds to hold this keyframe. */
  hold?: number;
}

export type Prop =
  | { kind: "box"; x: number; w: number; h: number; label?: string }
  | { kind: "wall"; x: number }
  | { kind: "mat" };

export interface Animation {
  view: "side" | "front";
  frames: Keyframe[];
  props?: Prop[];
  /** Draw dumbbells in the hands. */
  dumbbells?: boolean;
  /** Body parts drawn in the highlight colour (the muscles being trained). */
  highlight?: ("arms" | "legs" | "torso")[];
  /** Angles of the last frame are +360 of the first (arm circles): loop without rewinding. */
  wrap?: boolean;
}

export const SEG = { torso: 30, shoulder: 27, neck: 4, head: 7.5, upper: 19, fore: 17, thigh: 23, shin: 23, foot: 7 } as const;

const rad = (d: number) => (d * Math.PI) / 180;
export const dir = (a: number): Vec => [Math.sin(rad(a)), -Math.cos(rad(a))];
const add = (p: Vec, v: Vec, k = 1): Vec => [p[0] + v[0] * k, p[1] + v[1] * k];

/** Two-link inverse kinematics: returns the middle joint and the end point. */
export function solveIk(root: Vec, target: Vec, l1: number, l2: number, bend: Bend): { mid: Vec; end: Vec } {
  const dx = target[0] - root[0];
  const dy = target[1] - root[1];
  let d = Math.hypot(dx, dy);
  const ux = d > 1e-6 ? dx / d : 0;
  const uy = d > 1e-6 ? dy / d : -1;
  // Out of reach: straighten and point at the target. Too close: fold as far as the limb allows.
  d = Math.min(Math.max(d, Math.abs(l1 - l2) + 0.5), l1 + l2 - 0.01);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const base: Vec = [root[0] + ux * a, root[1] + uy * a];
  const m1: Vec = [base[0] - uy * h, base[1] + ux * h];
  const m2: Vec = [base[0] + uy * h, base[1] - ux * h];
  const pick =
    bend === "f" ? (m1[0] >= m2[0] ? m1 : m2) : bend === "b" ? (m1[0] <= m2[0] ? m1 : m2) : bend === "u" ? (m1[1] >= m2[1] ? m1 : m2) : m1[1] <= m2[1] ? m1 : m2;
  const end: Vec = [root[0] + ux * d, root[1] + uy * d];
  return { mid: pick, end };
}

export interface Skeleton {
  view: "side" | "front";
  hip: Vec;
  hipN: Vec;
  hipF: Vec;
  neck: Vec;
  shoulderN: Vec;
  shoulderF: Vec;
  /** Control point of the spine curve (quadratic). */
  spineCtrl: Vec;
  head: Vec;
  elbowN: Vec;
  wristN: Vec;
  elbowF: Vec;
  wristF: Vec;
  kneeN: Vec;
  ankleN: Vec;
  toeN: Vec;
  kneeF: Vec;
  ankleF: Vec;
  toeF: Vec;
}

function isIk(l: Limb): l is IkSpec {
  return !Array.isArray(l);
}

/** Build every joint of a pose. Front view mirrors the far limbs around the hip. */
export function buildSkeleton(pose: Pose, view: "side" | "front"): Skeleton {
  const td = dir(pose.t);
  const perp: Vec = [-td[1], td[0]]; // 90° anticlockwise of the spine (towards +x when upright)
  const hip = pose.hip;
  const front = view === "front";
  const hipN: Vec = front ? add(hip, perp, -5) : hip;
  const hipF: Vec = front ? add(hip, perp, 5) : hip;
  const neck = add(hip, td, SEG.torso);
  const shoulderMid = add(hip, td, SEG.shoulder);
  const shoulderN: Vec = front ? add(shoulderMid, perp, -8) : shoulderMid;
  const shoulderF: Vec = front ? add(shoulderMid, perp, 8) : shoulderMid;
  const curve = pose.c ?? 0;
  // A rounded back bows away from the front of the body (towards -perp in side view).
  const spineCtrl: Vec = add(add(hip, td, SEG.torso / 2), perp, curve);
  const head = add(neck, dir(pose.t + (pose.h ?? 0)), SEG.neck + SEG.head);

  // Front view: the far side is a mirror image. Mirror angles (a → -a) and IK targets (x around the hip).
  const mirrorLimb = (l: Limb): Limb => {
    if (!front) return l;
    if (!isIk(l)) return [-l[0], -l[1]];
    const flip: Record<Bend, Bend> = { f: "b", b: "f", u: "u", d: "d" };
    if ("at" in l) return { at: [2 * hip[0] - l.at[0], l.at[1]], bend: flip[l.bend] };
    if ("rel" in l) return { rel: [-l.rel[0], l.rel[1]], bend: flip[l.bend] };
    return { to: l.to, bend: flip[l.bend] };
  };

  const solve = (root: Vec, limb: Limb, l1: number, l2: number, named: Partial<Record<"ankleN" | "ankleF" | "head", Vec>>) => {
    if (!isIk(limb)) {
      const mid = add(root, dir(limb[0]), l1);
      return { mid, end: add(mid, dir(limb[1]), l2) };
    }
    const target: Vec = "at" in limb ? limb.at : "rel" in limb ? add(root, limb.rel) : (named[limb.to] ?? root);
    return solveIk(root, target, l1, l2, limb.bend);
  };

  const legN = solve(hipN, pose.l, SEG.thigh, SEG.shin, {});
  const legF = solve(hipF, mirrorLimb(pose.m), SEG.thigh, SEG.shin, {});
  const named = { ankleN: legN.end, ankleF: legF.end, head };
  const armN = solve(shoulderN, pose.a, SEG.upper, SEG.fore, named);
  const armF = solve(shoulderF, mirrorLimb(pose.b), SEG.upper, SEG.fore, named);

  const footAngle = (knee: Vec, ankle: Vec, side: 1 | -1) => {
    if (front) return side * 90;
    if (pose.ft !== undefined) return pose.ft;
    const shin = (Math.atan2(ankle[0] - knee[0], -(ankle[1] - knee[1])) * 180) / Math.PI;
    // Near vertical shin: foot flat on the floor. Otherwise the foot sits at a right angle to the shin.
    return Math.abs(shin) < 50 ? 90 : shin + 90;
  };
  const toeN = add(legN.end, dir(footAngle(legN.mid, legN.end, -1)), front ? 4 : SEG.foot);
  const toeF = add(legF.end, dir(footAngle(legF.mid, legF.end, 1)), front ? 4 : SEG.foot);

  return {
    view,
    hip,
    hipN,
    hipF,
    neck,
    shoulderN,
    shoulderF,
    spineCtrl,
    head,
    elbowN: armN.mid,
    wristN: armN.end,
    elbowF: armF.mid,
    wristF: armF.end,
    kneeN: legN.mid,
    ankleN: legN.end,
    toeN,
    kneeF: legF.mid,
    ankleF: legF.end,
    toeF,
  };
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

function lerpLimb(a: Limb, b: Limb, k: number): Limb {
  if (!isIk(a) && !isIk(b)) return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
  if (isIk(a) && isIk(b) && "at" in a && "at" in b) return { at: [lerp(a.at[0], b.at[0], k), lerp(a.at[1], b.at[1], k)], bend: k < 0.5 ? a.bend : b.bend };
  if (isIk(a) && isIk(b) && "rel" in a && "rel" in b) return { rel: [lerp(a.rel[0], b.rel[0], k), lerp(a.rel[1], b.rel[1], k)], bend: k < 0.5 ? a.bend : b.bend };
  return k < 0.5 ? a : b;
}

/** Blend two poses (k in 0..1). IK limbs blend their targets; mixed limb kinds switch at the midpoint. */
export function lerpPose(a: Pose, b: Pose, k: number): Pose {
  return {
    hip: [lerp(a.hip[0], b.hip[0], k), lerp(a.hip[1], b.hip[1], k)],
    t: lerp(a.t, b.t, k),
    h: lerp(a.h ?? 0, b.h ?? 0, k),
    c: lerp(a.c ?? 0, b.c ?? 0, k),
    a: lerpLimb(a.a, b.a, k),
    b: lerpLimb(a.b, b.b, k),
    l: lerpLimb(a.l, b.l, k),
    m: lerpLimb(a.m, b.m, k),
    ft: a.ft === undefined && b.ft === undefined ? undefined : lerp(a.ft ?? 90, b.ft ?? 90, k),
  };
}

const ease = (k: number) => 0.5 - Math.cos(Math.PI * k) / 2;

export const DEFAULT_MOVE = 700;
export const DEFAULT_HOLD = 350;

export function cycleLength(anim: Animation): number {
  return anim.frames.reduce((s, f) => s + (f.move ?? DEFAULT_MOVE) + (f.hold ?? DEFAULT_HOLD), 0);
}

/** The pose at time `ms` into the loop, and which keyframe's caption applies. */
export function poseAt(anim: Animation, ms: number): { pose: Pose; frame: number } {
  const frames = anim.frames;
  if (frames.length === 1) return { pose: frames[0].pose, frame: 0 };
  let t = ms % cycleLength(anim);
  for (let i = 0; i < frames.length; i++) {
    const cur = frames[i];
    const prev = frames[(i - 1 + frames.length) % frames.length];
    const move = cur.move ?? DEFAULT_MOVE;
    const hold = cur.hold ?? DEFAULT_HOLD;
    if (t < move) {
      // The wrap-around move of a "wrap" animation starts from the first frame's equivalent (−360°).
      const from = i === 0 && anim.wrap ? frames[0].pose : prev.pose;
      if (i === 0 && anim.wrap) return { pose: from, frame: 0 };
      return { pose: lerpPose(from, cur.pose, ease(t / move)), frame: i };
    }
    t -= move;
    if (t < hold) return { pose: cur.pose, frame: i };
    t -= hold;
  }
  return { pose: frames[0].pose, frame: 0 };
}

/** Horizontal extent of the animation across all keyframes and props, used to centre it. */
export function extentX(anim: Animation): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  const steps = 24;
  const total = cycleLength(anim);
  for (let s = 0; s < steps; s++) {
    const sk = buildSkeleton(poseAt(anim, (total * s) / steps).pose, anim.view);
    for (const p of Object.values(sk)) {
      if (Array.isArray(p)) {
        lo = Math.min(lo, p[0]);
        hi = Math.max(hi, p[0]);
      }
    }
    lo = Math.min(lo, sk.head[0] - SEG.head);
    hi = Math.max(hi, sk.head[0] + SEG.head);
  }
  for (const pr of anim.props ?? []) {
    if (pr.kind === "box") {
      lo = Math.min(lo, pr.x);
      hi = Math.max(hi, pr.x + pr.w);
    } else if (pr.kind === "wall") {
      lo = Math.min(lo, pr.x - 3);
      hi = Math.max(hi, pr.x + 3);
    }
  }
  return [lo, hi];
}

/** ViewBox used by every tutorial: one fixed scale so figures are comparable between exercises. */
export const VIEW = { w: 160, h: 138, ground: 126 } as const;
