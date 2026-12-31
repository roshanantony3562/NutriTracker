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
/** Produced by the sampler while a limb moves between two kinds of position (e.g. a planted foot being lifted). */
export type MixSpec = { from: Limb; to: Limb; k: number; plant: [number, number]; grab?: Grip };
export type Grip = "ankleN" | "ankleF" | "head";
export type Limb = [number, number] | IkSpec | MixSpec;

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
  /** Foot angle override for the near / far foot only. */
  fl?: number;
  fm?: number;

  /* ----- 3D only: what the flat drawing can't show. "Out of plane" = across the body in side view, forwards in front view. ----- */
  /** Pelvis shift across the body (weight shift), + towards the near side. */
  sw?: number;
  /** Chest / pelvis turn in degrees, + brings the near shoulder / hip forward. */
  tw?: number;
  pw?: number;
  /** Head turn in degrees beyond what follows from the chest, same direction as `tw`. */
  ht?: number;
  /** Pelvis tilt in degrees, + lifts the near hip. */
  rl?: number;
  /** Near / far hand: distance out of plane from the shoulder (+ outwards; forwards in front view). */
  za?: number;
  zb?: number;
  /** Near / far elbow flare in degrees (side view); how far the elbow sits forward in units (front view). */
  ea?: number;
  eb?: number;
  /** Near / far ankle: distance out of plane from the hip joint. */
  zl?: number;
  zm?: number;
  /** Near / far knee: degrees turned out from straight ahead. */
  kl?: number;
  km?: number;
  /** 0 = head in line with the spine, 1 = head stays upright. */
  gz?: number;
  /** Set by the sampler: how much of `fl` / `fm` applies (it blends with the automatic foot angle). */
  fw?: [number, number];
}

export interface Keyframe {
  pose: Pose;
  /** Caption shown while this position is held/approached. */
  label?: string;
  /** Milliseconds to move from the previous keyframe into this one. */
  move?: number;
  /** Milliseconds to hold this keyframe. 0 = pass through without stopping. */
  hold?: number;
  /** Top of a jump: the body rises and falls like a thrown object around this keyframe. */
  air?: boolean;
}

export type Prop =
  /** Something solid with its top at height h; `look` draws it as a bench across the body, or a chair with its back at x. */
  | { kind: "box"; x: number; w: number; h: number; label?: string; look?: "bench" | "chair" }
  | { kind: "wall"; x: number }
  /** A flat bench on the far side of the body, top at height h. */
  | { kind: "bench"; x: number; w: number; h: number }
  /** A pull-up bar across the body at height y. */
  | { kind: "bar"; x: number; y: number }
  | { kind: "mat" };

export interface Animation {
  view: "side" | "front";
  frames: Keyframe[];
  props?: Prop[];
  /** Draw dumbbells in the hands. */
  dumbbells?: boolean;
  /** Body parts drawn in the highlight colour (the muscles being trained). */
  highlight?: ("arms" | "legs" | "torso")[];
  /** Hand shape and palm direction (3D). `in` = thumbs towards the body's midline, `out` = thumbs away.
   *  `planted`: what a hand with a fixed `at` target does there: lies flat on the floor or wall, or grips a bar. On a bar
   *  the target is the middle of the grip. */
  hands?: { fist?: boolean; /** Front view: elbows point down, as in a boxer's guard. */ elbowsDown?: boolean; palm?: "neutral" | "in" | "out"; planted?: "floor" | "wall" | "bench" | "bar" };
  /** Watch from in front at an angle instead of from the side, for turning movements. */
  quarter?: boolean;
  /** The arms travel in full circles. */
  armCircles?: boolean;
  /** A resistance band: from under the feet to the hands, between the hands, or round the back to the hands. */
  band?: "feet" | "hands" | "back";
  /** Only the near hand holds a dumbbell. */
  oneBell?: boolean;
  /** One dumbbell held upright in both hands. */
  goblet?: boolean;
  /** How far the arms, trunk and head trail the hips (1 = natural, 0 = everything together). */
  overlap?: number;
  /** Breaths per loop (3D): whole numbers keep the loop seamless. */
  breaths?: number;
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
  /** How firmly each hand / foot is fixed in the world (0..1): near arm, far arm, near leg, far leg. */
  plant: [number, number, number, number];
}

