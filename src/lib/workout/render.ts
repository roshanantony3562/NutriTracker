/*
  Turns a skeleton into SVG drawing primitives (pure). The React component and the
  preview script both draw from this, so what the tests and previews check is what users see.

  The figure is a filled athlete dressed like the 3D one, after the user's reference videos: a coral
  top, charcoal leggings and white and teal trainers with a brown ponytail (female), or a white
  T-shirt, khaki shorts and pale canvas shoes with short dark hair (male).
  Working muscles get a soft warm glow so they stay visible without clashing with the clothes.
*/
import { type Animation, type Skeleton, type Vec, VIEW } from "./figure";

export type Character = "female" | "male";
export const CHARACTERS: readonly Character[] = ["female", "male"];
export const isCharacter = (v: unknown): v is Character => v === "female" || v === "male";

export type Prim =
  | { k: "line"; d: [Vec, Vec]; w: number; c: string }
  | { k: "poly"; pts: Vec[]; w: number; c: string }
  | { k: "path"; d: string; w: number; c: string }
  | { k: "fill"; d: string; fill: string }
  | { k: "circle"; at: Vec; r: number; fill: string }
  | { k: "rect"; x: number; y: number; w: number; h: number; fill: string; stroke?: string; rx?: number }
  | { k: "ellipse"; at: Vec; rx: number; ry: number; fill: string };

export const FIGURE_COLORS = {
  /** Edge light on the working muscles (3D) and the halo behind them (2D). */
  work: "#ff4a1c",
  glow: "#ffcbb3",
  ground: "#d8d4cf",
  prop: "#f1efec",
  propLine: "#c9c3bd",
  band: "#d9472b",
  mat: "#e9f5d0",
  shadow: "rgba(16,27,45,0.12)",
  weight: "#3a4256",
  weightEnd: "#262d3d",
} as const;

export interface Look {
  skin: string;
  skinFar: string;
  hair: string;
  brow: string;
  lip: string;
  iris: string;
  top: string;
  topFar: string;
  bottom: string;
  bottomFar: string;
  /** Side panels, waistband and cuffs. */
  trim: string;
  shoe: string;
  shoeFar: string;
  sole: string;
  /** Heel and toe of the trainers. */
  accent: string;
}

export const LOOKS: Record<Character, Look> = {
  female: {
    skin: "#cd9c82",
    skinFar: "#b88468",
    hair: "#2e1d15",
    brow: "#33211a",
    lip: "#b75f59",
    iris: "#4a2f20",
    top: "#f27a62",
    topFar: "#cc5e49",
    bottom: "#4a4e58",
    bottomFar: "#383b44",
    trim: "#2d3038",
    shoe: "#e4e6e5",
    shoeFar: "#d3d7d6",
    sole: "#fafafa",
    accent: "#12705f",
  },
  male: {
    skin: "#b9866c",
    skinFar: "#a87357",
    hair: "#14100e",
    brow: "#1f1916",
    lip: "#a5675a",
    iris: "#4b3a2a",
    top: "#dcdad5",
    topFar: "#d3d0ca",
    bottom: "#9d865c",
    bottomFar: "#816d49",
    trim: "#8a7550",
    shoe: "#cfcfc3",
    shoeFar: "#b4b4a8",
    sole: "#f1f0ea",
    accent: "#bdbdb0",
  },
};

/* Body proportions per character (world units; the skeleton itself is shared). */
export const BUILD = {
  female: {
    leg: [6.6, 4.3, 2.6],
    arm: [3.6, 2.8, 2.0],
    neck: 2.8,
    shortsLen: 1,
    // Side-view torso half-widths along the spine (t: 0 = hip, 1 = neck), front and back of the body.
    front: [[0, 7.2], [0.3, 5.8], [0.58, 6.4], [0.72, 8.2], [0.86, 6.6], [1, 3.8]] as [number, number][],
    back: [[0, 8.4], [0.3, 6.0], [0.7, 6.4], [0.9, 6.2], [1, 4.0]] as [number, number][],
    // Front-view half-widths: shoulders, waist, hips.
    frontWidths: { shoulder: 10.4, waist: 7.0, hip: 9.8 },
  },
  male: {
    leg: [6.8, 4.7, 2.9],
    arm: [4.5, 3.3, 2.3],
    neck: 3.5,
    shortsLen: 0.76,
    front: [[0, 6.6], [0.35, 6.9], [0.72, 8.6], [0.9, 8.0], [1, 4.4]] as [number, number][],
    back: [[0, 6.8], [0.35, 6.4], [0.75, 8.6], [0.92, 8.6], [1, 4.6]] as [number, number][],
    frontWidths: { shoulder: 12.4, waist: 8.4, hip: 8.8 },
  },
} as const;

