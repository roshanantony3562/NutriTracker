/*
  Turns a sampled pose (figure.ts) into the 3D athlete's bones (pure maths, no DOM or WebGL).

  Axes: x = the way the athlete faces, y = up, z = the athlete's right. One world unit is
  about 1.8 cm on a 175 cm athlete; model3d.ts applies SCALE when it draws.
  - Side-view exercises: the keyframes' x/y are the body's x/y; the near limbs are the right ones.
  - Front-view exercises: the keyframes' x runs across the body; the near limbs are the left ones.
  Limbs are solved again in 3D with their real lengths, so knees and elbows bend in believable
  planes, planted hands and feet stay put, and the trunk can shift, turn and tilt above them.
*/
import { Matrix4, Quaternion, Vector3 } from "three";
import { type Animation, angleOf, buildSkeleton, CHANNEL_DEFAULTS, dir, gripOf, type Pose, SEG, type Skeleton, type Vec } from "./figure";
import type { Character } from "./render";

export const SCALE = 0.05;

/** Half-distances across the body. */
export const BODY3D = {
  female: { hip: 4.7, shoulder: 8.0 },
  male: { hip: 4.7, shoulder: 9.4 },
} as const;

export const ARM = { upper: SEG.upper, fore: SEG.fore };
export const LEG = { thigh: SEG.thigh, shin: SEG.shin };
export const NECK = 4.0;
/** The middle of a closed hand's grip, from the wrist: along the fingers, and out of the palm (+z right hand, -z left). */
export const gripOffset = (s: "R" | "L", c: Character) => new Vector3(0, 4, s === "R" ? 1.5 : -1.5).multiplyScalar(c === "female" ? 0.9 : 1.05);
/** Foot, from the ankle: the ball of the foot (forwards, down) and the thickness under the ankle. */
export const BALL: Vec = [6.4, -2];
export const SOLE = 3;

const SIDE_BONES = ["shoulder", "upper", "elbow", "fore", "hand", "hip", "thigh", "knee", "shin", "foot", "toes"] as const;
export type SideBone = (typeof SIDE_BONES)[number];
export type Side = "R" | "L";
export type BoneName = "pelvis" | "lumbar" | "chest" | "neck" | "head" | "tail" | `${SideBone}${Side}`;
export const BONES: readonly BoneName[] = [
  "pelvis",
  "lumbar",
  "chest",
  "neck",
  "head",
  "tail",
  ...SIDE_BONES.flatMap((b) => [`${b}R`, `${b}L`] as BoneName[]),
];

export interface Bone {
  pos: Vector3;
  rot: Quaternion;
}
export interface RigPose {
  bones: Record<BoneName, Bone>;
  /** Joint positions, for tests, props and the ponytail. */
  joints: Record<`${"shoulder" | "elbow" | "wrist" | "hip" | "knee" | "ankle" | "ball"}${Side}`, Vector3>;
  /** How firmly each hand is held in place (0 free, 1 fixed), and what it presses on, if anything. */
  hold: Record<Side, number>;
  press?: "floor" | "wall" | "bench" | "bar";
}

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const UP = V(0, 1, 0);
const D2R = Math.PI / 180;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const sstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const basis = new Matrix4();
/** Rotation whose y axis is `y` and whose x axis is as close to `hint` as possible. */
export function boneFrame(y: Vector3, hint: Vector3): Quaternion {
  const yy = y.clone().normalize();
  const xx = hint.clone().addScaledVector(yy, -hint.dot(yy));
  if (xx.lengthSq() < 1e-8) xx.set(yy.y, -yy.x, 0.001);
  xx.normalize();
  return new Quaternion().setFromRotationMatrix(basis.makeBasis(xx, yy, new Vector3().crossVectors(xx, yy)));
}

/** The last stretch of a limb (world units) over which it straightens gradually. */
const SOFT = 0.9;

/** Two-bone limb: from `root` to `target`, bending towards `pole`. */
export function solveLimb3D(root: Vector3, target: Vector3, l1: number, l2: number, pole: Vector3) {
  const d = target.clone().sub(root);
  let len = d.length();
  const u = len > 1e-6 ? d.multiplyScalar(1 / len) : V(0, -1, 0);
  len = Math.max(len, Math.abs(l1 - l2) + 0.5);
  // Ease into full stretch: without this a knee snaps straight in a single frame.
  const full = l1 + l2 - 0.02;
  if (len > full - SOFT) len = full - SOFT * Math.exp(-(len - (full - SOFT)) / SOFT);
  const a = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const p = pole.clone().addScaledVector(u, -pole.dot(u));
  if (p.lengthSq() < 1e-8) p.set(-u.y, u.x, 0);
  p.normalize();
  return { mid: root.clone().addScaledVector(u, a).addScaledVector(p, h), end: root.clone().addScaledVector(u, len), pole: p };
}

