/*
  The 3D demo athlete (browser only; loaded on demand, never on the server).

  A shaded, lit figure in the style of the user's character art (navy body, orange tank top and
  shorts, neon waistband / wristband / soles; ponytail or short hair), driven every frame by the
  same keyframed skeleton as the 2D figure (lifted into 3D by lift3d.ts). Includes the props,
  a floor with a soft shadow, an orbit camera and a shared off-screen renderer for thumbnails.
*/
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { type Animation, buildSkeleton, cycleLength, extentX, type Pose, poseAt } from "./figure";
import { chestForwardAt, type Joints3D, lift, SCALE, spineAt, spineDirAt, type V3 } from "./lift3d";
import { BUILD, type Character, FIGURE_COLORS, HEAD_R } from "./render";

const S = SCALE;
const UP = new THREE.Vector3(0, 1, 0);
const vec = (a: V3) => new THREE.Vector3(a[0], a[1], a[2]);

export function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/* ---------- materials ---------- */
function makeMaterials() {
  const std = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.04, ...extra });
  return {
    skin: std(FIGURE_COLORS.skin, { roughness: 0.55 }),
    glow: new THREE.MeshBasicMaterial({ color: FIGURE_COLORS.neon, transparent: true, opacity: 0.38, side: THREE.BackSide, depthWrite: false }),
    top: std(FIGURE_COLORS.top, { roughness: 0.7 }),
    topHi: std(FIGURE_COLORS.top, { roughness: 0.7, emissive: new THREE.Color("#ffb347"), emissiveIntensity: 0.18 }),
    neon: std(FIGURE_COLORS.neon, { roughness: 0.45, emissive: new THREE.Color(FIGURE_COLORS.neon), emissiveIntensity: 0.25 }),
    hair: std(FIGURE_COLORS.hair, { roughness: 0.8 }),
    shoe: std(FIGURE_COLORS.shoe, { roughness: 0.5 }),
    weight: std("#4a5266", { roughness: 0.35, metalness: 0.5 }),
    weightEnd: std("#2a3142", { roughness: 0.4, metalness: 0.45 }),
    prop: std("#efe9e3", { roughness: 0.9 }),
    mat: std("#d9ef9c", { roughness: 0.95 }),
    floor: std("#f3efea", { roughness: 1 }),
  };
}
type Mats = ReturnType<typeof makeMaterials>;

/* ---------- reusable shapes ---------- */

/** A tapered limb segment from a to b (radii ra → rb), with a sphere at the far end. */
class Seg {
  readonly mesh: THREE.Mesh;
  readonly cap: THREE.Mesh;
  /** Optional neon outline (the working muscles): a slightly larger back-face shell. */
  private halo: THREE.Mesh | null = null;
  private haloCap: THREE.Mesh | null = null;
  constructor(group: THREE.Group, ra: number, rb: number, mat: THREE.Material, capEnd = true, glow?: THREE.Material) {
    this.mesh = new THREE.Mesh(new THREE.CylinderGeometry(rb, ra, 1, 20, 1, true), mat);
    this.cap = new THREE.Mesh(new THREE.SphereGeometry(rb, 18, 12), mat);
    this.cap.visible = capEnd;
    for (const m of [this.mesh, this.cap]) {
      m.castShadow = true;
      group.add(m);
    }
    if (glow) {
      const g = 1.5 * S;
      this.halo = new THREE.Mesh(new THREE.CylinderGeometry(rb + g, ra + g, 1, 20, 1, true), glow);
      this.haloCap = new THREE.Mesh(new THREE.SphereGeometry(rb + g, 18, 12), glow);
      this.halo.renderOrder = this.haloCap.renderOrder = -1;
      this.halo.visible = this.haloCap.visible = false;
      group.add(this.halo, this.haloCap);
    }
  }
  set glow(on: boolean) {
    if (this.halo && this.haloCap) this.halo.visible = this.haloCap.visible = on && this.mesh.visible;
  }
  place(a: THREE.Vector3, b: THREE.Vector3) {
    const d = b.clone().sub(a);
    const len = d.length();
    this.mesh.visible = len > 1e-4;
    if (!this.mesh.visible) return;
    this.mesh.position.copy(a).addScaledVector(d, 0.5);
    this.mesh.quaternion.setFromUnitVectors(UP, d.divideScalar(len));
    this.mesh.scale.set(1, len, 1);
    this.cap.position.copy(b);
    if (this.halo && this.haloCap) {
      this.halo.position.copy(this.mesh.position);
      this.halo.quaternion.copy(this.mesh.quaternion);
      this.halo.scale.copy(this.mesh.scale);
      this.haloCap.position.copy(b);
    }
  }
  set material(m: THREE.Material) {
    this.mesh.material = m;
    this.cap.material = m;
  }
}

