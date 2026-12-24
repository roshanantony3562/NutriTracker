/*
  Lets a rigged humanoid model (.glb) perform the exercises.

  The exercises are written once, for the bones of rig.ts. Each model bone is turned the way the
  matching rig bone turns, measured from the model's own resting pose (A-pose or T-pose), and the arms
  and legs are then solved again with the model's own lengths so that hands and feet land where the
  exercise puts them.
*/
import { Box3, Group, Matrix4, type Object3D, Quaternion, SkinnedMesh, TextureLoader, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { Character } from "./render";
import { boneFrame, LEG, type RigPose, SCALE, type Side, SOLE, solveLimb3D } from "./rig";

const LIMB = ["upper", "fore", "hand", "thigh", "shin", "foot"] as const;
type LimbBone = (typeof LIMB)[number];

/** Bone names by common rig: Mixamo, Unreal, Character Creator, Blender (Rigify), VRM. */
const LIMB_NAMES: Record<LimbBone | "toes", RegExp> = {
  upper: /^(arm|upperarm|uparm)$/,
  fore: /^(forearm|lowerarm|loarm)$/,
  hand: /^(hand|wrist)$/,
  thigh: /^(upleg|upperleg|thigh)$/,
  shin: /^(leg|lowerleg|calf|shin)$/,
  foot: /^(foot|ankle)$/,
  toes: /^(toebase|toes?|ball)$/,
};
const FINGER = /(index|middle|mid|ring|pinky|little)/;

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

export class GltfAthlete {
  readonly group = new Group();
  private readonly root: Object3D;
  private readonly hips: Mapped;
  private readonly spine: Mapped[];
  private readonly neck?: Mapped;
  private readonly head: Mapped;
  private readonly limbs = {} as Record<`${LimbBone}${Side}`, Mapped>;
  private readonly toes: Partial<Record<Side, Mapped>> = {};
  private readonly fingers: { bone: Object3D; open: Quaternion; closed: Quaternion }[] = [];
  private readonly lengths = {} as Record<`${"arm" | "leg"}${Side}`, [number, number]>;
  /** From the hips bone to midway between the hip joints, in the hips bone's own frame. */
  private readonly hipOffset = new Vector3();
  private readonly ankle: number;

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

    // Closing a hand bends each finger joint about the axis that points to the thumb.
    for (const { bone, side } of fingers) {
      const hand = this.limbs[`hand${side}`];
      const axis = forward.clone().applyQuaternion(boneFrame(at(hand.bone).sub(at(this.limbs[`fore${side}`].bone)), forward));
      axis.applyQuaternion(bone.getWorldQuaternion(new Quaternion()).invert());
      const bend = new Quaternion().setFromAxisAngle(axis, (side === "R" ? 1 : -1) * 1.15);
      this.fingers.push({ bone, open: bone.quaternion.clone(), closed: bone.quaternion.clone().multiply(bend) });
    }
  }

  grip(closed: boolean) {
    for (const f of this.fingers) f.bone.quaternion.copy(closed ? f.closed : f.open);
  }

  private readonly q = new Quaternion();
  private readonly parent = new Quaternion();

  /** Gives a bone a rotation in the scene, whatever its parents do. */
  private turn({ bone, fix }: Mapped, rig: Quaternion) {
    this.q.copy(rig).multiply(fix);
    if (bone.parent) this.q.premultiply(bone.parent.getWorldQuaternion(this.parent).invert());
    bone.quaternion.copy(this.q);
    bone.updateMatrixWorld(true);
  }

  pose(rig: RigPose): RigPose {
    const { bones, joints } = rig;
    const place = (v: Vector3) => v.clone().multiplyScalar(SCALE);

    // Trunk.
    this.turn(this.hips, bones.pelvis.rot);
    const hips = this.hips.bone;
    const lift = new Vector3(0, this.ankle - SOLE * SCALE, 0);
    const target = place(bones.pelvis.pos).add(lift).sub(this.hipOffset.clone().applyQuaternion(hips.getWorldQuaternion(new Quaternion())));
    if (hips.parent) hips.parent.worldToLocal(target);
    hips.position.copy(target);
    hips.updateMatrixWorld(true);
    this.spine.forEach((b, i) => {
      const t = this.spine.length > 1 ? i / (this.spine.length - 1) : 1;
      this.turn(b, bones.lumbar.rot.clone().slerp(bones.chest.rot, t));
    });
    if (this.neck) this.turn(this.neck, bones.neck.rot);
    this.turn(this.head, bones.head.rot);
    this.group.updateMatrixWorld(true);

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
        if (kind === "leg") goal.add(lift);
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
    return { bones: out, joints };
  }

  /** Geometry, materials and textures belong to the loaded file and are shared between canvases. */
  dispose() {
    this.root.traverse((o) => {
      if (o instanceof SkinnedMesh) o.skeleton.dispose();
    });
  }
}

