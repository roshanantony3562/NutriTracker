/*
  The 3D demo athlete and its small studio (browser only; loaded on demand, never on the server).

  body3d.ts models the athlete once as a single skinned mesh; rig.ts poses its bones from the
  exercise's keyframes; this file adds light, soft shadows, props and an orbit camera, and an
  off-screen renderer for thumbnails.
*/
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { paintAthlete } from "./athleteShader";
import { athleteGeometry, prepareAthlete as modelAthlete } from "./body3d";
import { type Animation, buildSkeleton, cycleLength, extentX, type Pose, poseAt } from "./figure";
import { ATHLETE_MODELS } from "./models";
import type { Character } from "./render";
import { BONES, gripOffset, restRig, type RigPose, SCALE, solveRig } from "./rig";

/** Rigged models that loaded; any character without one uses the built-in athlete. */
const models = new Map<Character, (c: Character) => Performer>();
const loading = new Map<Character, Promise<void>>();

/** Gets an athlete ready to be shown: the rigged model from models.ts if there is one, else the built-in body. */
export function prepareAthlete(c: Character): Promise<void> {
  let p = loading.get(c);
  if (!p) {
    const url = ATHLETE_MODELS[c];
    const builtIn = () => modelAthlete(c).then(() => undefined);
    p = url
      ? import("./gltfAthlete")
          .then((g) => g.loadGltf(url))
          .then((m) => void models.set(c, m))
          .catch((e) => {
            console.warn(`Could not use ${url}; showing the built-in athlete instead.`, e);
            return builtIn();
          })
      : builtIn();
    loading.set(c, p);
  }
  return p;
}

const S = SCALE;
const TAU = Math.PI * 2;

export function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

/* ---------- materials ---------- */
function makeMaterials() {
  const std = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0, ...extra });
  // One material for the whole athlete: colour, roughness and muscle zone come from the vertices.
  const athlete = std("#ffffff", { vertexColors: true });
  const { work, wear } = paintAthlete(athlete);
  return {
    work,
    wear,
    all: {
      athlete,
      weight: std("#8d97ab", { roughness: 0.28, metalness: 0.75 }),
      weightEnd: std("#2a3142", { roughness: 0.5, metalness: 0.1 }),
      band: std("#d9472b", { roughness: 0.7 }),
      prop: std("#e9e2da", { roughness: 0.85 }),
      wall: std("#e3e0dc", { roughness: 0.9, transparent: true }),
      mat: std("#7f9a94", { roughness: 0.95 }),
      floor: std("#c3c7c9", { roughness: 1, vertexColors: true, transparent: true, envMapIntensity: 0.6 }),
    },
  };
}
type Mats = ReturnType<typeof makeMaterials>;

/** A view of shared geometry data that this canvas can free without touching the others. */
function borrow(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(src.attributes)) g.setAttribute(name, new THREE.BufferAttribute(a.array, a.itemSize, a.normalized));
  if (src.index) g.setIndex(new THREE.BufferAttribute(src.index.array, 1));
  return g;
}

/* ---------- the athlete ---------- */
/** Whoever performs the exercise: the built-in athlete or a rigged model. Both follow the same bones. */
interface Performer {
  readonly character: Character;
  readonly group: THREE.Group;
  /** Moves the body, and returns where its hands really are. `breath` runs from -1 (out) to 1 (in). */
  pose(rig: RigPose, breath: number): RigPose;
  grip(right: boolean, left: boolean): void;
  /** The top of the head, for bodies that differ in height from the exercise skeleton. */
  top?(): THREE.Vector3;
  dispose(): void;
}

/** The dumbbells, held in whichever hands the performer has. */
class Dumbbells {
  readonly group = new THREE.Group();
  private readonly bells: THREE.Group[] = [];

