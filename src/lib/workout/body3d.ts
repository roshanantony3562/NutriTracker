/*
  Models the demo athlete's body (pure data: no WebGL, no files to download).

  The body is described as smoothly blended anatomical volumes (ribcage, glutes, quads, calves,
  delts...), turned into one continuous surface with surface nets, and bound to the bones of rig.ts.
  Extra half-angle bones at the shoulders, elbows, hips and knees keep the joints full when they bend.
  Outfits and colouring follow the user's reference videos (see LOOKS in render.ts). Each vertex also
  carries its resting position and which part it belongs to, so the shader in athleteShader.ts can
  paint sharp details (eyes, brows, lips, seams, fabric, hair) without any texture files.
*/
import { BufferAttribute, BufferGeometry, Color, Matrix4, Quaternion, Vector3 } from "three";
import { PART } from "./athleteShader";
import { type Character, LOOKS } from "./render";
import { ARM, BALL, BONES, type BoneName, LEG, restRig, SCALE, type Side } from "./rig";

type P3 = readonly [number, number, number];
type Sdf = (x: number, y: number, z: number) => number;

/* ---------- distance functions ---------- */
// Called millions of times while modelling: `Math.hypot` is many times slower than this.
const len3 = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Smooth union with blend width k. */
const join = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
/** Smooth subtraction of b from a. */
const carve = (a: number, b: number, k: number) => -join(-a, b, k);
const ball = (c: P3, r: number): Sdf => (x, y, z) => len3(x - c[0], y - c[1], z - c[2]) - r;
const egg = (c: P3, r: P3): Sdf => (x, y, z) => {
  const [px, py, pz] = [x - c[0], y - c[1], z - c[2]];
  const k0 = len3(px / r[0], py / r[1], pz / r[2]);
  const k1 = len3(px / (r[0] * r[0]), py / (r[1] * r[1]), pz / (r[2] * r[2]));
  return k1 < 1e-6 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1;
};
/** Tapered capsule from a (radius ra) to b (radius rb). */
const cone = (a: P3, b: P3, ra: number, rb: number): Sdf => {
  const [bx, by, bz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const bb = bx * bx + by * by + bz * bz || 1;
  return (x, y, z) => {
    const [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
    const h = clamp01((px * bx + py * by + pz * bz) / bb);
    return len3(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
  };
};
const box = (c: P3, half: P3, r: number): Sdf => (x, y, z) => {
  const [qx, qy, qz] = [Math.abs(x - c[0]) - half[0] + r, Math.abs(y - c[1]) - half[1] + r, Math.abs(z - c[2]) - half[2] + r];
  return len3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};
const blend = (k: number, ...fs: Sdf[]): Sdf => (x, y, z) => {
  let d = fs[0](x, y, z);
  for (let i = 1; i < fs.length; i++) d = join(d, fs[i](x, y, z), k);
  return d;
};

/* ---------- surface nets ---------- */
interface Surface {
  pos: number[];
  nor: number[];
  idx: number[];
}
/** The zero surface of `f` inside a box, as a smooth, indexed mesh. */
function* surface(f: Sdf, lo0: P3, hi: P3, h: number, mirrored = false): Generator<void, Surface> {
  // A mirrored shape (same at z and -z) only needs half the grid measured.
  const half = Math.ceil(hi[2] / h);
  const lo: P3 = mirrored ? [lo0[0], lo0[1], -half * h] : lo0;
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h - 1e-6) + 1);
  const [nx, ny, nz] = n;
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const g = new Float32Array(nx * ny * nz);
  // Coarse blocks far from the surface are filled in one go.
  const B = 4;
  const reach = B * h * 0.87 * 1.5 + h;
  const nk = mirrored ? half + 1 : nz;
  for (let k = 0; k < nk; k += B) {
    yield;
    for (let j = 0; j < ny; j += B)
      for (let i = 0; i < nx; i += B) {
        const c = f(lo[0] + (i + B / 2) * h, lo[1] + (j + B / 2) * h, lo[2] + (k + B / 2) * h);
        const far = Math.abs(c) > reach;
        for (let kk = k; kk < Math.min(k + B, nk); kk++)
          for (let jj = j; jj < Math.min(j + B, ny); jj++)
            for (let ii = i; ii < Math.min(i + B, nx); ii++) g[at(ii, jj, kk)] = far ? c : f(lo[0] + ii * h, lo[1] + jj * h, lo[2] + kk * h);
      }
  }
  if (mirrored) for (let k = nk; k < nz; k++) g.copyWithin(at(0, 0, k), at(0, 0, 2 * half - k), at(0, 0, 2 * half - k + 1));
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const cell = new Int32Array(nx * ny * nz).fill(-1);
  const e = h * 0.5;
  for (let k = 0; k < nz - 1; k++) {
    yield;
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) if (g[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] < 0) mask |= 1 << c;
        if (mask === 0 || mask === 255) continue;
        let [sx, sy, sz, m] = [0, 0, 0, 0];
        for (let a = 0; a < 8; a++)
          for (const bit of [1, 2, 4]) {
            const b = a | bit;
            if (b === a || !!(mask & (1 << a)) === !!(mask & (1 << b))) continue;
            const ga = g[at(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))];
            const gb = g[at(i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))];
            const t = ga / (ga - gb);
            sx += (a & 1) + (bit === 1 ? t : 0);
            sy += ((a >> 1) & 1) + (bit === 2 ? t : 0);
            sz += (a >> 2) + (bit === 4 ? t : 0);
            m++;
          }
        const [x, y, z] = [lo[0] + (i + sx / m) * h, lo[1] + (j + sy / m) * h, lo[2] + (k + sz / m) * h];
        cell[at(i, j, k)] = pos.length / 3;
        pos.push(x, y, z);
        // Slope from four samples on a tetrahedron.
        const [f1, f2, f3, f4] = [f(x + e, y - e, z - e), f(x - e, y - e, z + e), f(x - e, y + e, z - e), f(x + e, y + e, z + e)];
        const gx = f1 - f2 - f3 + f4;
        const gy = -f1 - f2 + f3 + f4;
        const gz = -f1 + f2 - f3 + f4;
        const l = len3(gx, gy, gz) || 1;
        nor.push(gx / l, gy / l, gz / l);
      }
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const s0 = g[at(i, j, k)] < 0;
        if (s0 !== g[at(i + 1, j, k)] < 0) quad(cell[at(i, j - 1, k - 1)], cell[at(i, j, k - 1)], cell[at(i, j, k)], cell[at(i, j - 1, k)], !s0);
        if (s0 !== g[at(i, j + 1, k)] < 0) quad(cell[at(i - 1, j, k - 1)], cell[at(i - 1, j, k)], cell[at(i, j, k)], cell[at(i, j, k - 1)], !s0);
        if (s0 !== g[at(i, j, k + 1)] < 0) quad(cell[at(i - 1, j - 1, k)], cell[at(i, j - 1, k)], cell[at(i, j, k)], cell[at(i - 1, j, k)], !s0);
      }
  return { pos, nor, idx };
}