function isIk(l: Limb): l is IkSpec {
  return !Array.isArray(l) && !("from" in l);
}

const DEG = 180 / Math.PI;
/** Angle difference folded into (-180, 180]. */
export const wrapDeg = (d: number) => {
  const m = (((d + 180) % 360) + 360) % 360;
  return m === 0 ? 180 : m - 180;
};
/** Absolute angle of the line a → b (0 = down, 90 = forward). */
export const angleOf = (a: Vec, b: Vec) => Math.atan2(b[0] - a[0], -(b[1] - a[1])) * DEG;

export interface SolvedLimb {
  mid: Vec;
  end: Vec;
  /** 0..1: how firmly the hand/foot is fixed to a point in the world. */
  plant: number;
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
    if ("from" in l) return { from: mirrorLimb(l.from), to: mirrorLimb(l.to), k: l.k, plant: l.plant, grab: l.grab };
    if (!isIk(l)) return [-l[0], -l[1]];
    const flip: Record<Bend, Bend> = { f: "b", b: "f", u: "u", d: "d" };
    if ("at" in l) return { at: [2 * hip[0] - l.at[0], l.at[1]], bend: flip[l.bend] };
    if ("rel" in l) return { rel: [-l.rel[0], l.rel[1]], bend: flip[l.bend] };
    return { to: l.to, bend: flip[l.bend] };
  };

  const solve = (root: Vec, limb: Limb, l1: number, l2: number, named: Partial<Record<"ankleN" | "ankleF" | "head", Vec>>): SolvedLimb => {
    if (Array.isArray(limb)) {
      const mid = add(root, dir(limb[0]), l1);
      return { mid, end: add(mid, dir(limb[1]), l2), plant: 0 };
    }
    if ("from" in limb) {
      // Blend joint angles (never positions), so the limb keeps its length and swings the short way round.
      const a = solve(root, limb.from, l1, l2, named);
      const b = solve(root, limb.to, l1, l2, named);
      const ua = angleOf(root, a.mid);
      const ub = angleOf(root, b.mid);
      const fa = wrapDeg(ua - angleOf(a.mid, a.end));
      const fb = wrapDeg(ub - angleOf(b.mid, b.end));
      const u = ua + wrapDeg(ub - ua) * limb.k;
      const mid = add(root, dir(u), l1);
      return { mid, end: add(mid, dir(u - (fa + (fb - fa) * limb.k)), l2), plant: limb.plant[0] + (limb.plant[1] - limb.plant[0]) * limb.k };
    }
    const target: Vec = "at" in limb ? limb.at : "rel" in limb ? add(root, limb.rel) : (named[limb.to] ?? root);
    return { ...solveIk(root, target, l1, l2, limb.bend), plant: "rel" in limb ? 0 : 1 };
  };

  const legN = solve(hipN, pose.l, SEG.thigh, SEG.shin, {});
  const legF = solve(hipF, mirrorLimb(pose.m), SEG.thigh, SEG.shin, {});
  const named = { ankleN: legN.end, ankleF: legF.end, head };
  const armN = solve(shoulderN, pose.a, SEG.upper, SEG.fore, named);
  const armF = solve(shoulderF, mirrorLimb(pose.b), SEG.upper, SEG.fore, named);

  const [wN, wF] = pose.fw ?? [pose.fl ?? pose.ft, pose.fm ?? pose.ft].map((v) => (v === undefined ? 0 : 1));
  const footAngle = (knee: Vec, ankle: Vec, side: 1 | -1, own: number | undefined, w: number) => {
    if (front) return side * 90;
    const shin = angleOf(knee, ankle);
    // On the floor the foot is flat; as it lifts, the ankle relaxes and the toes drop a little.
    const up = Math.min(1, Math.max(0, (ankle[1] - 3) / 12));
    const lifted = up * up * (3 - 2 * up);
    const auto = 90 + wrapDeg(shin + 78 - 90) * lifted;
    return own === undefined ? auto : auto + wrapDeg(own - auto) * w;
  };
  const toeN = add(legN.end, dir(footAngle(legN.mid, legN.end, -1, pose.fl ?? pose.ft, wN)), front ? 4 : SEG.foot);
  const toeF = add(legF.end, dir(footAngle(legF.mid, legF.end, 1, pose.fm ?? pose.ft, wF)), front ? 4 : SEG.foot);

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
    plant: [armN.plant, armF.plant, legN.plant, legF.plant],
  };
}