  constructor(m: Mats["all"]) {
    for (let i = 0; i < 2; i++) {
      const bell = new THREE.Group();
      const part = (r: number, len: number, x: number, mat: THREE.Material, sides: number) => {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(r * S, r * S, len * S, sides), mat);
        p.rotation.z = Math.PI / 2;
        p.position.x = x * S;
        p.castShadow = p.receiveShadow = true;
        bell.add(p);
      };
      part(0.72, 7, 0, m.weight, 14);
      for (const x of [-1, 1]) {
        part(2.9, 2.6, x * 4.4, m.weightEnd, 6);
        part(2.2, 0.5, x * 5.8, m.weight, 6);
      }
      bell.visible = false;
      this.group.add(bell);
      this.bells.push(bell);
    }
  }

  hold(rig: RigPose, anim: Animation, character: Character) {
    const size = character === "female" ? 0.9 : 1.05;
    (["R", "L"] as const).forEach((s, i) => {
      const bell = this.bells[i];
      bell.visible = !!anim.dumbbells && !((anim.goblet || anim.oneBell) && i === 1);
      const h = rig.bones[`hand${s}`];
      bell.position.copy(gripOffset(s, character)).applyQuaternion(h.rot).add(h.pos).multiplyScalar(S);
      bell.quaternion.copy(h.rot);
    });
    if (anim.goblet) {
      // Upright between both hands.
      const [r, l] = [rig.bones.handR, rig.bones.handL];
      const grips = [r, l].map((h, i) => new THREE.Vector3(0, 3.4 * size, (i ? -1.5 : 1.5) * size).applyQuaternion(h.rot).add(h.pos));
      this.bells[0].position.copy(grips[0]).lerp(grips[1], 0.5).multiplyScalar(S);
      this.bells[0].quaternion.copy(rig.bones.chest.rot).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2));
    }
  }

  dispose() {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
  }
}

/** A resistance band, stretched between the hands, up from under the feet, or round the back. */
class Band {
  readonly group = new THREE.Group();
  private readonly parts: THREE.Mesh[] = [];

  constructor(m: Mats["all"]) {
    const g = new THREE.CylinderGeometry(0.5 * S, 0.5 * S, 1, 8);
    for (let i = 0; i < 4; i++) {
      const p = new THREE.Mesh(g, m.band);
      p.castShadow = true;
      p.visible = false;
      this.parts.push(p);
      this.group.add(p);
    }
  }

  hold(rig: RigPose, anim: Animation) {
    const b = rig.bones;
    const [r, l] = (["R", "L"] as const).map((s) => new THREE.Vector3(0, 4, 0).applyQuaternion(b[`hand${s}`].rot).add(b[`hand${s}`].pos));
    const lines: [THREE.Vector3, THREE.Vector3][] = [];
    const path = (pts: THREE.Vector3[]) => pts.slice(1).forEach((p, i) => lines.push([pts[i], p]));
    if (anim.band === "hands") lines.push([r, l]);
    else if (anim.band === "feet") {
      // From the outer edge of each foot up to the hand, round the outside of whatever is in the way.
      const [fr, fl] = (["R", "L"] as const).map((s) => new THREE.Vector3(0, -2.4, 3).applyQuaternion(b[`foot${s}`].rot).add(b[`foot${s}`].pos).add(new THREE.Vector3(0, 0, s === "R" ? 3.4 : -3.4)).setY(0.6));
      path(this.around(fr, r, "R", rig));
      path(this.around(fl, l, "L", rig));
      lines.push([fr, fl]);
    } else if (anim.band === "back") {
      // Round the shoulder blades from armpit to armpit, then straight to the hands.
      const back = Array.from({ length: 13 }, (_, i) => {
        const t = (Math.PI * i) / 12;
        return new THREE.Vector3(-0.5 - 7.6 * Math.sin(t), 4, 10 * Math.cos(t)).applyQuaternion(b.chest.rot).add(b.chest.pos);
      });
      path([r, ...back, l]);
    }
    while (this.parts.length < lines.length) {
      const p = this.parts[0].clone();
      this.parts.push(p);
      this.group.add(p);
    }
    this.parts.forEach((p, i) => {
      p.visible = i < lines.length;
      if (!p.visible) return;
      const [from, to] = lines[i];
      const d = to.clone().sub(from);
      p.position.copy(from).addScaledVector(d, 0.5).multiplyScalar(S);
      p.scale.set(1, Math.max(0.01, d.length() * S), 1);
      p.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    });
  }