export interface RigOptions {
  view: "side" | "front";
  character: Character;
  /** World x of the keyframes placed at the origin. */
  cx?: number;
  hands?: Animation["hands"];
  props?: Animation["props"];
  armCircles?: boolean;
  /** Which way the ponytail is being dragged by the head's movement (world units). */
  drag?: Vector3;
}

export function solveRig(pose: Pose, o: RigOptions): RigPose {
  const side = o.view === "side";
  const cx = o.cx ?? 0;
  const B = BODY3D[o.character];
  const ch = { ...CHANNEL_DEFAULTS[o.view], ...Object.fromEntries(Object.entries(pose).filter(([k, v]) => k in CHANNEL_DEFAULTS.side && v !== undefined)) } as Record<keyof typeof CHANNEL_DEFAULTS.side, number>;
  const sk: Skeleton = buildSkeleton(pose, o.view);

  /** 2D direction → 3D; 2D point → 3D with an out-of-plane coordinate. */
  const D = (v: Vec) => (side ? V(v[0], v[1], 0) : V(0, v[1], -v[0]));
  const P = (p: Vec, out = 0) => (side ? V(p[0] - cx, p[1], out) : V(out, p[1], -(p[0] - cx)));
  const nearSign = side ? 1 : -1; // z of the near side
  const near = V(0, 0, nearSign);

  /* ----- trunk ----- */
  const spine2 = (t: number): Vec => {
    const [a, b, c] = [(1 - t) * (1 - t), 2 * (1 - t) * t, t * t];
    return [a * sk.hip[0] + b * sk.spineCtrl[0] + c * sk.neck[0], a * sk.hip[1] + b * sk.spineCtrl[1] + c * sk.neck[1]];
  };
  const spineAt = (t: number) => P(spine2(t)).addScaledVector(near, ch.sw * (1 - 0.6 * t));
  const spineUp = (t: number) => {
    const e = 0.02;
    return spineAt(Math.min(1, t + e)).sub(spineAt(Math.max(0, t - e))).normalize();
  };
  const trunkFrame = (t: number, yaw: number, roll: number): Quaternion => {
    const u = spineUp(t);
    const f = side ? V(u.y, -u.x, 0) : V(1, 0, 0);
    // "Near side forward" is a turn about the spine; "near side up" a tilt about the chest's forward axis.
    const turn = new Quaternion().setFromAxisAngle(u, yaw * D2R * nearSign);
    const tilt = new Quaternion().setFromAxisAngle(f.clone().normalize(), -roll * D2R * nearSign);
    return turn.multiply(tilt).multiply(boneFrame(u, f));
  };
  const pelvisQ = trunkFrame(0.06, ch.pw, ch.rl);
  const lumbarQ = trunkFrame(0.38, ch.pw * 0.5 + ch.tw * 0.45, ch.rl * 0.3);
  const chestQ = trunkFrame(0.74, ch.tw, -ch.rl * 0.35);
  const hipC = spineAt(0);
  const chestC = spineAt(0.5);

  /* ----- legs ----- */
  const joints = {} as RigPose["joints"];
  const bones = {} as RigPose["bones"];
  const S = (isNear: boolean): Side => (isNear === side ? "R" : "L");
  const ground = (x: number, y: number) => {
    let g = 0;
    if (side) for (const p of o.props ?? []) if (p.kind === "box" && x > p.x - 2 && x < p.x + p.w + 2 && y > p.h) g = Math.max(g, p.h);
    return g;
  };
  for (const isNear of [true, false]) {
    const s = S(isNear);
    const out = isNear ? near.clone() : near.clone().negate(); // outwards on this side
    const [a2, toe2, plant, zoff, kout] = isNear
      ? ([sk.ankleN, sk.toeN, sk.plant[2], ch.zl, ch.kl] as const)
      : ([sk.ankleF, sk.toeF, sk.plant[3], ch.zm, ch.km] as const);
    const h2 = isNear ? sk.hipN : sk.hipF;
    const hip = hipC.clone().add(out.clone().multiplyScalar(B.hip).applyQuaternion(pelvisQ));
    // Where the ankle would be: carried by the hip, or fixed in the world.
    const lateral = side ? out.clone().multiplyScalar(zoff) : V(zoff, 0, 0);
    const free = hip.clone().add(D([a2[0] - h2[0], a2[1] - h2[1]])).add(lateral);
    const fixed = side ? P(a2).addScaledVector(out, B.hip).add(lateral) : P(a2).add(lateral);
    const target = free.lerp(fixed, plant);
    const chord = angleOf(h2, a2);
    const kneeFwd = side ? D(dir(chord + 90)) : V(1, 0, 0);
    const pole = kneeFwd.multiplyScalar(Math.cos(kout * D2R)).addScaledVector(out, Math.sin(kout * D2R));
    const leg = solveLimb3D(hip, target, LEG.thigh, LEG.shin, pole);

    // Foot: pitch from the keyframes, toes turned out slightly (more when the knees point out).
    const turn = (side ? Math.max(5, kout * 0.7) : kout * 0.85) * D2R;
    const ahead = V(Math.cos(turn), 0, 0).addScaledVector(out, Math.sin(turn));
    let pitch: number;
    if (side) pitch = angleOf(a2, toe2);
    else {
      const own = isNear ? (pose.fl ?? pose.ft) : (pose.fm ?? pose.ft);
      const lift = sstep(3.2, 10, leg.end.y);
      const auto = 90 - 42 * lift;
      pitch = own === undefined ? auto : auto + (own - auto) * (pose.fw?.[isNear ? 0 : 1] ?? 1);
    }
    const pd = dir(pitch);
    const footFwd = ahead.clone().multiplyScalar(pd[0]).addScaledVector(UP, pd[1]);
    const pu = dir(pitch + 90);
    const footUp = ahead.clone().multiplyScalar(pu[0]).addScaledVector(UP, pu[1]);
    const ball = leg.end.clone().addScaledVector(footFwd, BALL[0]).addScaledVector(footUp, BALL[1]);
    // Heel up with the ball still on the floor: the toes bend and stay flat.
    const g = ground(leg.end.x + cx, leg.end.y);
    const rolled = pitch < 90 ? (1 - sstep(1.1, 10, ball.y - g)) * sstep(-60, -20, pitch) : 0;
    const toePitch = pitch + (90 - pitch) * rolled * 0.94;
    const td = dir(toePitch);
    const tu = dir(toePitch + 90);
    const toeFwd = ahead.clone().multiplyScalar(td[0]).addScaledVector(UP, td[1]);
    const toeUp = ahead.clone().multiplyScalar(tu[0]).addScaledVector(UP, tu[1]);

    const thighDir = leg.mid.clone().sub(hip);
    const shinDir = leg.end.clone().sub(leg.mid);
    const thighQ = boneFrame(thighDir.clone().negate(), leg.pole);
    const shinQ = boneFrame(shinDir.clone().negate(), leg.pole);
    bones[`thigh${s}`] = { pos: hip, rot: thighQ };
    bones[`shin${s}`] = { pos: leg.mid, rot: shinQ };
    bones[`knee${s}`] = { pos: leg.mid, rot: thighQ.clone().slerp(shinQ, 0.5) };
    bones[`hip${s}`] = { pos: hip, rot: pelvisQ.clone().slerp(thighQ, 0.5) };
    bones[`foot${s}`] = { pos: leg.end, rot: boneFrame(footUp, footFwd) };
    bones[`toes${s}`] = { pos: ball, rot: boneFrame(toeUp, toeFwd) };
    joints[`hip${s}`] = hip;
    joints[`knee${s}`] = leg.mid;
    joints[`ankle${s}`] = leg.end;
    joints[`ball${s}`] = ball;
  }

  /* ----- arms ----- */
  const hold = { R: 0, L: 0 };
  const chestTurn = chestQ; // trunk frames have x = forwards, y = up: upright is the identity
  const collar = spineAt(0.89);
  for (const isNear of [true, false]) {
    const s = S(isNear);
    const out = isNear ? near.clone() : near.clone().negate();
    const [s2, e2, w2, plant, zoff, flare] = isNear
      ? ([sk.shoulderN, sk.elbowN, sk.wristN, sk.plant[0], ch.za, ch.ea] as const)
      : ([sk.shoulderF, sk.elbowF, sk.wristF, sk.plant[1], ch.zb, ch.eb] as const);
    const limb = isNear ? pose.a : pose.b;
    const rel: Vec = [w2[0] - s2[0], w2[1] - s2[1]];
    const len = Math.hypot(rel[0], rel[1]) || 1;
    const chord = angleOf(s2, w2);
    // The shoulder blade travels with the arm: up as it goes overhead, forwards as it reaches.
    const chestUp = UP.clone().applyQuaternion(chestTurn);
    const reach = D([rel[0] / len, rel[1] / len]);
    const raised = sstep(-0.1, 1, reach.dot(chestUp));
    const forward = clamp01(reach.dot(V(1, 0, 0).applyQuaternion(chestTurn))) * (1 - plant * 0.4);
    const shoulder = collar
      .clone()
      .add(out.clone().multiplyScalar(B.shoulder - raised * 0.7).applyQuaternion(chestTurn))
      .addScaledVector(chestUp, raised * 2.4)
      .add(V(1, 0, 0).applyQuaternion(chestTurn).multiplyScalar(forward * 1.1));

    const lateral = side ? out.clone().multiplyScalar(zoff) : V(zoff, 0, 0);
    // A free arm keeps its reach when it moves out of the drawing plane.
    const flat = Math.sqrt(Math.max(1, len * len - zoff * zoff)) / len;
    const free = shoulder.clone().add(D([rel[0] * flat, rel[1] * flat])).add(lateral);
    let grasp: Quaternion | null = null;
    let fixed = side ? P(w2).addScaledVector(out, B.shoulder).add(lateral) : P(w2).add(lateral);
    // The wrist sits a palm's thickness off the surface it presses on.
    if (o.hands?.planted === "wall") fixed.x -= 1.1;
    else if (o.hands?.planted === "bar") {
      // Hanging, the fingers point up over the bar.
      grasp = boneFrame(UP, out.clone().multiplyScalar(o.hands.palm === "out" ? 1 : -1));
      fixed.sub(gripOffset(s, o.character).applyQuaternion(grasp));
    } else if (o.hands?.planted) fixed.y += 1.1;
    const grab = gripOf(limb);
    if (grab === "ankleN" || grab === "ankleF") {
      const leg = S(grab === "ankleN");
      const an = joints[`ankle${leg}`];
      fixed = an.clone().add(joints[`knee${leg}`].clone().sub(an).setLength(1.5));
    }
    const target = free.lerp(fixed, plant);

    let pole: Vector3;
    hold[s] = plant;
    if (side) pole = D(dir(chord - 90)).multiplyScalar(Math.cos(flare * D2R)).addScaledVector(out, Math.sin(flare * D2R));
    else {
      const k = ((e2[0] - s2[0]) * rel[0] + (e2[1] - s2[1]) * rel[1]) / (len * len);
      pole = o.hands?.elbowsDown ? UP.clone().negate().addScaledVector(out, 0.25) : D([e2[0] - s2[0] - rel[0] * k, e2[1] - s2[1] - rel[1] * k]).add(V(flare, 0, 0));
    }
    const arm = solveLimb3D(shoulder, target, ARM.upper, ARM.fore, pole);
    const upperDir = arm.mid.clone().sub(shoulder).normalize();
    const foreDir = arm.end.clone().sub(arm.mid).normalize();
    let upperQ = boneFrame(upperDir.clone().negate(), arm.pole.clone().negate());
    let foreQ = boneFrame(foreDir.clone().negate(), arm.pole.clone().negate());
    let capQ = chestQ.clone().slerp(upperQ, 0.5);
    if (o.armCircles) {
      // A full circle must not wind the shoulder up: measure every direction from "arm out to the side".
      const sideways = out.clone().applyQuaternion(chestTurn);
      const tee = boneFrame(sideways.clone().negate(), V(1, 0, 0).applyQuaternion(chestTurn));
      const swing = (d: Vector3) => new Quaternion().setFromUnitVectors(sideways, d).multiply(tee);
      upperQ = swing(upperDir);
      foreQ = swing(foreDir);
      capQ = swing(upperDir.clone().addScaledVector(sideways, 0.8).normalize());
    }

    // Hand: y = fingers, x = thumb.
    const palm = o.hands?.palm ?? "neutral";
    const thumb = palm === "neutral" ? V(1, 0, 0).applyQuaternion(foreQ) : out.clone().multiplyScalar(palm === "in" ? -1 : 1).applyQuaternion(chestTurn);
    const handQ = boneFrame(foreDir, thumb);
    if (grasp) handQ.slerp(grasp, sstep(0, 1, plant));
    else if (o.hands?.planted && plant > 0) {
      const flatQ = boneFrame(o.hands.planted === "wall" ? UP : V(1, 0, 0).addScaledVector(out, 0.12), out.clone().negate());
      handQ.slerp(flatQ, sstep(0, 1, plant));
    }
    bones[`upper${s}`] = { pos: shoulder, rot: upperQ };
    bones[`fore${s}`] = { pos: arm.mid, rot: foreQ };
    bones[`elbow${s}`] = { pos: arm.mid, rot: upperQ.clone().slerp(foreQ, 0.5) };
    bones[`shoulder${s}`] = { pos: shoulder, rot: capQ };
    bones[`hand${s}`] = { pos: arm.end, rot: handQ };
    joints[`shoulder${s}`] = shoulder;
    joints[`elbow${s}`] = arm.mid;
    joints[`wrist${s}`] = arm.end;
  }

  /* ----- neck, head, ponytail ----- */
  const neckC = spineAt(1);
  const chestU = spineUp(0.97);
  const tilt = dir(pose.t + (pose.h ?? 0));
  const headU = D(tilt).normalize().lerp(UP, ch.gz * sstep(-0.1, 0.5, D(tilt).y)).normalize();
  const neckU = chestU.clone().add(headU).normalize();
  const headF = side ? V(headU.y, -headU.x, 0) : V(1, 0, 0);
  const headPos = neckC.clone().addScaledVector(neckU, NECK);
  const headQ = new Quaternion().setFromAxisAngle(headU, (ch.tw * 0.25 + ch.ht) * D2R * nearSign).multiply(boneFrame(headU, headF));
  const neckQ = chestQ.clone().slerp(headQ, 0.5);
  const back = V(-1, 0, 0).applyQuaternion(headQ);
  const tailPos = headPos.clone().add(V(-4.6, 9.2, 0).applyQuaternion(headQ));
  // The ponytail hangs down, pushed off the head, and trails behind the head's movement.
  const hang = V(0, -1, 0).addScaledVector(back, 0.42);
  if (o.drag) hang.add(o.drag);
  const inward = -hang.dot(back);
  if (inward > -0.25) {
    hang.addScaledVector(back, inward + 0.25);
    // Face down, the head holds it up: it lies along the neck, or falls over the crown once the head hangs low.
    hang.addScaledVector(headU, clamp01(inward + 0.25) * Math.min(1, Math.max(-1, (-headU.y - 0.12) * 3)));
  }
  // Lying on the back: lay it along the floor beyond the head.
  const room = tailPos.y / 9;
  if (hang.y < 0 && room < 1) {
    hang.y *= Math.max(0, room - 0.15);
    hang.addScaledVector(headU, 0.8 * (1 - Math.max(0, room)));
  }
  // Built around the head's left-right axis, which the tail never lines up with.
  const across = V(0, 0, 1).applyQuaternion(headQ);
  const tailQ = boneFrame(hang.negate(), V().crossVectors(hang, across));

  bones.pelvis = { pos: hipC, rot: pelvisQ };
  bones.lumbar = { pos: spineAt(0.27), rot: lumbarQ };
  bones.chest = { pos: chestC, rot: chestQ };
  bones.neck = { pos: neckC, rot: neckQ };
  bones.head = { pos: headPos, rot: headQ };
  bones.tail = { pos: tailPos, rot: tailQ };
  // Forearms on the floor press on it too, though the hands are not flat.
  const propped = !o.hands?.planted && V(1, 0, 0).applyQuaternion(chestQ).y < -0.3 && Math.max(joints.elbowR.y, joints.elbowL.y) < 6;
  if (propped) hold.R = hold.L = 1;
  return { bones, joints, hold, press: o.hands?.planted ?? (propped ? "floor" : undefined) };
}

/** The pose the body is modelled in: arms and legs slightly apart so the skin separates cleanly. */
export const REST_ARM = 42;
export const REST_LEG = 12;
export function restRig(character: Character): RigPose {
  return solveRig(
    { hip: [0, 49], t: 180, a: [REST_ARM, REST_ARM], b: [REST_ARM, REST_ARM], l: [REST_LEG, REST_LEG], m: [REST_LEG, REST_LEG], za: 0, zb: 0, kl: 0, km: 0, gz: 0, ft: 90 },
    { view: "front", character },
  );
}