export const HEAD_R = 7.2;

/* ---------- small vector helpers (world space) ---------- */
const add = (a: Vec, b: Vec, s = 1): Vec => [a[0] + b[0] * s, a[1] + b[1] * s];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1]];
const norm = (a: Vec): Vec => {
  const l = Math.hypot(a[0], a[1]) || 1;
  return [a[0] / l, a[1] / l];
};
const left = (a: Vec): Vec => [-a[1], a[0]];
const lerp = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const r1 = (n: number) => Math.round(n * 10) / 10;

function table(tb: readonly (readonly [number, number])[], t: number): number {
  if (t <= tb[0][0]) return tb[0][1];
  for (let i = 1; i < tb.length; i++) {
    if (t <= tb[i][0]) {
      const [t0, v0] = tb[i - 1];
      const [t1, v1] = tb[i];
      return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
    }
  }
  return tb[tb.length - 1][1];
}

/** World → viewBox coordinates. `cx` is the world x shown at the centre. */
export function toView(p: Vec, cx: number): Vec {
  return [Math.round((p[0] - cx + VIEW.w / 2) * 10) / 10, Math.round((VIEW.ground - p[1]) * 10) / 10];
}

export function drawFigure(sk: Skeleton, anim: Animation, cx: number, extent: [number, number], character: Character = "female"): Prim[] {
  const v = (p: Vec) => toView(p, cx);
  const B = BUILD[character];
  const C = { ...FIGURE_COLORS, ...LOOKS[character] };
  const fe = character === "female";
  const hl = new Set(anim.highlight ?? []);
  const front = anim.view === "front";
  const out: Prim[] = [];

  const path = (pts: Vec[]) => `M${pts.map((p) => v(p).join(" ")).join(" L")} Z`;
  const fill = (pts: Vec[], color: string) => out.push({ k: "fill", d: path(pts), fill: color });
  const dot = (at: Vec, r: number, color: string) => out.push({ k: "circle", at: v(at), r: r1(r), fill: color });
  const seg = (a: Vec, b: Vec, w: number, color: string) => out.push({ k: "line", d: [v(a), v(b)], w: r1(w), c: color });

  /** A tapered, round-ended segment: one quad plus a disc at each end. */
  const capsule = (a: Vec, b: Vec, ra: number, rb: number, color: string) => {
    const n = left(norm(sub(b, a)));
    fill([add(a, n, ra), add(b, n, rb), add(b, n, -rb), add(a, n, -ra)], color);
    dot(a, ra, color);
    dot(b, rb, color);
  };
  const limb = (pts: Vec[], radii: readonly number[], color: string, grow = 0) => {
    for (let i = 0; i < pts.length - 1; i++) capsule(pts[i], pts[i + 1], radii[i] + grow, radii[i + 1] + grow, color);
  };

  /* ---------- floor, props, shadow ---------- */
  for (const pr of anim.props ?? []) {
    if (pr.kind === "mat") {
      const [lo, hi] = extent;
      const a = v([lo - 6, 0]);
      const b = v([hi + 6, 0]);
      out.push({ k: "rect", x: a[0], y: VIEW.ground - 1.5, w: b[0] - a[0], h: 3.5, fill: C.mat, rx: 1.75 });
    }
  }
  out.push({ k: "line", d: [[4, VIEW.ground + 2], [VIEW.w - 4, VIEW.ground + 2]], w: 1.5, c: C.ground });
  out.push({ k: "ellipse", at: [v(sk.hip)[0], VIEW.ground + 2], rx: 26, ry: 3, fill: C.shadow });
  for (const pr of anim.props ?? []) {
    if (pr.kind === "box" || pr.kind === "bench") {
      const tl = v([pr.x, pr.h]);
      out.push({ k: "rect", x: tl[0], y: tl[1], w: pr.w, h: pr.h + 2, fill: C.prop, stroke: C.propLine, rx: 2.5 });
    } else if (pr.kind === "wall") {
      const top = v([pr.x, 112]);
      out.push({ k: "rect", x: top[0] - 3, y: top[1], w: 6, h: VIEW.ground + 2 - top[1], fill: C.prop, stroke: C.propLine, rx: 1.5 });
    } else if (pr.kind === "bar") {
      const half = anim.view === "front" ? 34 : 1.2;
      out.push({ k: "line", d: [v([pr.x - half, pr.y]), v([pr.x + half, pr.y])], w: 3.2, c: C.weight });
    }
  }

  /* ---------- body parts ---------- */
  const legPts = (n: boolean): Vec[] => (n ? [sk.hipN, sk.kneeN, sk.ankleN] : [sk.hipF, sk.kneeF, sk.ankleF]);
  const armPts = (n: boolean): Vec[] => (n ? [sk.shoulderN, sk.elbowN, sk.wristN] : [sk.shoulderF, sk.elbowF, sk.wristF]);

  const leg = (near: boolean, tone: "near" | "far") => {
    const pts = legPts(near);
    const far = tone === "far";
    if (hl.has("legs")) limb(pts, B.leg, C.glow, 1.3);
    limb(pts, B.leg, far ? C.skinFar : C.skin);
    if (fe) {
      // Leggings down to the ankle.
      const cuff = lerp(pts[1], pts[2], 0.84);
      const c = far ? C.bottomFar : C.bottom;
      capsule(pts[0], pts[1], B.leg[0] + 0.3, B.leg[1] + 0.2, c);
      capsule(pts[1], cuff, B.leg[1] + 0.2, B.leg[2] + 0.3, c);
      shoe(near ? sk.ankleN : sk.ankleF, near ? sk.toeN : sk.toeF, far);
      return;
    }
    // Shorts to just above the knee.
    const end = lerp(pts[0], pts[1], B.shortsLen);
    const rEnd = B.leg[0] + (B.leg[1] - B.leg[0]) * B.shortsLen;
    const loose = front ? 0.4 : 1;
    capsule(pts[0], end, B.leg[0] + loose, rEnd + loose * 0.8, far ? C.bottomFar : C.bottom);
    shoe(near ? sk.ankleN : sk.ankleF, near ? sk.toeN : sk.toeF, far);
  };

  const shoe = (ankle: Vec, toe: Vec, far: boolean) => {
    const f = norm(sub(toe, ankle));
    let down = left(f);
    if (down[1] > 0) down = [-down[0], -down[1]];
    const heel = add(ankle, f, -2.2);
    const tip = add(toe, f, 0.6);
    capsule(heel, tip, 2.6, 2.0, far ? C.shoeFar : C.shoe);
    dot(ankle, 2.6, far ? C.shoeFar : C.shoe);
    // Heel patch, sole and laces.
    dot(add(heel, down, -0.3), 1.9, C.accent);
    seg(add(heel, down, 2.1), add(tip, down, 1.6), 1.7, C.sole);
    for (const t of [0.5, 0.72]) {
      const p = add(lerp(heel, tip, t), down, -1.9);
      seg(add(p, f, -0.9), add(p, f, 0.5), 0.8, C.sole);
    }
  };

  const arm = (near: boolean, tone: "near" | "far") => {
    const pts = armPts(near);
    const far = tone === "far";
    if (hl.has("arms")) limb(pts, B.arm, C.glow, 1.3);
    limb(pts, B.arm, far ? C.skinFar : C.skin);
    // Hand: a slightly wider rounded end past the wrist.
    const fore = norm(sub(pts[2], pts[1]));
    capsule(pts[2], add(pts[2], fore, 3), B.arm[2] + 0.5, B.arm[2] + 0.2, far ? C.skinFar : C.skin);
    // T-shirt sleeve.
    if (!fe) capsule(pts[0], lerp(pts[0], pts[1], 0.5), B.arm[0] + 0.6, B.arm[0] + 0.5, far ? C.topFar : C.top);
  };

  const dumbbell = (w: Vec) => {
    const [x, y] = v(w);
    out.push(
      { k: "line", d: [[x - 4.5, y], [x + 4.5, y]], w: 2.4, c: C.weight },
      { k: "rect", x: x - 7, y: y - 3.8, w: 3.4, h: 7.6, fill: C.weightEnd, rx: 1 },
      { k: "rect", x: x + 3.6, y: y - 3.8, w: 3.4, h: 7.6, fill: C.weightEnd, rx: 1 },
    );
  };

  const elastic = () => {
    if (!anim.band) return;
    const [n, f] = [v(sk.wristN), v(sk.wristF)];
    const line = (a: Vec, b: Vec) => out.push({ k: "line", d: [a, b], w: 1.8, c: C.band });
    if (anim.band === "hands") line(n, f);
    else if (anim.band === "back") {
      const back = v(lerp(sk.hip, sk.neck, 0.78));
      line(n, back);
      line(back, f);
    }
    else {
      line(n, v([sk.ankleN[0], sk.ankleN[1] - 2]));
      line(f, v([sk.ankleF[0], sk.ankleF[1] - 2]));
    }
  };

  /* ---------- head ---------- */
  const up = norm(sub(sk.head, sk.neck));
  const fwd: Vec = [up[1], -up[0]]; // the way the face looks in side view
  const head = (sideView: boolean) => {
    // Drawn a little closer to the shoulders than the skeleton's head point: a shorter, sturdier neck.
    const h = add(sk.neck, up, HEAD_R + 2.4);
    if (sideView) {
      if (character === "female") {
        // Ponytail behind the head, with its tie.
        const p0 = add(add(h, fwd, -HEAD_R * 0.86), up, HEAD_R * 0.45);
        const p1 = add(add(p0, fwd, -4.2), up, -3.4);
        const p2 = add(add(p1, fwd, -0.6), up, -6.2);
        limb([p0, p1, p2], [2.9, 2.3, 0.7], C.hair);
        capsule(add(add(p0, fwd, -0.4), up, 1.6), add(add(p0, fwd, -1.0), up, -1.7), 1.15, 1.15, C.trim);
      }
      capsule(add(sk.neck, up, -2), add(add(h, up, -3), fwd, 0.6), B.neck + 0.4, B.neck, C.skin);
      dot(add(add(h, fwd, -0.7), up, 0.9), HEAD_R + 0.2, C.hair); // hair: shows as the top/back crescent
      dot(add(add(h, fwd, 0.6), up, -0.6), HEAD_R - 0.6, C.skin); // face and skull
      dot(add(add(h, fwd, 2.1), up, -3.2), 3.9, C.skin); // jaw
      // Nose and the brow line of the profile.
      fill([add(add(h, fwd, HEAD_R - 0.6), up, 0.6), add(add(h, fwd, HEAD_R + 1.4), up, -1.2), add(add(h, fwd, HEAD_R - 0.4), up, -1.9)], C.skin);
      if (character === "male") {
        // Short hair: a flat, slightly raised top that ends above the forehead.
        capsule(add(add(h, fwd, -3.2), up, HEAD_R - 1.2), add(add(h, fwd, 3.4), up, HEAD_R - 0.5), 1.8, 1.4, C.hair);
      } else {
        // A swept fringe line.
        capsule(add(add(h, fwd, -0.8), up, HEAD_R - 0.4), add(add(h, fwd, 4.6), up, HEAD_R - 2.4), 1.4, 0.7, C.hair);
      }
    } else {
      const side = norm(sub(sk.shoulderF, sk.shoulderN));
      if (character === "female") {
        // The ponytail peeks out beside the neck in front view.
        const p0 = add(add(h, side, HEAD_R * 0.75), up, HEAD_R * 0.2);
        limb([p0, add(add(p0, side, 1.6), up, -5), add(add(p0, side, 1.2), up, -9)], [2.6, 2, 0.7], C.hair);
      }
      capsule(add(sk.neck, up, -2), add(h, up, -3), B.neck + 0.4, B.neck, C.skin);
      dot(add(h, up, 1.0), HEAD_R + 0.3, C.hair);
      dot(add(h, up, -0.7), HEAD_R - 0.5, C.skin);
      dot(add(h, up, -3.4), 3.8, C.skin);
      dot(add(h, side, -(HEAD_R - 0.4)), 1.4, C.skinFar);
      dot(add(h, side, HEAD_R - 0.4), 1.4, C.skinFar);
      if (character === "male") capsule(add(add(h, side, -HEAD_R + 1), up, HEAD_R - 1.5), add(add(h, side, HEAD_R - 1), up, HEAD_R - 1.5), 1.6, 1.6, C.hair);
      else capsule(add(add(h, side, -HEAD_R + 1.2), up, HEAD_R - 1.6), add(add(h, side, HEAD_R - 2.6), up, HEAD_R - 2.8), 1.5, 0.8, C.hair);
    }
  };

  /* ---------- torso (side view: a bent tube along the spine curve) ---------- */
  const bez = (t: number): Vec => {
    const a = (1 - t) * (1 - t);
    const b = 2 * (1 - t) * t;
    const c = t * t;
    return [a * sk.hip[0] + b * sk.spineCtrl[0] + c * sk.neck[0], a * sk.hip[1] + b * sk.spineCtrl[1] + c * sk.neck[1]];
  };
  const bezNormal = (t: number): Vec => {
    const d: Vec = [
      2 * (1 - t) * (sk.spineCtrl[0] - sk.hip[0]) + 2 * t * (sk.neck[0] - sk.spineCtrl[0]),
      2 * (1 - t) * (sk.spineCtrl[1] - sk.hip[1]) + 2 * t * (sk.neck[1] - sk.spineCtrl[1]),
    ];
    const u = norm(d);
    return [u[1], -u[0]]; // towards the front of the body
  };
  const band = (t0: number, t1Front: number, t1Back: number, grow = 0): Vec[] => {
    const N = 10;
    const fr: Vec[] = [];
    const bk: Vec[] = [];
    for (let i = 0; i <= N; i++) {
      const tf = t0 + ((t1Front - t0) * i) / N;
      const tb = t0 + ((t1Back - t0) * i) / N;
      fr.push(add(bez(tf), bezNormal(tf), table(B.front, tf) + grow));
      bk.push(add(bez(tb), bezNormal(tb), -(table(B.back, tb) + grow)));
    }
    return [...fr, ...bk.reverse()];
  };

  const sideTorso = () => {
    if (hl.has("torso")) fill(band(-0.02, 1, 1, 1.3), C.glow);
    fill(band(-0.02, 1, 1), C.skin);
    fill(band(-0.02, 0.86, 0.93), C.top); // tank top (lower neckline at the front)
    // Waistband between top and shorts.
    seg(add(bez(0.15), bezNormal(0.15), table(B.front, 0.15) + 0.3), add(bez(0.15), bezNormal(0.15), -(table(B.back, 0.15) + 0.3)), 1.9, C.trim);
  };

  /* ---------- torso (front view: shoulders → waist → hips) ---------- */
  const frontTorso = () => {
    const side = norm(sub(sk.shoulderF, sk.shoulderN));
    const tUp = norm(sub(sk.neck, sk.hip));
    const shMid = lerp(sk.shoulderN, sk.shoulderF, 0.5);
    const W = B.frontWidths;
    const at = (t: number) => lerp(sk.hip, shMid, t);
    const outline = (grow: number, shoulderScale = 1): Vec[] => [
      add(add(shMid, side, -(W.shoulder * shoulderScale + grow)), tUp, 1),
      add(add(shMid, side, W.shoulder * shoulderScale + grow), tUp, 1),
      add(at(0.45), side, W.waist + grow),
      add(add(sk.hip, side, W.hip + grow), tUp, -2),
      add(add(sk.hip, side, -(W.hip + grow)), tUp, -2),
      add(at(0.45), side, -(W.waist + grow)),
    ];
    if (hl.has("torso")) fill(outline(1.3), C.glow);
    fill(outline(0), C.skin);
    // Tank top: narrower at the straps, open at the neck.
    fill(
      [
        add(add(shMid, side, -W.shoulder * 0.62), tUp, 1),
        add(add(shMid, side, -2.6), tUp, -1.5),
        add(add(shMid, side, 2.6), tUp, -1.5),
        add(add(shMid, side, W.shoulder * 0.62), tUp, 1),
        add(at(0.45), side, W.waist + 0.2),
        add(at(0.12), side, W.hip - 0.4),
        add(at(0.12), side, -(W.hip - 0.4)),
        add(at(0.45), side, -(W.waist + 0.2)),
      ],
      C.top,
    );
    // Shorts (hip block) and waistband.
    fill([add(at(0.13), side, -(W.hip - 0.2)), add(at(0.13), side, W.hip - 0.2), add(add(sk.hip, side, W.hip + 0.4), tUp, -3), add(add(sk.hip, side, -(W.hip + 0.4)), tUp, -3)], C.bottom);
    seg(add(at(0.13), side, -(W.hip - 0.4)), add(at(0.13), side, W.hip - 0.4), 1.9, C.trim);
  };

  /* ---------- draw, far to near ---------- */
  if (front) {
    leg(false, "near");
    leg(true, "near");
    frontTorso();
    head(false);
    arm(false, "near");
    arm(true, "near");
    if (anim.dumbbells) {
      dumbbell(sk.wristF);
      dumbbell(sk.wristN);
    }
  } else {
    arm(false, "far");
    if (anim.dumbbells) dumbbell(sk.wristF);
    leg(false, "far");
    head(true);
    sideTorso();
    leg(true, "near");
    arm(true, "near");
    if (anim.dumbbells) dumbbell(sk.wristN);
    // Hands behind the head (e.g. standing knee crunch): the head sits in front of them.
    const headAt = add(sk.neck, up, HEAD_R + 2.4);
    if (Math.hypot(sk.wristN[0] - headAt[0], sk.wristN[1] - headAt[1]) < HEAD_R + 4) head(true);
  }
  elastic();
  return out;
}