export const DEFAULT_MOVE = 700;
export const DEFAULT_HOLD = 350;
const moveOf = (f: Keyframe) => f.move ?? DEFAULT_MOVE;
const holdOf = (f: Keyframe) => f.hold ?? DEFAULT_HOLD;

export function cycleLength(anim: Animation): number {
  return anim.frames.reduce((s, f) => s + moveOf(f) + holdOf(f), 0);
}

/* ---------- sampling: from keyframes to continuous movement ----------
   Every value follows a quintic curve between keyframes, so speed and acceleration start and end smoothly.
   A keyframe with hold 0 is passed at speed (its velocity comes from its neighbours) instead of stopping. */

/** The 3D-only channels and the value they take when a pose leaves them out. */
export const CHANNEL_DEFAULTS = {
  side: { sw: 0, tw: 0, pw: 0, ht: 0, rl: 0, za: 2.2, zb: 2.2, ea: 14, eb: 14, zl: 0, zm: 0, kl: 6, km: 6, gz: 0.4 },
  front: { sw: 0, tw: 0, pw: 0, ht: 0, rl: 0, za: 1.5, zb: 1.5, ea: -3, eb: -3, zl: 0, zm: 0, kl: 18, km: 18, gz: 0.4 },
} as const;
type Channel = keyof (typeof CHANNEL_DEFAULTS)["side"];

interface Where {
  /** Keyframe being approached or held. */
  i: number;
  /** Progress towards it, 1 while holding. */
  s: number;
}

function locate(anim: Animation, ms: number): Where {
  const total = cycleLength(anim);
  let t = ((ms % total) + total) % total;
  for (let i = 0; i < anim.frames.length; i++) {
    const move = moveOf(anim.frames[i]);
    if (t < move) return { i, s: t / move };
    t -= move;
    const hold = holdOf(anim.frames[i]);
    if (t < hold) return { i, s: 1 };
    t -= hold;
  }
  return { i: anim.frames.length - 1, s: 1 };
}

const smooth = (s: number) => s * s * s * (10 - 15 * s + 6 * s * s);