  /** A straight pull from a foot to a hand, moved sideways where a leg or the trunk would be inside it. */
  private around(from: THREE.Vector3, to: THREE.Vector3, s: "R" | "L", { bones: b, joints: j }: RigPose): THREE.Vector3[] {
    const sign = s === "R" ? 1 : -1;
    const chest = new THREE.Vector3(0, 8, 0).applyQuaternion(b.chest.rot).add(b.chest.pos);
    const solid: [THREE.Vector3, THREE.Vector3, number, number][] = [
      [j[`hip${s}`], j[`knee${s}`], 6.2, 6],
      [j[`knee${s}`], j[`ankle${s}`], 5, 4.8],
      [b.pelvis.pos, chest, 7.5, 9.5],
    ];
    const n = 16;
    return Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n;
      const p = from.clone().lerp(to, t);
      let push = 0;
      for (const [a, c, deep, wide] of solid) {
        const [dx, dy] = [c.x - a.x, c.y - a.y];
        const k = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
        const off = Math.hypot(p.x - a.x - dx * k, p.y - a.y - dy * k) / deep;
        if (off < 1) push = Math.max(push, sign * (a.z + (c.z - a.z) * k - p.z) + wide * Math.sqrt(1 - off * off));
      }
      p.z += sign * push * Math.min(1, 5 * t, 5 * (1 - t));
      return p;
    });
  }

  dispose() {
    this.parts[0].geometry.dispose();
  }
}

class Athlete implements Performer {
  readonly group = new THREE.Group();
  private readonly skeleton: THREE.Skeleton;
  private readonly open: THREE.SkinnedMesh;
  private readonly fists: THREE.SkinnedMesh;
  private readonly one = new THREE.Vector3(1, 1, 1);
  private readonly chest = new THREE.Vector3(1, 1, 1);
  private readonly at = new THREE.Vector3();

  constructor(
    readonly character: Character,
    m: Mats["all"],
  ) {
    const geo = athleteGeometry(character);
    // The bones are placed directly each frame (rig.ts works in world space), so they have no hierarchy.
    this.skeleton = new THREE.Skeleton(BONES.map((n) => Object.assign(new THREE.Bone(), { name: n, matrixAutoUpdate: false })));
    this.pose(restRig(character), 0);
    this.skeleton.calculateInverses();
    const mesh = (g: THREE.BufferGeometry) => {
      const k = new THREE.SkinnedMesh(borrow(g), m.athlete);
      k.bind(this.skeleton, new THREE.Matrix4());
      k.castShadow = k.receiveShadow = true;
      k.frustumCulled = false;
      this.group.add(k);
      return k;
    };
    mesh(geo.body);
    this.open = mesh(geo.openHands);
    this.fists = mesh(geo.fists);
  }

  pose(rig: RigPose, breath: number): RigPose {
    this.chest.set(1 + 0.018 * breath, 1 + 0.004 * breath, 1 + 0.01 * breath);
    BONES.forEach((n, i) => {
      const b = rig.bones[n];
      this.skeleton.bones[i].matrixWorld.compose(this.at.copy(b.pos).multiplyScalar(S), b.rot, n === "chest" ? this.chest : this.one);
    });
    return rig;
  }

  grip(right: boolean, left: boolean) {
    const closed = right && left;
    this.fists.visible = closed;
    this.open.visible = !closed;
  }

  dispose() {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    this.skeleton.dispose();
  }
}

/* ---------- the scene ---------- */
export interface SceneOptions {
  /** Drag to orbit (the tutorial); off for thumbnails. */
  interactive: boolean;
  /** Keep the image readable for toDataURL (thumbnails). */
  preserve?: boolean;
}

/** A round floor that fades out at the edge. */
function makeFloor(color: THREE.Color) {
  const g = new THREE.RingGeometry(0, 1, 56, 6);
  const p = g.attributes.position;
  const c = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getY(i));
    const a = r < 0.6 ? 1 : Math.max(0, 1 - (r - 0.6) / 0.4);
    c.set([color.r, color.g, color.b, a * a * (3 - 2 * a)], i * 4);
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 4));
  return g;
}

/** The athlete always faces +x. */
export type CameraView = "front" | "side" | "back";
const VIEWS: Record<CameraView, THREE.Vector3> = {
  front: new THREE.Vector3(1, 0.16, 0.02),
  side: new THREE.Vector3(0.02, 0.16, 1),
  back: new THREE.Vector3(-1, 0.2, 0.02),
};