/** Plain SVG markup for one frame (used by the preview script and as a no-JS fallback). */
export function primsToSvg(prims: Prim[], size = 320): string {
  const body = prims
    .map((p) => {
      switch (p.k) {
        case "line":
          return `<line x1="${p.d[0][0]}" y1="${p.d[0][1]}" x2="${p.d[1][0]}" y2="${p.d[1][1]}" stroke="${p.c}" stroke-width="${p.w}" stroke-linecap="round"/>`;
        case "poly":
          return `<polyline points="${p.pts.map((q) => q.join(",")).join(" ")}" fill="none" stroke="${p.c}" stroke-width="${p.w}" stroke-linecap="round" stroke-linejoin="round"/>`;
        case "path":
          return `<path d="${p.d}" fill="none" stroke="${p.c}" stroke-width="${p.w}" stroke-linecap="round"/>`;
        case "fill":
          return `<path d="${p.d}" fill="${p.fill}" stroke="${p.fill}" stroke-width="0.4" stroke-linejoin="round"/>`;
        case "circle":
          return `<circle cx="${p.at[0]}" cy="${p.at[1]}" r="${p.r}" fill="${p.fill}"/>`;
        case "ellipse":
          return `<ellipse cx="${p.at[0]}" cy="${p.at[1]}" rx="${p.rx}" ry="${p.ry}" fill="${p.fill}"/>`;
        case "rect":
          return `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="${p.rx ?? 0}" fill="${p.fill}"${p.stroke ? ` stroke="${p.stroke}" stroke-width="1"` : ""}/>`;
      }
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW.w} ${VIEW.h}" width="${size}" height="${Math.round((size * VIEW.h) / VIEW.w)}"><rect width="100%" height="100%" fill="#ffffff"/>${body}</svg>`;
}
