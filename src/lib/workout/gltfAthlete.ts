/*
  Lets a rigged humanoid model (.glb) perform the exercises.

  The exercises are written once, for the bones of rig.ts. Each model bone is turned the way the
  matching rig bone turns, measured from the model's own resting pose (A-pose or T-pose), and the arms
  and legs are then solved again with the model's own lengths. Feet land where the exercise puts them.
  Arms bend as much as the exercise bends them; when the hands carry weight in front of it, a body with
  shorter arms leans until they reach.
*/
import { Box3, type BufferAttribute, Group, Matrix4, type Object3D, Quaternion, SkinnedMesh, TextureLoader, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { Character } from "./render";
import { ARM, boneFrame, LEG, type RigPose, SCALE, type Side, SOLE, solveLimb3D } from "./rig";

const LIMB = ["upper", "fore", "hand", "thigh", "shin", "foot"] as const;
type LimbBone = (typeof LIMB)[number];

/** Bone names by common rig: Mixamo, Unreal, Character Creator, Blender (Rigify), VRM, 3ds Max (Biped). */
const LIMB_NAMES: Record<LimbBone | "toes", RegExp> = {
  upper: /^(arm|upperarm|uparm)$/,
  fore: /^(forearm|lowerarm|loarm)$/,
  hand: /^(hand|wrist)$/,
  thigh: /^(upleg|upperleg|thigh)$/,
  shin: /^(leg|lowerleg|calf|shin)$/,
  foot: /^(foot|ankle)$/,
  toes: /^(toebase|toes?0?|ball)$/,
};
const FINGER = /(index|middle|mid|ring|pinky|little|^finger[1-4])/; // Biped calls the thumb finger0

/** "mixamorig:LeftForeArm", "forearm_l", "CC_Base_L_Forearm" → { side: "L", part: "forearm" }. */
export function readBoneName(name: string): { side: Side | null; part: string } {
  let s = name.replace(/^.*:/, "").replace(/^(mixamorig\d*|CC_Base_|DEF-|J_Bip_|Bip0*1_?|ORG-)/i, "");
  let side: Side | null = null;
  const long = /left|right/i.exec(s);
  if (long) {
    side = long[0].toLowerCase() === "left" ? "L" : "R";
    s = s.replace(long[0], "");
  } else {
    const short = /(^|[_.\-\s])([lr])(?=$|[_.\-\s])/i.exec(s);
    if (short) {
      side = short[2].toUpperCase() as Side;
      s = s.replace(short[0], "");
    }
  }
  return { side, part: s.replace(/^C_/i, "").replace(/[_.\-\s]/g, "").toLowerCase() };
}

/** Loads a model file and returns a maker of performers (one per canvas; they share the file's data). */
export async function loadGltf(url: string): Promise<(character: Character) => GltfAthlete> {
  const loader = new GLTFLoader();
  // Load textures as images: the site's security policy allows those, but not fetching blob: addresses.
  loader.register((parser) => {
    parser.textureLoader = new TextureLoader(parser.options.manager);
    return { name: "image-textures" };
  });
  const { scene } = await loader.loadAsync(url);
  new GltfAthlete("female", scene); // fails here, not on screen, if bones are missing
  return (character) => new GltfAthlete(character, scene);
}

interface Mapped {
  bone: Object3D;
  /** Turns a rig bone's rotation into this bone's rotation. */
  fix: Quaternion;
}

const UP = new Vector3(0, 1, 0);
const SIDEWAYS = new Vector3(0, 0, 1);
/** Lowest the middle of the head may be brought by leaning (rig units). */
const HEAD_ROOM = 6.5;
/** Lowest the shoulders may be brought above the hands: half the depth of a chest (rig units). */
const CHEST_ROOM = 7.5;
/** 0 below `a`, 1 above `b`, smooth in between. */
const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The point the body leans about: the feet when the legs are straight, the knees when kneeling tall, else the hips. */
function leanPoint({ bones, joints }: RigPose): Vector3 {
  const hip = joints.hipR.clone().add(joints.hipL).multiplyScalar(0.5);
  const up = UP.clone().applyQuaternion(bones.pelvis.rot);
  const shift = new Vector3();
  let sum = 0;
  for (const s of ["R", "L"] as const) {
    const [h, k, a, b] = [joints[`hip${s}`], joints[`knee${s}`], joints[`ankle${s}`], joints[`ball${s}`]];
    const thigh = h.clone().sub(k).normalize();
    const kneeling = 1 - smooth(5, 9, k.y);
    const straight = (1 - smooth(0.4, 1.4, thigh.angleTo(k.clone().sub(a)))) * (1 - smooth(5, 12, b.y));
    const tall = 1 - smooth(0.35, 1.2, thigh.angleTo(up));
    const w = straight + (tall - straight) * kneeling;
    shift.addScaledVector(b.clone().lerp(k, kneeling).sub(hip), w);
    sum += w;
  }
  return hip.addScaledVector(shift, 1 / Math.max(1, sum));
}

export class GltfAthlete {
  readonly group = new Group();
  private readonly root: Object3D;
  private readonly hips: Mapped;
  private readonly spine: Mapped[];
  private readonly neck?: Mapped;
  private readonly head: Mapped;
  private readonly limbs = {} as Record<`${LimbBone}${Side}`, Mapped>;
  private readonly toes: Partial<Record<Side, Mapped>> = {};
  private readonly fingers: { bone: Object3D; side: Side; open: Quaternion; closed: Quaternion }[] = [];
  private readonly lengths = {} as Record<`${"arm" | "leg"}${Side}`, [number, number]>;
  /** From the hips bone to midway between the hip joints, in the hips bone's own frame. */
  private readonly hipOffset = new Vector3();
  private readonly ankle: number;
  /** From the head bone to the crown, in world units. */
  private readonly crown: number;

  constructor(
    readonly character: Character,
    scene: Object3D,
  ) {
    const root = (this.root = clone(scene));
    root.updateMatrixWorld(true);
    const found = new Map<string, Object3D>();
    const spine: Object3D[] = [];
    const fingers: { bone: Object3D; side: Side }[] = [];
    root.traverse((o) => {
      if (o instanceof SkinnedMesh) {
        o.castShadow = o.receiveShadow = true;
        o.frustumCulled = false;
      }
      if (!(o as { isBone?: boolean }).isBone) return;
      const { side, part } = readBoneName(o.name);
      const put = (k: string) => void (found.has(k) || found.set(k, o));
      if (side) {
        for (const [k, re] of Object.entries(LIMB_NAMES)) if (re.test(part)) put(k + side);
        if (FINGER.test(part) && !/toe|foot/.test(part)) fingers.push({ bone: o, side });
      } else if (/^(hips?|pelvis)$/.test(part)) put("hips");
      else if (/^(spine|chest|upperchest|waist)\d*$/.test(part)) spine.push(o);
      else if (/^neck(0?1|twist0?1)?$/.test(part)) put("neck");
      else if (part === "head") put("head");
    });
    const need = (k: string) => {
      const b = found.get(k);
      if (!b) throw new Error(`The model has no bone for "${k}"`);
      return b;
    };
    const hips = need("hips");
    const at = (o: Object3D) => o.getWorldPosition(new Vector3());

    // Turn the model to face +x and give it the rig's leg length.
    const across = at(need("thighR")).sub(at(need("thighL"))).setY(0).normalize();
    const turn = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(UP, across), UP, across)).invert();
    const span = (a: string, b: string) => at(need(a)).distanceTo(at(need(b)));
    const scale = ((LEG.thigh + LEG.shin) * SCALE) / (span("thighR", "shinR") + span("shinR", "footR"));
    this.group.quaternion.copy(turn);
    this.group.scale.setScalar(scale);
    this.group.add(root);
    this.group.updateMatrixWorld(true);
    const size = new Box3().setFromObject(root, true);
    if (size.isEmpty()) throw new Error("The model has no visible body");
    this.group.position.y = -size.min.y;
    this.crown = size.max.y - at(need("head")).y;
    this.group.updateMatrixWorld(true);

    const map = (bone: Object3D, rest: Quaternion): Mapped => ({ bone, fix: rest.invert().multiply(bone.getWorldQuaternion(new Quaternion())) });
    const forward = new Vector3(1, 0, 0);
    this.hips = map(hips, new Quaternion());
    this.spine = spine.map((b) => map(b, new Quaternion()));
    const neck = found.get("neck");
    if (neck) this.neck = map(neck, new Quaternion());
    this.head = map(need("head"), new Quaternion());
    for (const s of ["R", "L"] as const) {
      const [up, fo, ha, th, sh, ft] = LIMB.map((k) => need(k + s));
      const along = (a: Object3D, b: Object3D) => at(b).sub(at(a));
      this.lengths[`arm${s}`] = [along(up, fo).length(), along(fo, ha).length()];
      this.lengths[`leg${s}`] = [along(th, sh).length(), along(sh, ft).length()];
      this.limbs[`upper${s}`] = map(up, boneFrame(along(fo, up), forward));
      this.limbs[`fore${s}`] = map(fo, boneFrame(along(ha, fo), forward));
      this.limbs[`hand${s}`] = map(ha, boneFrame(along(fo, ha), forward));
      this.limbs[`thigh${s}`] = map(th, boneFrame(along(sh, th), forward));
      this.limbs[`shin${s}`] = map(sh, boneFrame(along(ft, sh), forward));
      const toe = found.get(`toes${s}`);
      const ahead = toe ? along(ft, toe).setY(0) : forward;
      this.limbs[`foot${s}`] = map(ft, boneFrame(UP, ahead));
      if (toe) this.toes[s] = map(toe, boneFrame(UP, ahead));
    }
    this.hipOffset.copy(at(need("thighR"))).add(at(need("thighL"))).multiplyScalar(0.5).sub(at(hips)).applyQuaternion(this.hips.bone.getWorldQuaternion(new Quaternion()).invert());
    this.ankle = (at(need("footR")).y + at(need("footL")).y) / 2;

    // A thin sample of the skin that follows the trunk, to lay the body down on it.
    const trunk = new Set<Object3D>([hips, ...spine]);
    root.traverse((o) => {
      if (!(o instanceof SkinnedMesh)) return;
      const { skinIndex, skinWeight } = o.geometry.attributes;
      const at: number[] = [];
      for (let i = 0; i < skinIndex.count; i += 7) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (trunk.has(o.skeleton.bones[skinIndex.getComponent(i, k)])) w += skinWeight.getComponent(i, k);
        if (w > 0.8) at.push(i);
      }
      const step = Math.ceil(at.length / 160);
      this.skin.push({ mesh: o, at: at.filter((_, i) => i % step === 0) });
    });

    // Closing a hand bends each finger joint about the axis that points to the thumb.
    for (const { bone, side } of fingers) {
      const hand = this.limbs[`hand${side}`];
      const axis = forward.clone().applyQuaternion(boneFrame(at(hand.bone).sub(at(this.limbs[`fore${side}`].bone)), forward));
      axis.applyQuaternion(bone.getWorldQuaternion(new Quaternion()).invert());
      const bend = new Quaternion().setFromAxisAngle(axis, (side === "R" ? 1 : -1) * 1.15);
      this.fingers.push({ bone, side, open: bone.quaternion.clone(), closed: bone.quaternion.clone().multiply(bend) });
    }
  }

  grip(right: boolean, left: boolean) {
    for (const f of this.fingers) f.bone.quaternion.copy((f.side === "R" ? right : left) ? f.closed : f.open);
  }

  private readonly skin: { mesh: SkinnedMesh; at: number[] }[] = [];
  private readonly q = new Quaternion();
  private readonly parent = new Quaternion();

  /** Gives a bone a rotation in the scene, whatever its parents do. */
  private turn({ bone, fix }: Mapped, rig: Quaternion) {
    this.q.copy(rig).multiply(fix);
    if (bone.parent) this.q.premultiply(bone.parent.getWorldQuaternion(this.parent).invert());
    bone.quaternion.copy(this.q);
    bone.updateMatrixWorld(true);
  }

  /** The top of the head, in world units. */
  top(): Vector3 {
    const up = UP.clone().applyQuaternion(this.head.bone.getWorldQuaternion(new Quaternion()).multiply(this.head.fix.clone().invert()));
    return this.head.bone.getWorldPosition(new Vector3()).addScaledVector(up, this.crown);
  }

  private trunk({ bones }: RigPose, lift: Vector3, lean: Quaternion, about: Vector3, front = 1) {
    const tilt = (q: Quaternion) => lean.clone().multiply(q);
    this.turn(this.hips, tilt(bones.pelvis.rot));
    const hips = this.hips.bone;
    const target = bones.pelvis.pos.clone().sub(about).applyQuaternion(lean).add(about).multiplyScalar(SCALE).add(lift);
    target.sub(this.hipOffset.clone().applyQuaternion(hips.getWorldQuaternion(new Quaternion())));
    if (hips.parent) hips.parent.worldToLocal(target);
    hips.position.copy(target);
    hips.updateMatrixWorld(true);
    this.spine.forEach((b, i) => {
      const t = this.spine.length > 1 ? i / (this.spine.length - 1) : 1;
      this.turn(b, tilt(bones.lumbar.rot.clone().slerp(bones.chest.rot, t)));
    });
    if (this.neck) this.turn(this.neck, tilt(bones.neck.rot));
    this.turn(this.head, bones.head.rot.clone().slerp(tilt(bones.head.rot), front)); // sitting, the eyes stay level
    this.group.updateMatrixWorld(true);
  }

  /**
   * How far to lean so that each arm bearing weight is as stretched, for its length, as the exercise has it.
   * `front` is 1 when the body is tipped towards its hands; one sitting between them (a dip) only leans if it can't reach.
   */
  private lean(rig: RigPose, about: Vector3, front: number): number {
    const arms = (["R", "L"] as const).map((s) => {
      const hand = rig.bones[`hand${s}`].pos;
      return {
        from: this.limbs[`upper${s}`].bone.getWorldPosition(new Vector3()).divideScalar(SCALE).sub(about),
        hand: hand.clone().sub(about),
        want: hand.distanceTo(rig.bones[`upper${s}`].pos) * this.armRatio(s),
        most: this.armRatio(s) * (ARM.upper + ARM.fore) * 0.96,
        w: rig.hold[s],
      };
    });
    let angle = 0;
    for (let i = 0; i < 5; i++) {
      let [push, pull] = [0, 60]; // the constant keeps the lean small where it would hardly help
      for (const { from, hand, want, most, w } of arms) {
        const p = from.clone().applyAxisAngle(SIDEWAYS, angle);
        const d = p.clone().sub(hand);
        const len = d.length() || 1;
        const slope = d.dot(new Vector3().crossVectors(SIDEWAYS, p)) / len;
        const need = Math.min(len, most);
        push += w * slope * (need + (want - need) * front - len);
        pull += w * slope * slope;
      }
      angle = Math.min(0.6, Math.max(-0.6, angle + push / pull));
    }
    // Never so far that the head goes into the floor, or the chest into what the hands press on.
    const keep = [{ p: this.head.bone.getWorldPosition(new Vector3()).add(this.top()).divideScalar(2 * SCALE).sub(about), least: HEAD_ROOM - about.y }];
    if (rig.press === "floor") for (const { from, hand, w } of arms) if (w > 0) keep.push({ p: from, least: hand.y + CHEST_ROOM * w - 20 * (1 - w) });
    const clear = (a: number) => keep.every(({ p, least }) => p.clone().applyAxisAngle(SIDEWAYS, a).y >= Math.min(least, p.y) - 1e-6);
    if (!clear(angle)) {
      let [ok, bad] = [0, angle];
      for (let i = 0; i < 12; i++) {
        const mid = (ok + bad) / 2;
        if (clear(mid)) ok = mid;
        else bad = mid;
      }
      angle = ok;
    }
    return angle;
  }

  /** Height of the lowest point of the trunk's skin. */
  private lowest(): number {
    const v = new Vector3();
    let low = Infinity;
    for (const { mesh, at } of this.skin)
      for (const i of at) {
        v.fromBufferAttribute(mesh.geometry.attributes.position as BufferAttribute, i);
        mesh.applyBoneTransform(i, v);
        low = Math.min(low, v.applyMatrix4(mesh.matrixWorld).y);
      }
    return low;
  }

  private armRatio(s: Side) {
    const [a, b] = this.lengths[`arm${s}`];
    return (a + b) / SCALE / (ARM.upper + ARM.fore);
  }

  pose(rig: RigPose): RigPose {
    const { bones, joints, hold, press } = rig;
    const place = (v: Vector3) => v.clone().multiplyScalar(SCALE);

    // Trunk.
    const lift0 = this.ankle - SOLE * SCALE;
    const lift = new Vector3(0, lift0, 0);
    // Kneeling on a bench, the hip stays over the knee and only the trunk tips.
    const about = press === "bench" ? bones.pelvis.pos.clone() : leanPoint(rig);
    this.trunk(rig, lift, new Quaternion(), about);
    const legs = { R: lift.clone(), L: lift.clone() };
    let lying = 0;
    if (press === "bar") {
      // The hands stay on the bar, so a body with shorter or longer arms hangs higher or lower.
      const s = hold.R >= hold.L ? "R" : "L";
      const from = this.limbs[`upper${s}`].bone.getWorldPosition(new Vector3()).divideScalar(SCALE);
      const d = bones[`hand${s}`].pos.clone().sub(from);
      const want = bones[`hand${s}`].pos.distanceTo(bones[`upper${s}`].pos) * this.armRatio(s);
      const up = Math.sqrt(Math.max(0, want * want - d.x * d.x - d.z * d.z)) * Math.sign(bones[`hand${s}`].pos.y - bones[`upper${s}`].pos.y || 1);
      lift.y += (d.y - up) * SCALE;
      legs.R.y = legs.L.y = lift.y;
      this.trunk(rig, lift, new Quaternion(), about);
    } else {
      // Lying down: this body's own back or front rests on the mat, whatever its build.
      lying = 1 - smooth(8.7, 11, bones.pelvis.pos.y);
      if (lying > 0 && this.skin.some((k) => k.at.length > 0)) {
        const drop = (0.3 * SCALE - this.lowest()) * lying;
        lift.y += drop;
        for (const s of ["R", "L"] as const) legs[s].y += drop * smooth(4, 9, bones[`foot${s}`].pos.y);
        this.trunk(rig, lift, new Quaternion(), about);
      }
    }
    if (press && press !== "bar" && hold.R + hold.L > 0) {
      const front = press === "wall" ? 1 : smooth(0.15, 0.5, -new Vector3(1, 0, 0).applyQuaternion(bones.chest.rot).y);
      this.trunk(rig, lift, new Quaternion().setFromAxisAngle(SIDEWAYS, this.lean(rig, about, front) * (1 - lying)), about, front);
    }

    // Limbs: aim for the rig's hands and feet with this body's own lengths.
    const out = { ...bones };
    for (const s of ["R", "L"] as const) {
      for (const [kind, a, b, end] of [
        ["leg", "thigh", "shin", "foot"],
        ["arm", "upper", "fore", "hand"],
      ] as const) {
        const [ra, rb] = [bones[`${a}${s}`], bones[`${b}${s}`]];
        const from = this.limbs[`${a}${s}`].bone.getWorldPosition(new Vector3());
        const goal = place(bones[`${end}${s}`].pos);
        if (kind === "leg") {
          // The lift makes room for this body's heel; a foot lying on its top has no heel under it.
          const sole = UP.clone().applyQuaternion(bones[`foot${s}`].rot).y;
          goal.add(legs[s]);
          if (sole < 0) goal.y += lift0 * sole * (1 - smooth(4, 9, bones[`foot${s}`].pos.y));
        }
        else {
          // A free arm keeps the exercise's bend; a held hand stays put, or slides closer along the surface if it can't reach.
          const free = place(bones[`hand${s}`].pos.clone().sub(ra.pos)).multiplyScalar(this.armRatio(s)).add(from);
          if (press && press !== "bar") {
            const d = goal.clone().sub(from);
            const off = press === "wall" ? new Vector3(d.x, 0, 0) : new Vector3(0, d.y, 0);
            const along = d.clone().sub(off);
            const reach = (this.lengths[`arm${s}`][0] + this.lengths[`arm${s}`][1]) * 0.985;
            const room = Math.sqrt(Math.max(0, reach * reach - off.lengthSq()));
            if (along.length() > room) goal.copy(from).add(off).add(along.setLength(room));
          }
          goal.copy(free.lerp(goal, hold[s]));
        }
        // The joint bends the same way as the rig's.
        const chord = bones[`${end}${s}`].pos.clone().sub(ra.pos).normalize();
        const knee = rb.pos.clone().sub(ra.pos);
        const pole = knee.addScaledVector(chord, -knee.dot(chord));
        if (pole.lengthSq() < 1e-4) pole.set(kind === "leg" ? 1 : -1, 0, 0).applyQuaternion(ra.rot);
        const [l1, l2] = this.lengths[`${kind}${s}`];
        const k = 1 / SCALE; // solved in rig units, where the soft stretch limit is defined
        const limb = solveLimb3D(from.clone().multiplyScalar(k), goal.multiplyScalar(k), l1 * k, l2 * k, pole);
        const swing = (o: Vector3, n: Vector3, q: Quaternion) => new Quaternion().setFromUnitVectors(o.clone().normalize(), n.clone().normalize()).multiply(q);
        this.turn(this.limbs[`${a}${s}`], swing(rb.pos.clone().sub(ra.pos), limb.mid.clone().sub(from.multiplyScalar(k)), ra.rot));
        this.turn(this.limbs[`${b}${s}`], swing(bones[`${end}${s}`].pos.clone().sub(rb.pos), limb.end.clone().sub(limb.mid), rb.rot));
        this.turn(this.limbs[`${end}${s}`], bones[`${end}${s}`].rot);
        if (kind === "arm") out[`hand${s}`] = { pos: this.limbs[`hand${s}`].bone.getWorldPosition(new Vector3()).multiplyScalar(k), rot: bones[`hand${s}`].rot };
      }
      const toe = this.toes[s];
      if (toe) this.turn(toe, bones[`toes${s}`].rot);
    }
    return { ...rig, bones: out, joints };
  }

  /** Geometry, materials and textures belong to the loaded file and are shared between canvases. */
  dispose() {
    this.root.traverse((o) => {
      if (o instanceof SkinnedMesh) o.skeleton.dispose();
    });
  }
}