export class AthleteScene {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(28, 160 / 138, 0.5, 60);
  private readonly mats = makeMaterials();
  private readonly props = new THREE.Group();
  private readonly floor: THREE.Mesh;
  private readonly sun: THREE.DirectionalLight;
  private readonly env: THREE.WebGLRenderTarget;
  private controls: OrbitControls | null = null;
  private athlete: Performer | null = null;
  private readonly bells: Dumbbells;
  private readonly band: Band;
  private readonly walls: THREE.Mesh[] = [];
  private anim: Animation | null = null;
  private cx = 0;
  private reach: THREE.Vector3[] = [];
  private readonly home = { position: new THREE.Vector3(), target: new THREE.Vector3() };
  private glide: { from: THREE.Spherical; to: THREE.Spherical; start: number } | null = null;
  private queued = 0;
  private slow = 0;
  private ratio: number;

  constructor(
    readonly canvas: HTMLCanvasElement,
    opts: SceneOptions,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: !!opts.preserve, powerPreference: "low-power" });
    this.ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor(0x000000, 0);

    // Studio light: soft surroundings, a warm key with shadows, a cool rim that separates the dark figure from the background.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.env = pmrem.fromScene(room, 0.06);
    room.dispose();
    pmrem.dispose();
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = 0.3;
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d4d0, 0.42));
    this.sun = new THREE.DirectionalLight(0xfff1e2, 2.05);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.radius = 5;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.bias = -0.0006;
    this.scene.add(this.sun, this.sun.target);
    const rim = new THREE.DirectionalLight(0xe8eeff, 1.5);
    rim.position.set(-6, 5, -6);
    const fill = new THREE.DirectionalLight(0xffffff, 0.32);
    fill.position.set(6, 2, -2);
    this.scene.add(rim, fill);

    this.floor = new THREE.Mesh(makeFloor(new THREE.Color("#ffffff")), this.mats.all.floor);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.bells = new Dumbbells(this.mats.all);
    this.band = new Band(this.mats.all);
    this.scene.add(this.floor, this.props, this.bells.group, this.band.group);

    if (opts.interactive) {
      this.controls = new OrbitControls(this.camera, canvas);
      this.controls.enableZoom = false;
      this.controls.enablePan = false;
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.09;
      this.controls.rotateSpeed = 0.8;
      this.controls.minPolarAngle = 0.35;
      this.controls.maxPolarAngle = Math.PI / 2 - 0.04;
      // Sideways drags turn the athlete; up/down swipes still scroll the page.
      canvas.style.touchAction = "pan-y";
    }
  }

  /** The athlete must be prepared first (see `prepareAthlete`). */
  setCharacter(c: Character) {
    if (this.athlete?.character === c) return;
    if (this.athlete) {
      this.scene.remove(this.athlete.group);
      this.athlete.dispose();
    }
    const model = models.get(c);
    this.athlete = model ? model(c) : new Athlete(c, this.mats.all);
    this.mats.wear(c);
    this.scene.add(this.athlete.group);
  }

  /** Set the exercise: props, floor and a camera framing that fits the whole movement. */
  setExercise(anim: Animation) {
    this.anim = anim;
    const hl = anim.highlight ?? [];
    this.mats.work.value.set(+hl.includes("arms"), +hl.includes("legs"), +hl.includes("torso"));
    const [lo, hi] = extentX(anim);
    this.cx = (lo + hi) / 2;
    const side = anim.view === "side";

    // Everything the body reaches during the movement: joints, crown of the head and fingertips.
    const reachPts: THREE.Vector3[] = [];
    const total = cycleLength(anim);
    for (let s = 0; s < 24; s++) {
      const { bones, joints } = solveRig(poseAt(anim, (total * s) / 24).pose, { view: anim.view, character: "male", cx: this.cx, hands: anim.hands, props: anim.props });
      const tip = (b: { pos: THREE.Vector3; rot: THREE.Quaternion }, x: number, y: number) => new THREE.Vector3(x, y, 0).applyQuaternion(b.rot).add(b.pos);
      reachPts.push(...Object.values(joints), tip(bones.head, 0, 13.5), tip(bones.handR, 0, 9), tip(bones.handL, 0, 9), tip(bones.footR, 10, -3), tip(bones.footL, 10, -3), tip(bones.footR, -4, -3), tip(bones.footL, -4, -3), tip(bones.pelvis, -8, 0), tip(bones.tail, 0, -12.5));
    }
    for (const p of reachPts) p.multiplyScalar(S);
    const who = this.athlete;
    if (who?.top)
      for (let s = 0; s < 24; s++) {
        who.pose(solveRig(poseAt(anim, (total * s) / 24).pose, { view: anim.view, character: who.character, cx: this.cx, hands: anim.hands, props: anim.props }), 0);
        reachPts.push(who.top());
      }
    const top = Math.max(...reachPts.map((p) => p.y)) + 1.5 * S;
    const width = (hi - lo + 24) * S;

    // Props.
    for (const c of [...this.props.children]) {
      this.props.remove(c);
      if (c instanceof THREE.Mesh) c.geometry.dispose();
    }
    this.walls.length = 0;
    const { mat: matMat, prop, wall } = this.mats.all;
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w * S, h * S, d * S), mat);
      mesh.position.set(x * S, y * S, z * S);
      mesh.castShadow = mat !== matMat;
      mesh.receiveShadow = true;
      this.props.add(mesh);
      return mesh;
    };
    for (const pr of anim.props ?? []) {
      if (pr.kind === "mat") box(hi - lo + 18, 0.5, 34, 0, 0.05, 0, matMat);
      else if (pr.kind === "box" && pr.look === "bench") {
        const mid = pr.x + pr.w / 2 - this.cx;
        box(pr.w, 4, 50, mid, pr.h - 2, 0, this.mats.all.weightEnd);
        for (const z of [-18, 18]) {
          box(3, pr.h - 4, 3, mid, (pr.h - 4) / 2, z, this.mats.all.weight);
          box(pr.w, 1.6, 3, mid, 0.8, z, this.mats.all.weight);
        }
      } else if (pr.kind === "box" && pr.look === "chair") {
        const x = pr.x - this.cx;
        box(pr.w, 2.6, 30, x + pr.w / 2, pr.h - 1.3, 0, prop);
        for (const z of [-13, 13]) {
          box(2.4, pr.h - 2.6, 2.4, x + pr.w - 1.6, (pr.h - 2.6) / 2, z, prop);
          box(2.4, pr.h + 25, 2.4, x + 1.2, (pr.h + 25) / 2, z, prop);
        }
        for (const y of [11, 21]) box(1.6, 6, 26, x + 1.2, pr.h + y, 0, prop);
      } else if (pr.kind === "box") box(pr.w, pr.h, 34, pr.x + pr.w / 2 - this.cx, pr.h / 2, 0, prop);
      else if (pr.kind === "bench") {
        const [mid, z] = [pr.x + pr.w / 2 - this.cx, -8];
        box(pr.w, 4, 15, mid, pr.h - 2, z, this.mats.all.weightEnd);
        for (const x of [-pr.w / 2 + 7, pr.w / 2 - 7]) {
          box(3, pr.h - 4, 3, mid + x, (pr.h - 4) / 2, z, this.mats.all.weight);
          box(3, 1.6, 17, mid + x, 0.8, z, this.mats.all.weight);
        }
      } else if (pr.kind === "bar") {
        // Runs across the body, whichever way the exercise is drawn.
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.8 * S, 0.8 * S, 66 * S, 16), this.mats.all.weight);
        bar.rotation.x = Math.PI / 2;
        bar.position.set(side ? (pr.x - this.cx) * S : 0, pr.y * S, 0);
        bar.castShadow = true;
        this.props.add(bar);
        // On two posts with feet, so it is plain what it hangs from.
        for (const z of [-33, 33]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(1.1 * S, 1.1 * S, (pr.y + 2) * S, 14), this.mats.all.weightEnd);
          post.position.set(bar.position.x, ((pr.y + 2) / 2) * S, z * S);
          post.castShadow = true;
          this.props.add(post);
          box(26, 1.6, 3, bar.position.x / S, 0.8, z, this.mats.all.weightEnd);
          reachPts.push(new THREE.Vector3(bar.position.x, (pr.y + 3) * S, z * S), new THREE.Vector3(bar.position.x, 0, z * S));
        }
      } else if (pr.kind === "wall") this.walls.push(box(3, 104, 52, pr.x + (pr.x > 0 ? 1.5 : -1.5) - this.cx, 52, 0, wall));
    }
    const r = Math.max(width, 3.4) * 0.78;
    this.floor.scale.set(r, r, 1);

    // Camera: three-quarter view (side exercises from the near side, front ones from the front).
    // A wall in front of the athlete would hide the hands, so those are seen from slightly behind.
    const facingWall = anim.props?.some((p) => p.kind === "wall" && p.x > 0);
    const dir = anim.quarter ? new THREE.Vector3(1, 0.42, 0.85).normalize() : side ? new THREE.Vector3(facingWall ? -0.5 : 0.62, 0.24, 1).normalize() : new THREE.Vector3(1, 0.2, 0.36).normalize();
    this.home.target.set(0, top / 2, 0);
    this.reach = reachPts;
    this.fit(dir, this.home.position);
    this.glide = null;
    this.camera.position.copy(this.home.position);
    this.camera.lookAt(this.home.target);
    if (this.controls) {
      this.controls.target.copy(this.home.target);
      this.controls.update();
    }

    // The shadow only covers the movement, which keeps it crisp enough at a small map size.
    this.sun.position.copy(this.home.target).add(new THREE.Vector3(3.5, 9, 5.5));
    this.sun.target.position.copy(this.home.target);
    const reach = Math.max(width, top) * 0.62 + 0.5;
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -reach;
    sc.right = sc.top = reach;
    sc.near = 1;
    sc.far = 24;
    sc.updateProjectionMatrix();
  }

  /** Camera position looking along -dir, backed off until every point of the movement fits with a little air around it. */
  private fit(dir: THREE.Vector3, out: THREE.Vector3) {
    const right = new THREE.Vector3(dir.z, 0, -dir.x).normalize();
    const above = new THREE.Vector3().crossVectors(dir, right);
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) * 0.9;
    let dist = 0;
    for (const p of this.reach) {
      const q = p.clone().sub(this.home.target);
      dist = Math.max(dist, q.dot(dir) + (Math.abs(q.dot(above)) + 0.1) / tan, q.dot(dir) + (Math.abs(q.dot(right)) + 0.12) / (tan * (160 / 138)));
    }
    return out.copy(this.home.target).addScaledVector(dir, dist);
  }

  /** The athlete at `ms` into the exercise's loop. */
  setTime(ms: number) {
    const anim = this.anim;
    if (!anim) return;
    const total = cycleLength(anim);
    const { pose } = poseAt(anim, ms);
    const head = buildSkeleton(pose, anim.view).head;
    const before = buildSkeleton(poseAt(anim, ms - 90).pose, anim.view).head;
    const [dx, dy] = [(before[0] - head[0]) * 0.16, (before[1] - head[1]) * 0.16];
    const drag = anim.view === "side" ? new THREE.Vector3(dx, dy, 0) : new THREE.Vector3(0, dy, -dx);
    // Whole numbers of breaths and sways per loop, so the last frame meets the first.
    const p = ((ms % total) / total) * TAU;
    const breaths = anim.breaths ?? Math.max(1, Math.round(total / 3200));
    if (!anim.props?.some((x) => x.kind === "mat")) {
      pose.sw = (pose.sw ?? 0) + 0.22 * Math.sin(p + 0.7);
      pose.t += 0.35 * Math.sin(p * 2 + 0.3);
      pose.h = (pose.h ?? 0) + 0.9 * Math.sin(p + 2);
    }
    this.place(pose, Math.sin(p * breaths - 0.6), drag);
  }

  /** A single position (thumbnails and the step strip). */
  setPose(pose: Pose) {
    this.place(pose, 0);
  }

  private place(pose: Pose, breath: number, drag?: THREE.Vector3) {
    if (!this.anim || !this.athlete) return;
    const rig = solveRig(pose, { view: this.anim.view, character: this.athlete.character, cx: this.cx, hands: this.anim.hands, props: this.anim.props, armCircles: this.anim.armCircles, drag });
    const closed = !!this.anim.dumbbells || !!this.anim.band || !!this.anim.hands?.fist;
    this.athlete.grip(closed, closed && !this.anim.oneBell);
    const held = this.athlete.pose(rig, breath);
    this.bells.hold(held, this.anim, this.athlete.character);
    this.band.hold(held, this.anim);
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render() {
    if (this.glide) {
      const k = Math.min(1, (performance.now() - this.glide.start) / 450);
      const e = 1 - (1 - k) ** 3;
      const { from, to } = this.glide;
      const at = new THREE.Spherical(from.radius + (to.radius - from.radius) * e, from.phi + (to.phi - from.phi) * e, from.theta + (to.theta - from.theta) * e);
      this.camera.position.setFromSpherical(at).add(this.home.target);
      if (k >= 1) this.glide = null;
    }
    this.controls?.update();
    // A wall between the camera and the athlete turns to glass.
    for (const w of this.walls) {
      const beyond = (this.camera.position.x - w.position.x) * Math.sign(w.position.x);
      this.mats.all.wall.opacity = 1 - 0.86 * THREE.MathUtils.smoothstep(beyond, -0.6, 0.6);
      this.mats.all.wall.depthWrite = beyond < 0;
    }
    this.renderer.render(this.scene, this.camera);
  }

  /** Call with the time between frames while playing: slower devices get a lower resolution instead of a stutter. */
  pace(ms: number) {
    this.slow = this.slow * 0.96 + (ms > 26 ? 0.04 : 0);
    if (this.slow < 0.55 || this.ratio <= 1) return;
    this.slow = 0;
    this.ratio = Math.max(1, this.ratio - 0.5);
    this.renderer.setPixelRatio(this.ratio);
  }

  /** Glide back to the default camera angle (the movement carries on). */
  resetView() {
    this.glideTo(this.home.position);
  }

  /** Glide to a standard angle (the movement carries on). */
  viewFrom(view: CameraView) {
    this.glideTo(this.fit(VIEWS[view].clone().normalize(), new THREE.Vector3()));
  }

  private glideTo(position: THREE.Vector3) {
    const rel = (p: THREE.Vector3) => new THREE.Spherical().setFromVector3(p.clone().sub(this.home.target));
    const from = rel(this.camera.position);
    const to = rel(position);
    // The short way round.
    to.theta = from.theta + Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta));
    this.glide = { from, to, start: performance.now() };
    this.requestRender();
  }

  /** Draw soon, once: used while the movement itself is paused. */
  requestRender() {
    if (this.queued) return;
    this.queued = requestAnimationFrame(() => {
      this.queued = 0;
      this.render();
      if (this.glide) this.requestRender();
    });
  }

  /** `turned` fires when the person starts dragging; the scene redraws itself while they drag. */
  onUserTurn(turned: () => void) {
    this.controls?.addEventListener("start", () => {
      this.glide = null;
      turned();
    });
    this.controls?.addEventListener("change", () => this.requestRender());
  }

  dispose() {
    cancelAnimationFrame(this.queued);
    this.controls?.dispose();
    this.athlete?.dispose();
    this.bells.dispose();
    this.band.dispose();
this.floor.geometry.dispose();
    for (const c of this.props.children) if (c instanceof THREE.Mesh) c.geometry.dispose();
    for (const mat of Object.values(this.mats.all)) mat.dispose();
    this.env.dispose();
    this.sun.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

/* ---------- thumbnails from one shared off-screen renderer ---------- */
let thumbScene: AthleteScene | null = null;
let queue: Promise<unknown> = Promise.resolve();
const cache = new Map<string, string>();

/** A PNG data URL of one keyframe, rendered off-screen (one WebGL context for every thumbnail). */
export function snapshot(key: string, anim: Animation, pose: Pose, character: Character, w = 320, h = 276): Promise<string> {
  const k = `${key}|${character}|${w}x${h}`;
  const hit = cache.get(k);
  if (hit) return Promise.resolve(hit);
  const job = queue.then(async () => {
    await prepareAthlete(character);
    if (!thumbScene) {
      const canvas = document.createElement("canvas");
      thumbScene = new AthleteScene(canvas, { interactive: false, preserve: true });
    }
    thumbScene.resize(w, h);
    thumbScene.setCharacter(character);
    thumbScene.setExercise(anim);
    thumbScene.setPose(pose);
    thumbScene.render();
    const url = thumbScene.canvas.toDataURL("image/png");
    cache.set(k, url);
    return url;
  });
  queue = job.catch(() => undefined);
  return job;
}