/** Orient an object so local x = forward, y = up, z = across. */
function orient(obj: THREE.Object3D, at: THREE.Vector3, up: THREE.Vector3, fwd: THREE.Vector3) {
  const y = up.clone().normalize();
  const x = fwd.clone().addScaledVector(y, -fwd.dot(y));
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
  x.normalize();
  const z = new THREE.Vector3().crossVectors(x, y).normalize();
  obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  obj.position.copy(at);
}

function ellipsoid(group: THREE.Group, mat: THREE.Material) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), mat);
  m.castShadow = true;
  group.add(m);
  return m;
}

/* ---------- the athlete ---------- */
class Athlete {
  readonly group = new THREE.Group();
  private readonly B: (typeof BUILD)[Character];
  private readonly legs: { thigh: Seg; shin: Seg; shorts: Seg; hipBall: THREE.Mesh; shoe: Seg; sole: Seg; heel: THREE.Mesh }[] = [];
  private readonly arms: { upper: Seg; fore: Seg; hand: Seg; band: Seg | null; delt: THREE.Mesh }[] = [];
  private readonly pelvis: THREE.Mesh;
  private readonly belly: THREE.Mesh;
  private readonly chest: THREE.Mesh;
  private readonly band: THREE.Mesh;
  private readonly bust: THREE.Mesh[] = [];
  private readonly yoke: Seg;
  private readonly neck: Seg;
  private readonly head = new THREE.Group();
  private readonly bells: THREE.Group[] = [];