/* ---------- assembling one skinned geometry ---------- */
type Weights = [BoneName, number][];
/** Which working-muscle glow a vertex belongs to: arms, legs, torso. */
type Zone = P3;

class Builder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private zone: number[] = [];
  private rough: number[] = [];
  private rest: number[] = [];
  private part: number[] = [];
  private si: number[] = [];
  private sw: number[] = [];
  private idx: number[] = [];

  add(s: Surface, part: number, color: string, rough: number, skin: (x: number, y: number, z: number) => { w: Weights; zone?: Zone }, place?: Matrix4, mirror = false, hidden?: Sdf) {
    const base = this.pos.length / 3;
    const c = new Color(color);
    const p = new Vector3();
    const q = new Vector3();
    const turn = place ? new Quaternion().setFromRotationMatrix(place) : null;
    const mz = mirror ? -1 : 1;
    for (let i = 0; i < s.pos.length; i += 3) {
      p.set(s.pos[i], s.pos[i + 1], s.pos[i + 2] * mz);
      q.set(s.nor[i], s.nor[i + 1], s.nor[i + 2] * mz);
      const { w, zone = [0, 0, 0] } = skin(p.x, p.y, p.z);
      this.rest.push(p.x, p.y, p.z);
      this.part.push(part);
      if (place && turn) {
        p.applyMatrix4(place);
        q.applyQuaternion(turn);
      }
      this.pos.push(p.x * SCALE, p.y * SCALE, p.z * SCALE);
      this.nor.push(q.x, q.y, q.z);
      this.col.push(c.r, c.g, c.b);
      this.zone.push(...zone);
      this.rough.push(rough);
      const top = w.filter((e) => e[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4);
      const sum = top.reduce((t, e) => t + e[1], 0) || 1;
      for (let k = 0; k < 4; k++) {
        this.si.push(top[k] ? BONES.indexOf(top[k][0]) : 0);
        this.sw.push(top[k] ? top[k][1] / sum : 0);
      }
    }
    for (let i = 0; i < s.idx.length; i += 3) {
      const [a, b, d] = [s.idx[i], s.idx[i + 1], s.idx[i + 2]];
      if (hidden && hidden(s.pos[a * 3], s.pos[a * 3 + 1], s.pos[a * 3 + 2]) < 0) continue;
      if (mirror) this.idx.push(base + a, base + d, base + b);
      else this.idx.push(base + a, base + b, base + d);
    }
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(this.col), 3));
    g.setAttribute("aZone", new BufferAttribute(new Float32Array(this.zone), 3));
    g.setAttribute("aRough", new BufferAttribute(new Float32Array(this.rough), 1));
    g.setAttribute("aRest", new BufferAttribute(new Float32Array(this.rest), 3));
    g.setAttribute("aPart", new BufferAttribute(new Float32Array(this.part), 1));
    g.setAttribute("skinIndex", new BufferAttribute(new Uint16Array(this.si), 4));
    g.setAttribute("skinWeight", new BufferAttribute(new Float32Array(this.sw), 4));
    g.setIndex(new BufferAttribute(new Uint32Array(this.idx), 1));
    return g;
  }
}