/** One number at `w`. `get` reads it from keyframe i (undefined = this keyframe has no comparable value). */
function track(frames: Keyframe[], w: Where, get: (i: number) => number | undefined, opts: { angle?: boolean; ballistic?: boolean } = {}): number {
  const n = frames.length;
  const at = (i: number) => ((i % n) + n) % n;
  const p1 = get(w.i)!;
  if (w.s >= 1 || n === 1) return p1;
  const delta = (from: number, to: number) => (opts.angle ? wrapDeg(to - from) : to - from);
  /** Average speed of the move that ends at keyframe k. */
  const speed = (k: number) => {
    const a = get(at(k - 1));
    const b = get(at(k));
    const m = moveOf(frames[at(k)]);
    return a === undefined || b === undefined || m <= 0 ? 0 : delta(a, b) / m;
  };
  /** Speed while passing keyframe k. */
  const through = (k: number) => {
    const f = frames[at(k)];
    if (holdOf(f) > 0 || f.air) return 0;
    if (opts.ballistic && frames[at(k + 1)].air) return 2 * speed(k + 1);
    if (opts.ballistic && frames[at(k - 1)].air) return 2 * speed(k);
    const a = speed(k);
    const b = speed(k + 1);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const p0 = get(at(w.i - 1))!;
  const d = delta(p0, p1);
  const D = moveOf(frames[w.i]);
  const s = w.s;
  if (opts.ballistic) {
    // Free flight: a parabola up to the top of the jump and down from it.
    if (frames[w.i].air) return p1 - d * (1 - s) * (1 - s);
    if (frames[at(w.i - 1)].air) return p0 + d * s * s;
  }
  const s3 = s * s * s;
  const h1 = s - 6 * s3 + 8 * s3 * s - 3 * s3 * s * s;
  const h4 = -4 * s3 + 7 * s3 * s - 3 * s3 * s * s;
  return p0 + d * smooth(s) + through(w.i - 1) * D * h1 + through(w.i) * D * h4;
}

/** The body part a hand is holding (or on its way to), if any. */
export function gripOf(l: Limb): Grip | undefined {
  if (Array.isArray(l)) return undefined;
  return "from" in l ? l.grab : "to" in l ? l.to : undefined;
}

/** A keyframe's limb as joint angles, whatever way it was written. */
function asAngles(f: Keyframe, key: "a" | "b" | "l" | "m", view: Animation["view"]): { angles: [number, number]; plant: number } {
  const own = f.pose[key];
  if (Array.isArray(own)) return { angles: own, plant: 0 };
  const s = buildSkeleton(f.pose, view);
  const [root, mid, end, plant] = {
    a: [s.shoulderN, s.elbowN, s.wristN, s.plant[0]] as const,
    b: [s.shoulderF, s.elbowF, s.wristF, s.plant[1]] as const,
    l: [s.hipN, s.kneeN, s.ankleN, s.plant[2]] as const,
    m: [s.hipF, s.kneeF, s.ankleF, s.plant[3]] as const,
  }[key];
  // Front view: far limbs are written as mirror images.
  const sign = view === "front" && (key === "b" || key === "m") ? -1 : 1;
  return { angles: [sign * angleOf(root, mid), sign * angleOf(mid, end)], plant };
}

function sampleLimb(frames: Keyframe[], w: Where, key: "a" | "b" | "l" | "m", view: Animation["view"]): Limb {
  const n = frames.length;
  const limb = (i: number) => frames[((i % n) + n) % n].pose[key];
  const to = limb(w.i);
  if (w.s >= 1 || n === 1) return to;
  const from = limb(w.i - 1);
  if (Array.isArray(from) && Array.isArray(to)) {
    const arr = (i: number) => {
      const l = limb(i);
      return Array.isArray(l) ? l : undefined;
    };
    const upper = track(frames, w, (i) => arr(i)?.[0], { angle: true });
    const flex = track(frames, w, (i) => {
      const l = arr(i);
      return l && wrapDeg(l[0] - l[1]);
    });
    return [upper, upper - flex];
  }
  for (const kind of ["at", "rel"] as const) {
    const read = (l: Limb): Vec | undefined => (!isIk(l) ? undefined : kind === "at" ? ("at" in l ? l.at : undefined) : "rel" in l ? l.rel : undefined);
    if (!read(from) || !read(to)) continue;
    const p: Vec = [track(frames, w, (i) => read(limb(i))?.[0]), track(frames, w, (i) => read(limb(i))?.[1])];
    const fb = (from as IkSpec).bend;
    const tb = (to as IkSpec).bend;
    if (fb === tb) return kind === "at" ? { at: p, bend: tb } : { rel: p, bend: tb };
  }
  // Lifting off or landing: blend the joint angles of the two keyframes. (Aiming at the landing spot from
  // mid-air would straighten the knee and then snap it at contact.)
  const a = asAngles(frames[(w.i - 1 + n) % n], key, view);
  const b = asAngles(frames[w.i], key, view);
  return { from: a.angles, to: b.angles, k: smooth(w.s), plant: [a.plant, b.plant], grab: gripOf(to) ?? gripOf(from) };
}

/** Moves with hands on the floor, a wall or a bench keep the whole body in one piece. */
function overlapOf(anim: Animation): number {
  if (anim.overlap !== undefined) return anim.overlap;
  if (anim.props?.some((p) => p.kind === "mat")) return 0;
  return anim.frames.some((f) => [f.pose.a, f.pose.b].some((l) => !Array.isArray(l) && "at" in l)) ? 0 : 1;
}

/** The pose at time `ms` into the loop, and which keyframe's caption applies. */
export function poseAt(anim: Animation, ms: number): { pose: Pose; frame: number } {
  const frames = anim.frames;
  const w = locate(anim, ms);
  // Hips lead; the trunk, arms and head follow a few hundredths of a second later.
  const o = overlapOf(anim);
  const wT = o ? locate(anim, ms - 25 * o) : w;
  const wA = o ? locate(anim, ms - 55 * o) : w;
  const wH = o ? locate(anim, ms - 75 * o) : w;
  const P = (i: number) => frames[i].pose;
  const foot = (key: "fl" | "fm"): [number | undefined, number] => {
    const own = (i: number) => P(i)[key] ?? P(i).ft;
    const b = own(w.i);
    const a = own((w.i - 1 + frames.length) % frames.length);
    const k = smooth(w.s);
    if (a === undefined) return [b, b === undefined ? 0 : k];
    if (b === undefined) return [a, 1 - k];
    return [track(frames, w, own, { angle: true }), 1];
  };
  const [fl, wl] = foot("fl");
  const [fm, wm] = foot("fm");
  const pose: Pose = {
    hip: [track(frames, w, (i) => P(i).hip[0]), track(frames, w, (i) => P(i).hip[1], { ballistic: true })],
    t: track(frames, wT, (i) => P(i).t),
    h: track(frames, wH, (i) => P(i).h ?? 0),
    c: track(frames, wT, (i) => P(i).c ?? 0),
    a: sampleLimb(frames, wA, "a", anim.view),
    b: sampleLimb(frames, wA, "b", anim.view),
    l: sampleLimb(frames, w, "l", anim.view),
    m: sampleLimb(frames, w, "m", anim.view),
    fl,
    fm,
    fw: [wl, wm],
  };
  const defaults = CHANNEL_DEFAULTS[anim.view];
  for (const c of Object.keys(defaults) as Channel[]) {
    const when = c === "tw" ? wT : c === "za" || c === "zb" || c === "ea" || c === "eb" ? wA : c === "gz" ? wH : w;
    pose[c] = track(frames, when, (i) => P(i)[c] ?? defaults[c]);
  }
  // Caption: a keyframe without its own belongs to the step before it.
  let frame = w.i;
  for (let n = 0; n < frames.length && !frames[frame].label; n++) frame = (frame - 1 + frames.length) % frames.length;
  return { pose, frame };
}

/** Horizontal extent of the animation across all keyframes and props, used to centre it. */
export function extentX(anim: Animation): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  const steps = 24;
  const total = cycleLength(anim);
  for (let s = 0; s < steps; s++) {
    const sk = buildSkeleton(poseAt(anim, (total * s) / steps).pose, anim.view);
    for (const [name, p] of Object.entries(sk)) {
      if (name !== "plant" && Array.isArray(p)) {
        lo = Math.min(lo, p[0]);
        hi = Math.max(hi, p[0]);
      }
    }
    lo = Math.min(lo, sk.head[0] - SEG.head);
    hi = Math.max(hi, sk.head[0] + SEG.head);
  }
  for (const pr of anim.props ?? []) {
    if (pr.kind === "box" || pr.kind === "bench") {
      lo = Math.min(lo, pr.x);
      hi = Math.max(hi, pr.x + pr.w);
    } else if (pr.kind === "wall") {
      lo = Math.min(lo, pr.x - 3);
      hi = Math.max(hi, pr.x + 3);
    } else if (pr.kind === "bar") {
      lo = Math.min(lo, pr.x - 14);
      hi = Math.max(hi, pr.x + 14);
    }
  }
  return [lo, hi];
}

/** ViewBox used by every tutorial: one fixed scale so figures are comparable between exercises. */
export const VIEW = { w: 160, h: 138, ground: 126 } as const;