  constructor(
    readonly character: Character,
    private readonly m: Mats,
  ) {
    const B = (this.B = BUILD[character]);
    const g = this.group;
    for (let i = 0; i < 2; i++) {
      const hipBall = new THREE.Mesh(new THREE.SphereGeometry((B.leg[0] + 0.6) * S, 20, 14), m.top);
      hipBall.castShadow = true;
      g.add(hipBall);
      const heel = new THREE.Mesh(new THREE.SphereGeometry(2.7 * S, 16, 12), m.shoe);
      heel.castShadow = true;
      g.add(heel);
      this.legs.push({
        thigh: new Seg(g, B.leg[0] * S, B.leg[1] * S, m.skin, true, m.glow),
        shin: new Seg(g, B.leg[1] * S, B.leg[2] * S, m.skin, true, m.glow),
        shorts: new Seg(g, (B.leg[0] + 0.9) * S, (B.leg[0] + (B.leg[1] - B.leg[0]) * B.shortsLen + 0.7) * S, m.top),
        hipBall,
        sole: new Seg(g, 2.0 * S, 1.6 * S, m.neon),
        shoe: new Seg(g, 2.7 * S, 2.1 * S, m.shoe),
        heel,
      });
      const delt = new THREE.Mesh(new THREE.SphereGeometry((B.arm[0] + 0.5) * S, 18, 12), m.skin);
      delt.castShadow = true;
      g.add(delt);
      this.arms.push({
        upper: new Seg(g, B.arm[0] * S, B.arm[1] * S, m.skin, true, m.glow),
        fore: new Seg(g, B.arm[1] * S, B.arm[2] * S, m.skin, true, m.glow),
        hand: new Seg(g, (B.arm[2] + 0.4) * S, (B.arm[2] + 0.5) * S, m.skin),
        band: i === 0 ? new Seg(g, (B.arm[2] + 0.55) * S, (B.arm[2] + 0.5) * S, m.neon, false) : null,
        delt,
      });
    }
    this.pelvis = ellipsoid(g, m.top);
    this.belly = ellipsoid(g, m.top);
    this.chest = ellipsoid(g, m.top);
    this.band = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 32, 1, true), m.neon);
    g.add(this.band);
    if (character === "female") for (let i = 0; i < 2; i++) this.bust.push(ellipsoid(g, m.top));
    this.yoke = new Seg(g, 3.4 * S, 3.4 * S, m.skin);
    this.neck = new Seg(g, (B.neck + 0.5) * S, B.neck * S, m.skin, false);
    this.buildHead();
    g.add(this.head);
    for (let i = 0; i < 2; i++) {
      const bell = new THREE.Group();
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.9 * S, 0.9 * S, 10 * S, 12), m.weight);
      bar.rotation.x = Math.PI / 2;
      bell.add(bar);
      for (const z of [-4.6, 4.6]) {
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(3.6 * S, 3.6 * S, 2.6 * S, 18), m.weightEnd);
        plate.rotation.x = Math.PI / 2;
        plate.position.z = z * S;
        plate.castShadow = true;
        bell.add(plate);
      }
      bell.visible = false;
      g.add(bell);
      this.bells.push(bell);
    }
  }

  private buildHead() {
    const m = this.m;
    const R = HEAD_R * S;
    const h = this.head;
    const add = (mesh: THREE.Mesh, x: number, y: number, z = 0) => {
      mesh.position.set(x * S, y * S, z * S);
      mesh.castShadow = true;
      h.add(mesh);
      return mesh;
    };
    add(new THREE.Mesh(new THREE.SphereGeometry(R, 28, 20), m.skin), 0.5, -0.5);
    add(new THREE.Mesh(new THREE.SphereGeometry(3.9 * S, 18, 12), m.skin), 2.2, -3.4);
    const nose = add(new THREE.Mesh(new THREE.ConeGeometry(1.1 * S, 2.6 * S, 10), m.skin), HEAD_R + 0.9, -1.2);
    nose.rotation.z = -Math.PI / 2;
    for (const z of [-1, 1]) add(new THREE.Mesh(new THREE.SphereGeometry(1.5 * S, 10, 8), m.skin), -0.6, -0.9, z * (HEAD_R - 0.3));
    if (this.character === "female") {
      const hair = add(new THREE.Mesh(new THREE.SphereGeometry(R + 0.35 * S, 28, 20), m.hair), -0.9, 0.8);
      hair.scale.set(1, 1, 1.02);
      // Ponytail with a neon tie.
      const tail = new THREE.Group();
      h.add(tail);
      const p0 = new THREE.Vector3(-HEAD_R * 0.9 * S, HEAD_R * 0.45 * S, 0);
      const p1 = p0.clone().add(new THREE.Vector3(-4.4 * S, -3.4 * S, 0));
      const p2 = p1.clone().add(new THREE.Vector3(-0.8 * S, -6.4 * S, 0));
      new Seg(tail, 2.9 * S, 2.3 * S, m.hair).place(p0, p1);
      new Seg(tail, 2.3 * S, 0.7 * S, m.hair).place(p1, p2);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(2.4 * S, 0.75 * S, 10, 20), m.neon);
      tie.position.copy(p0).add(new THREE.Vector3(-0.8 * S, -0.5 * S, 0));
      tie.rotation.y = Math.PI / 2;
      tie.rotation.x = 0.7;
      tail.add(tie);
    } else {
      const hair = add(new THREE.Mesh(new THREE.SphereGeometry(R + 0.3 * S, 28, 20), m.hair), -0.8, 1.4);
      hair.scale.set(1.02, 0.86, 1.03);
    }
  }

  /** Move every part to one skeleton pose. `hl` = the highlighted (working) parts. */
  update(j: Joints3D, hl: Set<string>, dumbbells: boolean) {
    const B = this.B;
    const m = this.m;
    const P = (a: V3) => vec(a);

    // Legs (0 = near, 1 = far).
    const legsJ = [
      [j.hipN, j.kneeN, j.ankleN, j.toeN],
      [j.hipF, j.kneeF, j.ankleF, j.toeF],
    ];
    this.legs.forEach((L, i) => {
      const [hp, kn, an, to] = legsJ[i].map(P);
      L.thigh.place(hp, kn);
      L.shin.place(kn, an);
      L.thigh.glow = L.shin.glow = hl.has("legs");
      L.hipBall.position.copy(hp);
      L.shorts.place(hp, hp.clone().lerp(kn, B.shortsLen));
      // Shoe: heel slightly behind the ankle, neon sole underneath.
      const f = to.clone().sub(an).normalize();
      const down = new THREE.Vector3(0, -1, 0).addScaledVector(f, f.y).normalize();
      const heel = an.clone().addScaledVector(f, -2.2 * S).addScaledVector(down, 1.0 * S);
      const tip = to.clone().addScaledVector(f, 0.8 * S).addScaledVector(down, 0.6 * S);
      L.shoe.place(heel, tip);
      L.heel.position.copy(heel);
      L.sole.place(heel.clone().addScaledVector(down, 1.4 * S), tip.clone().addScaledVector(down, 1.0 * S));
    });

    // Torso: pelvis (shorts), belly and chest (tank top), neon waistband, bust.
    const part = (mesh: THREE.Mesh, t: number, depth: number, half: number, across: number) => {
      orient(mesh, vec(spineAt(j, t)), vec(spineDirAt(j, t)), vec(chestForwardAt(j, t)));
      mesh.scale.set(depth * S, half * S, across * S);
    };
    const fe = this.character === "female";
    const glow = hl.has("torso");
    part(this.pelvis, 0.06, fe ? 7.6 : 6.8, 8, fe ? 10.2 : 9.2);
    part(this.belly, 0.4, fe ? 6.0 : 6.8, 10, fe ? 7.6 : 8.8);
    part(this.chest, 0.74, fe ? 7.0 : 8.0, 9.5, fe ? 9.6 : 11.6);
    this.belly.material = this.chest.material = glow ? m.topHi : m.top;
    part(this.band, 0.16, fe ? 7.4 : 7.0, 0.75, fe ? 9.6 : 9.2);
    this.band.scale.y = 1.6 * S;
    if (fe) {
      const fwd = vec(chestForwardAt(j, 0.7));
      const up = vec(spineDirAt(j, 0.7));
      const across = new THREE.Vector3().crossVectors(fwd, up).normalize();
      this.bust.forEach((b, i) => {
        const at = vec(spineAt(j, 0.7)).addScaledVector(fwd, 4.4 * S).addScaledVector(across, (i ? 1 : -1) * 3.2 * S);
        orient(b, at, up, fwd);
        b.scale.set(2.8 * S, 3 * S, 3.1 * S);
      });
    }
    const sN = P(j.shoulderN);
    const sF = P(j.shoulderF);
    this.yoke.place(sN, sF);
    this.yoke.mesh.visible = j.view === "front" || sN.distanceTo(sF) > 0.01;

    // Arms (0 = near, 1 = far).
    const armsJ = [
      [j.shoulderN, j.elbowN, j.wristN],
      [j.shoulderF, j.elbowF, j.wristF],
    ];
    this.arms.forEach((A, i) => {
      const [sh, el, wr] = armsJ[i].map(P);
      A.delt.position.copy(sh);
      A.upper.place(sh, el);
      A.fore.place(el, wr);
      A.upper.glow = A.fore.glow = hl.has("arms");
      const dir = wr.clone().sub(el).normalize();
      A.hand.place(wr, wr.clone().addScaledVector(dir, 3 * S));
      A.band?.place(el.clone().lerp(wr, 0.74), el.clone().lerp(wr, 0.86));
      const bell = this.bells[i];
      bell.visible = dumbbells;
      if (dumbbells) bell.position.copy(wr).addScaledVector(dir, 1.5 * S);
    });

    // Neck and head.
    const neck = P(j.neck);
    const up = neck.clone().sub(vec(spineAt(j, 0.85))).normalize();
    const headC = neck.clone().addScaledVector(up, (HEAD_R + 2.4) * S);
    this.neck.place(neck.clone().addScaledVector(up, -2 * S), headC.clone().addScaledVector(up, -3 * S));
    orient(this.head, headC, up, vec(chestForwardAt(j, 0.95)));
  }

  dispose() {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
  }
}