/* ---------- proportions ---------- */
const SHAPE = {
  female: {
    pelvis: [5.6, 6.2, 8.0],
    glute: 4.7,
    waist: [4.5, 8.5, 5.9],
    ribs: [5.4, 10, 7.2],
    delt: 3.0,
    arm: [2.6, 2.05, 2.15, 1.4],
    neck: [2.7, 2.35],
    thigh: [5.3, 3.3],
    calf: 3.0,
    ankle: 1.75,
    shorts: 0.36,
    head: 0.96,
  },
  male: {
    pelvis: [5.6, 6.2, 7.5],
    glute: 4.4,
    waist: [5.2, 9, 7.0],
    ribs: [6.5, 10.5, 8.8],
    delt: 3.9,
    arm: [3.5, 2.7, 2.95, 1.8],
    neck: [3.5, 3.15],
    thigh: [5.6, 3.6],
    calf: 3.35,
    ankle: 2.0,
    shorts: 0.72,
    head: 1.0,
  },
} as const;

export interface AthleteGeometry {
  body: BufferGeometry;
  openHands: BufferGeometry;
  fists: BufferGeometry;
}

/** Yields between parts so a phone can keep scrolling while the athlete is being modelled. */
function* build(character: Character): Generator<void, AthleteGeometry> {
  const F = SHAPE[character];
  const look = LOOKS[character];
  const fe = character === "female";
  const rest = restRig(character);
  // Model the right side (z > 0) and mirror it with |z|.
  const J = (k: "shoulder" | "elbow" | "wrist" | "hip" | "knee" | "ankle"): P3 => {
    const v = rest.joints[`${k}R`];
    return [v.x, v.y, v.z];
  };
  const [Sh, El, Wr, Hp, Kn, An] = [J("shoulder"), J("elbow"), J("wrist"), J("hip"), J("knee"), J("ankle")];
  const mix = (a: P3, b: P3, t: number, dx = 0, dz = 0): P3 => [a[0] + (b[0] - a[0]) * t + dx, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + dz];

  /* ----- body volumes ----- */
  const hips = blend(4, egg([-0.2, 50.5, 0], F.pelvis), egg([-2.6, 47.6, 3.9], [F.glute, F.glute * 1.05, F.glute * 0.92]));
  const torsoParts: Sdf[] = [
    hips,
    egg([0.2, 59, 0], F.waist),
    egg([-0.2, 69, 0], F.ribs),
    cone([-1.2, 79.2, 0.8], [-0.7, 76.6, Sh[2] - 1.2], fe ? 1.7 : 2.4, fe ? 2.0 : 2.8),
  ];
  if (!fe) torsoParts.push(egg([3.6, 71.4, 4.1], [3.0, 3.6, 4.6]), egg([-1.8, 67, 5.6], [3.6, 8, 3.4]));
  const bareTorso = blend(4.5, ...torsoParts);
  const bust = egg([3.9, 69.6, 3.1], [3.1, 3.0, 3.0]);
  const torso: Sdf = fe ? (x, y, z) => join(bareTorso(x, y, z), bust(x, y, z), 2.2) : bareTorso;
  const neck = cone([-0.9, 76.5, 0], [-0.3, 86, 0], F.neck[0], F.neck[1]);
  const trunk: Sdf = (x, y, z) => join(torso(x, y, z), neck(x, y, z), 3.5);

  const arm = blend(
    1.8,
    egg([Sh[0], Sh[1] - 0.6, Sh[2] + 0.5], [F.delt, F.delt * 1.15, F.delt]),
    cone(Sh, El, F.arm[0], F.arm[1]),
    cone(mix(Sh, El, 0.4, 0.75), mix(Sh, El, 0.72, 0.6), F.arm[0] * 0.78, F.arm[0] * 0.72), // biceps
    cone(mix(Sh, El, 0.3, -0.8), mix(Sh, El, 0.62, -0.6), F.arm[0] * 0.8, F.arm[0] * 0.7), // triceps
    cone(mix(El, Wr, 0.1), mix(El, Wr, 0.42), F.arm[2] * 0.95, F.arm[2] * 0.92),
    cone(mix(El, Wr, 0.35), mix(El, Wr, 1.04), F.arm[2] * 0.86, F.arm[3]),
  );
  const thighTop = F.thigh[0];
  const leg = blend(
    2.4,
    cone(Hp, Kn, thighTop, F.thigh[1]),
    cone(mix(Hp, Kn, 0.25, 1.2), mix(Hp, Kn, 0.72, 0.9), thighTop * 0.78, F.thigh[1] * 0.98), // quads
    cone(mix(Hp, Kn, 0.3, -1.3), mix(Hp, Kn, 0.75, -0.7), thighTop * 0.7, F.thigh[1] * 0.85), // hamstrings
    egg([Kn[0] + 0.6, Kn[1], Kn[2]], [F.thigh[1] * 0.92, F.thigh[1] * 1.1, F.thigh[1] * 0.88]),
    cone(Kn, An, F.thigh[1] * 0.86, F.ankle),
    egg(mix(Kn, An, 0.3, -1.25), [F.calf * 0.88, F.calf * 2.3, F.calf * 0.92]), // calf
  );
  const body: Sdf = (x, y, zz) => {
    const z = Math.abs(zz);
    return join(join(trunk(x, y, z), arm(x, y, z), 2.4), leg(x, y, z), 2.6);
  };

  /* ----- binding to the bones ----- */
  const armDir = new Vector3(El[0] - Sh[0], El[1] - Sh[1], El[2] - Sh[2]).normalize();
  const legDir = new Vector3(Kn[0] - Hp[0], Kn[1] - Hp[1], Kn[2] - Hp[2]).normalize();
  /** Splits u (0..1) over parent / half-angle / child bones. */
  const split = (u: number): P3 => [(1 - u) * (1 - u), 2 * u * (1 - u), u * u];
  const bind = (x: number, y: number, zz: number, armShare = 1): { w: Weights; zone: Zone } => {
    const z = Math.abs(zz);
    const s: Side = zz >= 0 ? "R" : "L";
    const w: Weights = [];
    const sa = (x - Sh[0]) * armDir.x + (y - Sh[1]) * armDir.y + (z - Sh[2]) * armDir.z;
    const sl = (x - Hp[0]) * legDir.x + (y - Hp[1]) * legDir.y + (z - Hp[2]) * legDir.z;
    const ua = y > 40 ? smooth(-3.4, 3, trunk(x, y, z) - arm(x, y, z)) * smooth(-3.5, 1.5, sa) * armShare : 0;
    const middle = smooth(0, 2.6 * (1 - smooth(5, 11, sl)) + 0.01, z);
    const ul = y < 58 ? smooth(-5, 8.5, sl) * middle : 0;
    const [a0, a1, a2] = split(ua);
    const [l0, l1, l2] = split(ul);
    const rest = a0 * l0;
    // Trunk: pelvis → lumbar → chest → neck → head.
    const b1 = smooth(50.5, 60, y);
    const b2 = smooth(59, 69.5, y);
    const b3 = smooth(77.2, 81.5, y) * smooth(5.5, 2.5, z);
    const b4 = smooth(82, 86, y);
    w.push(["pelvis", rest * (1 - b1)], ["lumbar", rest * b1 * (1 - b2)], ["chest", rest * b2 * (1 - b3)], ["neck", rest * b3 * (1 - b4)], ["head", rest * b3 * b4]);
    // Arm, with the elbow's half bone.
    const e = split(smooth(ARM.upper - 3.4, ARM.upper + 3.4, sa));
    w.push([`shoulder${s}`, a1], [`upper${s}`, a2 * e[0]], [`elbow${s}`, a2 * e[1]], [`fore${s}`, a2 * e[2]]);
    // Leg, with the knee's half bone.
    const k = split(smooth(LEG.thigh - 4.2, LEG.thigh + 4.2, sl));
    w.push([`hip${s}`, l1 * a0], [`thigh${s}`, l2 * k[0] * a0], [`knee${s}`, l2 * k[1] * a0], [`shin${s}`, l2 * k[2] * a0]);
    return { w, zone: [smooth(0.25, 0.9, ua), smooth(0.35, 0.9, ul), (1 - smooth(0.1, 0.6, ua)) * smooth(52, 57, y) * (1 - smooth(76, 80, y))] };
  };

  const skin = (x: number, y: number, z: number) => bind(x, y, z);
  // The top hangs from the chest: its armholes barely follow the arms.
  const topSkin = (x: number, y: number, z: number) => bind(x, y, z, 0.3);

  const out = new Builder();
  const reachZ = Math.max(Wr[2] + 4, An[2] + 5);
  const skinHi: P3 = [9.5, 87, reachZ];
  /* ----- kit ----- */
  const armhole = fe ? 4.5 : 5.2;
  const SLEEVE = 11.5; // along the upper arm
  const along = (x: number, y: number, z: number) => (x - Sh[0]) * armDir.x + (y - Sh[1]) * armDir.y + (z - Sh[2]) * armDir.z;
  const HEM = fe ? 53.6 : 50.6;
  const topCut: Sdf = (x, y, z) => {
    if (!fe) {
      // T-shirt: round neck, sleeves to the middle of the upper arm.
      const neckline = egg([1.2, 81.6, 0], [5.6, 4.6, 4.9])(x, y, z);
      const onArm = arm(x, y, z) < trunk(x, y, z);
      return Math.max(-neckline, HEM - y - (onArm ? 30 : 0), onArm ? along(x, y, z) - SLEEVE : -9);
    }
    const scoop = egg([4.6, 80.5, 0], [6.4, 7.0, 4.6])(x, y, z);
    const nape = egg([-3.4, 81.8, 0], [4.5, 4.4, 4.1])(x, y, z);
    // The armhole is an oval around the shoulder, cut across the body.
    const hole = (Math.hypot((x - Sh[0]) / 1.05, (y - Sh[1] + 1.2) / 1.35) - armhole) * 0.8;
    const sleeve = Math.max(hole, Sh[2] - (fe ? 2.1 : 2.4) - z);
    // ...and the cloth stops where the arm begins.
    return Math.max(-scoop, -nape, -sleeve, HEM - y, (trunk(x, y, z) - arm(x, y, z) - 0.2) * 0.6);
  };
  const clothTorso: Sdf = fe ? (x, y, z) => join(bareTorso(x, y, z), bust(x, y, z), 3.4) : torso;
  /** Soft cloth folds: slanted ripples that fade in towards the waist. */
  const folds = (x: number, y: number, z: number) => {
    const bend = 1.3 * Math.sin(z * 0.42 + x * 0.25) + 0.9 * Math.sin(x * 0.6 - y * 0.22 + 1.7);
    return 0.6 * Math.sin(y * 1.05 + z * 0.24 + bend) + 0.4 * Math.sin(y * 0.62 - z * 0.38 + 1.4 * bend + 2);
  };
  const top: Sdf = (x, y, zz) => {
    const z = Math.abs(zz);
    // The T-shirt hangs a little away from the waist and the sleeves; the tank top follows the body.
    const ease = fe ? 0.6 : 0.62 + 0.95 * smooth(64, 52, y) * smooth(24, 14, z) + 0.45 * smooth(4, SLEEVE, along(x, y, z)) * smooth(3, 0, arm(x, y, z)) + 0.2 * folds(x, y, z) * smooth(74, 60, y);
    const cloth = fe ? clothTorso(x, y, z) : y < 57 ? join(clothTorso(x, y, z), hips(x, y, z), 3) : clothTorso(x, y, z);
    return -join(-(join(cloth, arm(x, y, z), 2.4) - ease), -topCut(x, y, z), 0.5);
  };
  yield;
  out.add(yield* surface(top, fe ? [-9.5, 52, -13] : [-10.5, 49, -24], fe ? [10, 82, 13] : [10.5, 84, 24], 0.6, true), PART.top, look.top, fe ? 0.55 : 0.86, fe ? topSkin : skin);

  const shortsEnd = LEG.thigh * F.shorts + 1.5;
  const shorts: Sdf = (x, y, zz) => {
    const z = Math.abs(zz);
    const sl = (x - Hp[0]) * legDir.x + (y - Hp[1]) * legDir.y + (z - Hp[2]) * legDir.z;
    const flare = 0.75 + 0.5 * smooth(2, shortsEnd, sl) + 0.13 * folds(x * 1.2, y * 0.8, z) * smooth(0, 6, sl);
    const d = join(hips(x, y, z), Math.max(leg(x, y, z), sl - shortsEnd - 6), 3.4) - flare;
    const waist = join(d, egg([0.2, 59, 0], F.waist)(x, y, z) - 0.8, 3);
    const cuff = 0.35 * smooth(shortsEnd - 2.1, shortsEnd - 1.8, sl); // turned-up hem
    return -join(-(waist - cuff), -Math.max(y - 54.6, sl - shortsEnd), 0.5);
  };
  // She wears leggings, which are painted on the skin-tight body itself.
  if (!fe) out.add(yield* surface(shorts, [-10, 26, -20], [10, 56, 20], 0.66, true), PART.shorts, look.bottom, 0.82, skin);
  const band: Sdf = (x, y, zz) => {
    const z = Math.abs(zz);
    const d = join(hips(x, y, z), egg([0.2, 59, 0], F.waist)(x, y, z), 4.5) - 0.75;
    return -join(-d, -(Math.abs(y - 53.2) - 1.7), 0.4);
  };
  if (fe) out.add(yield* surface(band, [-9, 50, -11], [9, 57, 11], 0.5, true), PART.plain, look.bottom, 0.6, skin);
  yield;
  // Skin well inside the kit is left out: it can't be seen and must never show through a fold.
  const covered: Sdf = (x, y, zz) => {
    const z = Math.abs(zz);
    const sl = (x - Hp[0]) * legDir.x + (y - Hp[1]) * legDir.y + (z - Hp[2]) * legDir.z;
    if (!fe && y > 55) return Math.max(topCut(x, y, z) + 1.9, along(x, y, z) - SLEEVE + 2);
    if (arm(x, y, z) < Math.min(leg(x, y, z), trunk(x, y, z)) + 1) return 1; // never the arms
    if (y < 55) return !fe && y < 54 ? sl - shortsEnd + 2 : 1;
    return topCut(x, y, z) + 1.9;
  };
  out.add(yield* surface(body, [-9.5, 2, -reachZ], skinHi, 0.85, true), fe ? PART.leggings : PART.skin, look.skin, 0.52, skin, undefined, false, covered);
  yield;
  /* ----- head (its own frame: origin at the top of the neck, x forwards) ----- */
  const place = (bone: BoneName) => new Matrix4().compose(rest.bones[bone].pos, rest.bones[bone].rot, new Vector3(1, 1, 1));
  const headAt = place("head").multiply(new Matrix4().makeScale(F.head, F.head, F.head));
  const cranium = egg([-0.7, 7.7, 0], [5.1, 4.9, 4.15]);
  const face = blend(
    1.6,
    cranium,
    egg([1.2, 4.6, 0], [3.1, 4.3, 3.15]),
    egg([fe ? 1.7 : 1.8, 1.7, 0], fe ? [2.2, 1.5, 1.8] : [2.4, 1.7, 2.3]), // jaw and chin
  );
  const headSdf: Sdf = (x, y, zz) => {
    const z = Math.abs(zz);
    let d = face(x, y, z);
    d = join(d, cone([3.7, 7.3, 0], [3.5, 7.0, 2.3], 0.75, 0.6)(x, y, z), 1.0); // brow
    d = carve(d, egg([4.9, 6.1, 1.65], [0.95, 0.75, 1.05])(x, y, z), 1.0); // eye sockets
    d = join(d, egg([3.55, 6.05, 1.6], [0.62, 0.55, 0.85])(x, y, z), 0.35); // eyelids
    d = join(d, cone([4.05, 6.5, 0], [5.15, 4.6, 0], 0.42, 0.62)(x, y, z), 0.55); // nose
    d = join(d, ball([4.35, 4.35, 0.5], 0.42)(x, y, z), 0.5);
    d = join(d, cone([4.12, 3.25, 0], [3.55, 3.2, 0.95], 0.42, 0.22)(x, y, z), 0.35); // lips
    d = join(d, cone([4.0, 2.6, 0], [3.5, 2.65, 0.8], 0.44, 0.22)(x, y, z), 0.35);
    const ear = carve(egg([-0.6, 5.6, 3.75], [1.15, 1.65, 0.6])(x, y, z), egg([-0.35, 5.7, 4.4], [0.6, 1.0, 0.45])(x, y, z), 0.3);
    return join(d, ear, 0.4);
  };
  out.add(yield* surface(headSdf, [-7, -1, -5.6], [7, 13.6, 5.6], 0.3, true), PART.face, look.skin, 0.5, () => ({ w: [["head", 1]] }), headAt);
  yield;
  const hair: Sdf = (x, y, zz) => {
    const z = Math.abs(zz);
    // Hairline: across the forehead, down the temples in front of the ears, round behind them to the nape.
    const front = x - (fe ? 3.2 : 3.0) + Math.max(0, 9.3 - y) * (fe ? 1.0 : 0.85) - Math.max(0, y - 9.3) * 1.1;
    const ears = Math.min(x + 1.5, 7.4 - y); // below the ear tops, hair stays behind the ears
    const nape = (fe ? 2.6 : 3.0) - y;
    const cut = Math.max(front * 0.6, ears * 0.8, nape * 0.8);
    // Thin at the hairline, fuller towards the crown.
    const full = 0.1 + (fe ? 0.42 : 0.5) * smooth(0.2, -2.6, cut) + (fe ? 0 : 0.5 * smooth(9.5, 12.5, y) * smooth(-3, 2.5, x));
    const shell = join(cranium(x, y, z), egg([-1.9, 6.0, 0], [3.7, 4.2, 3.6])(x, y, z), 1.5) - full;
    return -join(-shell, -cut, 0.35);
  };
  out.add(yield* surface(hair, [-8, 1, -6], [7, 14.4, 6], 0.32, true), PART.hair, look.hair, 0.55, () => ({ w: [["head", 1]] }), headAt);
  if (fe) {
    // Ponytail in its own frame: hangs along -y from the tie.
    const tail = blend(1.2, cone([0, 0.6, 0], [-0.9, -3.0, 0.1], 1.0, 1.95), cone([-0.9, -3.0, 0.1], [-0.1, -7.0, -0.3], 1.95, 1.65), cone([-0.1, -7.0, -0.3], [-0.7, -10.2, 0.2], 1.65, 1.0), cone([-0.7, -10.2, 0.2], [0.4, -12.6, 0], 1.0, 0.25));
    out.add(yield* surface(tail, [-4, -14, -3], [4, 3, 3], 0.36), PART.hair, look.hair, 0.55, () => ({ w: [["tail", 1]] }), place("tail"));
    const tie = egg([-4.75, 9.3, 0], [0.95, 1.5, 1.5]);
    out.add(yield* surface(tie, [-7, 7, -3], [-3, 12, 3], 0.3), PART.plain, look.trim, 0.6, () => ({ w: [["head", 1]] }), headAt);
  }

  yield;
  /* ----- trainers (origin at the ankle, x towards the toes) ----- */
  const outline = (x: number, z: number, grow: number) => {
    const a = cone([-1.9, 0, 0], [5.4, 0, 0.35], 2.0 + grow, 2.55 + grow)(x, 0, z);
    return join(a, cone([5.4, 0, 0.35], [8.2, 0, -0.1], 2.5 + grow, 1.75 + grow)(x, 0, z), 0.8);
  };
  const sole: Sdf = (x, y, z) => {
    const spring = Math.max(0, x - 6.5) * 0.12 + Math.max(0, -2.4 - x) * 0.15; // toe and heel curve up
    return -join(-outline(x, z, 0.15), -(Math.abs(y + 2.35 - spring) - 0.65), 0.45);
  };
  const upperShoe = blend(
    1.6,
    cone([-1.7, -0.8, 0], [-0.3, 1.6, 0], 2.0, F.ankle + 0.55),
    cone([-0.4, 0.4, 0], [4.6, -1.0, 0.2], F.ankle + 0.55, 1.75),
    cone([4.4, -1.2, 0.3], [8.0, -1.55, -0.1], 1.95, 1.3),
    egg([5.4, -1.5, 0.35], [3.2, 1.6, 2.45]),
  );
  const shoe: Sdf = (x, y, z) => Math.max(-join(-upperShoe(x, y, z), -outline(x, z, 0.05), 0.6), -2.3 - y, y - 2.6 - x * 0.12);
  const laces: Sdf = (x, y, z) => {
    let d = 9;
    for (let i = 0; i < 4; i++) d = Math.min(d, Math.abs(x - 1.7 - i * 0.95 - (y + 1) * 0.35) - 0.17);
    const collar = Math.abs(y - 2.2 - x * 0.12) - 0.24;
    return Math.max(upperShoe(x, y, z) - 0.17, Math.min(Math.max(d, Math.abs(z - 0.15) - 1.25, -y - 1.4, 0.9 - x), collar));
  };
  const footSkin = (s: Side) => (x: number) => {
    const t = smooth(BALL[0] - 1.6, BALL[0] + 1.4, x);
    return { w: [[`foot${s}`, 1 - t], [`toes${s}`, t]] as Weights };
  };
  const shoeParts = [
    { s: yield* surface(sole, [-5.5, -3.6, -4], [11.5, 0, 4], 0.4), p: PART.sole, c: look.sole, r: 0.6 },
    { s: yield* surface(shoe, [-5.5, -3, -4], [11, 4, 4], 0.4), p: PART.shoe, c: look.shoe, r: 0.62 },
    { s: yield* surface(laces, [-4, -2, -4], [7, 4, 4], 0.26), p: PART.plain, c: look.sole, r: 0.7 },
  ];
  // Foot bones have y = up, x = forwards.
  for (const s of ["R", "L"] as const) for (const p of shoeParts) out.add(p.s, p.p, p.c, p.r, footSkin(s), place(`foot${s}`), s === "L");

  yield;
  /* ----- hands (origin at the wrist, y along the fingers, x towards the thumb, palm on +z for the right hand) ----- */
  const hs = fe ? 0.9 : 1.05;
  const wristStub = cone([0, -1.4, 0], [0, 1, 0], F.arm[3] / hs, 1.35);
  const finger = (x: number, len: number): Sdf => blend(0.3, cone([x, 4.6, 0], [x * 1.12, 4.6 + len * 0.5, 0.15], 0.52, 0.48), cone([x * 1.12, 4.6 + len * 0.5, 0.15], [x * 1.14, 4.6 + len, 0.75], 0.48, 0.36));
  const open: Sdf = (() => {
    const palm = blend(1.2, wristStub, box([0, 3.1, 0], [1.95, 2.0, 0.72], 0.65));
    const fingers = [finger(1.45, 3.0), finger(0.5, 3.5), finger(-0.45, 3.2), finger(-1.35, 2.5)];
    const thumb = blend(0.4, cone([1.3, 1.7, 0.2], [2.5, 3.3, 0.7], 0.75, 0.58), cone([2.5, 3.3, 0.7], [2.75, 4.9, 1.0], 0.56, 0.4));
    return (x, y, z) => {
      let d = palm(x, y, z);
      let g = 99;
      for (const f of fingers) g = Math.min(g, f(x, y, z));
      d = join(d, g, 0.6);
      return join(d, thumb(x, y, z), 0.7);
    };
  })();
  const fist: Sdf = (() => {
    const palm = blend(1.1, wristStub, box([0, 2.9, 0], [1.95, 1.8, 0.85], 0.7));
    const rolls = [1.4, 0.48, -0.46, -1.35].map((x) => blend(0.4, cone([x, 4.3, 0.1], [x, 4.7, 1.5], 0.56, 0.54), cone([x, 4.7, 1.5], [x, 3.0, 2.3], 0.54, 0.5)));
    const thumb = blend(0.4, cone([1.5, 1.9, 0.5], [2.1, 3.1, 1.7], 0.7, 0.58), cone([2.1, 3.1, 1.7], [0.7, 3.5, 2.8], 0.56, 0.46));
    return (x, y, z) => {
      let g = 99;
      for (const f of rolls) g = Math.min(g, f(x, y, z));
      return join(join(palm(x, y, z), g, 0.5), thumb(x, y, z), 0.45);
    };
  })();
  const hands = function* (f: Sdf, hiY: number): Generator<void, BufferGeometry> {
    const mesh = yield* surface(f, [-3.2, -3.2, -2.4], [3.8, hiY, 3.9], 0.27);
    const b = new Builder();
    for (const s of ["R", "L"] as const)
      b.add(mesh, PART.skin, look.skin, 0.5, () => ({ w: [[`hand${s}`, 1]], zone: [0.6, 0, 0] }), place(`hand${s}`).multiply(new Matrix4().makeScale(hs, hs, hs)), s === "L");
    return b.build();
  };

  const openHands = yield* hands(open, 9.4);
  yield;
  return { body: out.build(), openHands, fists: yield* hands(fist, 6.2) };
}

/** Each athlete is modelled once and shared by every canvas on the page. */
const ready = new Map<Character, AthleteGeometry>();
const pending = new Map<Character, Promise<AthleteGeometry>>();

export function prepareAthlete(character: Character): Promise<AthleteGeometry> {
  let p = pending.get(character);
  if (!p) {
    p = (async () => {
      const job = build(character);
      let since = performance.now();
      for (;;) {
        const step = job.next();
        if (step.done) {
          ready.set(character, step.value);
          return step.value;
        }
        if (performance.now() - since < 12) continue;
        await new Promise((r) => setTimeout(r));
        since = performance.now();
      }
    })();
    pending.set(character, p);
  }
  return p;
}

/** The finished model; call after `prepareAthlete` has resolved. */
export function athleteGeometry(character: Character): AthleteGeometry {
  const g = ready.get(character);
  if (!g) throw new Error("The athlete has not been prepared yet");
  return g;
}
