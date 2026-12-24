/*
  Paints the demo athlete's surface details on the GPU: eyes, brows and lips, hair strands, seams,
  fabric and shoe panels. Everything is drawn from each point's resting position, so details stay
  sharp at any size, move with the body and need no texture files.
*/
import { Color, type MeshStandardMaterial, Vector3 } from "three";
import { type Character, FIGURE_COLORS, LOOKS } from "./render";

/** What a vertex belongs to (attribute `aPart`). `leggings` is skin with leggings painted on. */
export const PART = { plain: 0, skin: 1, face: 2, hair: 3, top: 4, shorts: 5, shoe: 6, leggings: 7, sole: 8 } as const;

const VERTEX = /* glsl */ `
attribute vec3 aZone;
attribute float aRough;
attribute vec3 aRest;
attribute float aPart;
uniform vec3 uWork;
varying float vWork;
varying float vRough;
varying vec3 vRest;
varying float vPart;`;

const FRAGMENT = /* glsl */ `
uniform vec3 uGlow, uLip, uBrow, uIris, uTrim, uBottom, uAccent;
uniform float uMale;
varying float vWork;
varying float vRough;
varying vec3 vRest;
varying float vPart;
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
// 1 inside, 0 outside, with an edge about one pixel wide.
float inside(float d) { float w = max(fwidth(d), 0.02); return 1.0 - smoothstep(-w, w, d); }
// Fine patterns fade out before they get smaller than a pixel.
float visible(float coord) { return 1.0 - smoothstep(0.25, 0.7, fwidth(coord)); }
bool isPart(float id) { return abs(vPart - id) < 0.5; }
vec3 bump(vec3 n, float h) {
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - g);
}`;