/* ---------- the scene ---------- */
export interface SceneOptions {
  /** Drag to orbit (the tutorial); off for thumbnails. */
  interactive: boolean;
  /** Keep the image readable for toDataURL (thumbnails). */
  preserve?: boolean;
}

export class AthleteScene {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 160 / 138, 0.1, 100);
  private readonly mats = makeMaterials();
  private readonly props = new THREE.Group();
  private readonly floor: THREE.Mesh;
  private readonly sun: THREE.DirectionalLight;
  private controls: OrbitControls | null = null;
  private athlete: Athlete | null = null;
  private anim: Animation | null = null;
  private cx = 0;
  private hl = new Set<string>();

  constructor(
    readonly canvas: HTMLCanvasElement,
    opts: SceneOptions,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: !!opts.preserve });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0x000000, 0);

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xd9cfc6, 1.45));
    this.sun = new THREE.DirectionalLight(0xffffff, 1.9);
    this.sun.position.set(4, 9, 6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.radius = 4;
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -6;
    sc.right = sc.top = 6;
    sc.near = 1;
    sc.far = 30;
    this.scene.add(this.sun, this.sun.target);
    const rim = new THREE.DirectionalLight(0xffe2c8, 0.6);
    rim.position.set(-6, 4, -5);
    this.scene.add(rim);

    this.floor = new THREE.Mesh(new THREE.CircleGeometry(1, 48), this.mats.floor);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor, this.props);

    if (opts.interactive) {
      this.controls = new OrbitControls(this.camera, canvas);
      this.controls.enableZoom = false;
      this.controls.enablePan = false;
      this.controls.enableDamping = true;
      this.controls.minPolarAngle = 0.35;
      this.controls.maxPolarAngle = Math.PI / 2 - 0.04;
    }
  }

  setCharacter(c: Character) {
    if (this.athlete?.character === c) return;
    if (this.athlete) {
      this.scene.remove(this.athlete.group);
      this.athlete.dispose();
    }
    this.athlete = new Athlete(c, this.mats);
    this.scene.add(this.athlete.group);
  }

  /** Set the exercise: props, floor and a camera framing that fits the whole movement. */
  setExercise(anim: Animation) {
    this.anim = anim;
    this.hl = new Set(anim.highlight ?? []);
    const [lo, hi] = extentX(anim);
    this.cx = (lo + hi) / 2;
    const side = anim.view === "side";

    // Highest point reached during the movement (for framing).
    let top = 0;
    const total = cycleLength(anim);
    for (let s = 0; s < 16; s++) {
      const sk = buildSkeleton(poseAt(anim, (total * s) / 16).pose, anim.view);
      top = Math.max(top, sk.head[1] + HEAD_R + 3, sk.wristN[1] + 4, sk.wristF[1] + 4);
    }
    const width = (hi - lo + 24) * S;
    const height = (top + 12) * S;

    // Props.
    for (const c of [...this.props.children]) {
      this.props.remove(c);
      if (c instanceof THREE.Mesh) c.geometry.dispose();
    }
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w * S, h * S, d * S), mat);
      mesh.position.set(x * S, y * S, z * S);
      mesh.castShadow = mesh.receiveShadow = true;
      this.props.add(mesh);
    };
    for (const pr of anim.props ?? []) {
      if (pr.kind === "mat") box(hi - lo + 16, 0.8, 30, 0, 0.4, 0, this.mats.mat);
      else if (pr.kind === "box") box(pr.w, pr.h, 30, pr.x + pr.w / 2 - this.cx, pr.h / 2, 0, this.mats.prop);
      else if (pr.kind === "wall") box(5, 112, 56, pr.x - this.cx, 56, 0, this.mats.prop);
    }
    const r = Math.max(width, 3.2) * 0.62;
    this.floor.scale.set(r, r, 1);

    // Camera: three-quarter view (side exercises from the near side, front ones from the front).
    const dir = side ? new THREE.Vector3(0.5, 0.32, 1).normalize() : new THREE.Vector3(1, 0.3, 0.42).normalize();
    const target = new THREE.Vector3(0, height * 0.46, 0);
    const vfov = THREE.MathUtils.degToRad(this.camera.fov);
    const fitH = height / 2 / Math.tan(vfov / 2);
    const fitW = width / 2 / Math.tan(vfov / 2) / this.camera.aspect;
    const dist = Math.max(fitH, fitW) * 1.02 + 0.6;
    this.camera.position.copy(target).addScaledVector(dir, dist);
    this.camera.lookAt(target);
    if (this.controls) {
      this.controls.target.copy(target);
      this.controls.update();
    }
    this.sun.target.position.copy(target);
  }

  setPose(pose: Pose) {
    if (!this.anim || !this.athlete) return;
    const sk = buildSkeleton(pose, this.anim.view);
    this.athlete.update(lift(sk, this.cx, this.athlete.character), this.hl, !!this.anim.dumbbells);
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.controls?.update();
    this.renderer.render(this.scene, this.camera);
  }

  /** Back to the default camera angle. */
  resetView() {
    if (this.anim) this.setExercise(this.anim);
  }

  /** `turned` fires when the person starts dragging; the scene redraws itself while they drag. */
  onUserTurn(turned: () => void) {
    const c = this.controls;
    if (!c) return;
    let queued = false;
    c.addEventListener("start", turned);
    c.addEventListener("change", () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        this.render();
      });
    });
  }

  dispose() {
    this.controls?.dispose();
    this.athlete?.dispose();
    this.floor.geometry.dispose();
    for (const mat of Object.values(this.mats)) mat.dispose();
    this.renderer.dispose();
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
  const job = queue.then(() => {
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