const PAINT = /* glsl */ `
#include <color_fragment>
float pRough = vRough;
float pBump = 0.0;
float pSkin = 0.0;
{
  vec3 p = vRest;
  float az = abs(p.z);
  vec3 c = diffuseColor.rgb;
  bool legging = false;
  if (isPart(1.0) || isPart(7.0)) {
    pSkin = 1.0;
    // Leggings: hips to ankle (the arms are further out than the legs).
    if (isPart(7.0) && az < 19.0) {
      float on = inside(p.y - 54.6) * inside(6.6 - p.y);
      float centre = 4.7 + (49.0 - p.y) * 0.2126;
      float panel = inside(abs(p.x + 0.2) - 1.25) * step(centre, az);
      vec3 cloth = mix(uBottom, uTrim, panel);
      float seam = inside(abs(abs(p.x + 0.2) - 1.3) - 0.07) * step(centre, az);
      cloth *= 1.0 - 0.35 * seam;
      cloth *= 1.0 - 0.3 * inside(abs(p.y - 7.3) - 0.08);
      c = mix(c, cloth, on);
      pSkin = 1.0 - on;
      pRough = mix(pRough, 0.56, on);
      legging = on > 0.5;
      float rib = (p.y * 0.8 + p.x) * 9.0;
      pBump = on * (0.0012 * panel * sin(rib) * visible(rib));
    }
  }
  if (isPart(2.0)) {
    pSkin = 1.0;
    float front = smoothstep(1.2, 2.4, p.x);
    // Warmth in the cheeks, a hint of stubble on him.
    float cheek = exp(-(pow((p.y - 4.3) / 1.1, 2.0) + pow((az - 2.1) / 0.9, 2.0))) * front;
    c = mix(c, c * vec3(1.08, 0.84, 0.8), cheek * 0.55);
    float beard = smoothstep(4.0, 2.9, p.y) * smoothstep(-0.6, 0.8, p.x) * uMale;
    c = mix(c, c * vec3(0.76, 0.77, 0.8), beard * 0.6);
    // Eyes.
    vec2 e = vec2(az - 1.62, p.y - 6.05);
    float lift = 0.09 * e.x;
    float lid = mix(0.36, 0.3, uMale) * sqrt(max(0.0, 1.0 - pow(e.x / 0.86, 2.0)));
    float eye = inside(abs(e.y - lift) - lid) * step(abs(e.x), 0.86) * front;
    float r = length(vec2(e.x + 0.02, e.y - 0.02));
    vec3 ball = mix(vec3(0.56, 0.52, 0.49), uIris, inside(r - 0.38));
    ball = mix(ball, vec3(0.01), inside(r - 0.17));
    ball = mix(ball, vec3(1.0), inside(length(e - vec2(0.12, 0.16)) - 0.075));
    ball *= 0.72 + 0.28 * smoothstep(0.45, 0.05, e.y);
    c = mix(c, ball, eye);
    pRough = mix(pRough, 0.16, eye);
    pSkin *= 1.0 - eye;
    // Lash line, crease and brow.
    float lash = inside(abs(e.y - lift - lid - 0.03) - mix(0.09, 0.05, uMale)) * step(abs(e.x), 0.92) * front;
    c = mix(c, uBrow * 0.5, lash * 0.9);
    float arch = 1.2 + 0.2 * sin(clamp((e.x + 0.9) / 2.2, 0.0, 1.0) * 3.14) - 0.12 * max(0.0, e.x);
    float thick = mix(0.15, 0.24, uMale) * smoothstep(1.5, 0.3, e.x) * smoothstep(-1.1, -0.45, e.x);
    float brow = inside(abs(e.y - arch) - thick) * smoothstep(-1.0, -0.5, e.x) * step(e.x, 1.4) * front;
    c = mix(c, uBrow, brow * 0.88);
    // Lips.
    float corner = 0.1 * az * az;
    float width = clamp(1.0 - pow(az / 1.32, 2.0), 0.0, 1.0);
    float upper = 0.42 * width - 0.12 * exp(-az * az * 14.0);
    float lower = 0.5 * width;
    float ly = p.y - 2.95 - corner;
    float lips = inside(ly - upper) * inside(-ly - lower) * step(az, 1.32) * smoothstep(2.4, 3.2, p.x);
    c = mix(c, uLip, lips * mix(0.85, 0.5, uMale));
    c *= 1.0 - 0.6 * inside(abs(ly) - 0.045) * step(az, 1.25) * smoothstep(2.4, 3.2, p.x);
    pRough = mix(pRough, 0.36, lips);
    // Nostrils.
    c *= 1.0 - 0.55 * inside(length(vec2((az - 0.42) * 1.0, (p.y - 3.98) * 1.6)) - 0.2) * front;
  }
  if (isPart(3.0)) {
    // Strands run from the forehead back to the tie, and down the ponytail.
    float s1 = noise3(vec3(p.z * 4.2, p.y * 1.1 + p.x * 0.35, p.x * 0.5));
    float s2 = noise3(vec3(p.z * 10.0, p.y * 2.6 + p.x * 0.8, 3.0));
    float fine = visible(p.z * 10.0);
    c *= 0.62 + 0.62 * s1 + 0.3 * (s2 - 0.5) * fine;
    c = mix(c, c * vec3(1.5, 1.28, 1.1), smoothstep(-3.0, -11.0, p.y) * (1.0 - uMale));
    pBump = 0.006 * s1;
    pRough = 0.6 + 0.15 * s2;
  }
  if (isPart(4.0)) {
    float sag = smoothstep(76.0, 58.0, p.y);
    float folds = noise3(vec3(p.x * 0.28, p.y * 0.8 + az * 0.12, p.z * 0.24));
    c *= 1.0 - 0.06 * sag * smoothstep(0.55, 0.2, folds);
    float wv = (p.y + p.x * 0.5) * 11.0;
    pBump += 0.0004 * sin(wv) * sin((p.z - p.x * 0.4) * 11.0) * visible(wv);
    // Stitching above the hem.
    float hem = mix(54.9, 51.7, uMale);
    c *= 1.0 - 0.22 * inside(abs(p.y - hem) - 0.07) * step(az, 15.0);
  }
  if (isPart(5.0)) {
    float folds = noise3(vec3(p.x * 0.35, p.y * 0.5, p.z * 0.35));
    c *= 0.93 + 0.12 * folds;
    float tw = (p.y + p.x + p.z) * 8.0;
    pBump += 0.0005 * sin(tw) * visible(tw);
    // Side seams and fly.
    float centre = 4.7 + (49.0 - p.y) * 0.2126;
    c *= 1.0 - 0.28 * inside(abs(p.x) - 0.07) * step(centre, az);
    c *= 1.0 - 0.28 * inside(az - 0.07) * step(0.0, p.x);
  }
  if (isPart(6.0)) {
    // Heel counter and toe cap.
    float heel = inside(p.x + 0.9 - 0.45 * (p.y + 1.0));
    float toe = inside(9.0 - p.x);
    c = mix(c, uAccent, max(heel, toe));
    float mesh = p.x * 9.0;
    pBump = 0.0012 * sin(mesh) * sin(p.y * 9.0) * visible(mesh);
  }
  if (isPart(8.0)) {
    c = mix(c, uAccent, inside(p.y + 2.72) * 0.9);
  }
  if (pSkin > 0.5 && !legging) c *= 0.965 + 0.07 * noise3(p * 0.9);
  diffuseColor.rgb = c;
}`;

/** Adds the paint, and an edge light on the working muscles, to a standard material. */
export function paintAthlete(material: MeshStandardMaterial) {
  const work = { value: new Vector3() };
  const uniforms = {
    uWork: work,
    uGlow: { value: new Color(FIGURE_COLORS.work) },
    uLip: { value: new Color() },
    uBrow: { value: new Color() },
    uIris: { value: new Color() },
    uTrim: { value: new Color() },
    uBottom: { value: new Color() },
    uAccent: { value: new Color() },
    uMale: { value: 0 },
  };
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX}`)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWork = dot(aZone, uWork);\nvRough = aRough;\nvRest = aRest;\nvPart = aPart;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT}`)
      .replace("#include <color_fragment>", PAINT)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = pRough;")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = bump(normal, pBump);")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
float rim = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
// Light bleeding through skin at grazing angles.
totalEmissiveRadiance += pSkin * diffuseColor.rgb * vec3(0.22, 0.07, 0.04) * pow(rim, 2.0);
totalEmissiveRadiance += uGlow * clamp(vWork, 0.0, 1.0) * (0.02 + 0.75 * pow(rim, 2.6));`,
      );
  };
  return {
    work,
    wear(character: Character) {
      const l = LOOKS[character];
      uniforms.uLip.value.set(l.lip);
      uniforms.uBrow.value.set(l.brow);
      uniforms.uIris.value.set(l.iris);
      uniforms.uTrim.value.set(l.trim);
      uniforms.uBottom.value.set(l.bottom);
      uniforms.uAccent.value.set(l.accent);
      uniforms.uMale.value = character === "male" ? 1 : 0;
    },
  };
}
