import { Bone, BoxGeometry, Group, Mesh, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { EXERCISES } from "./exercises";
import { cycleLength, poseAt } from "./figure";
import { GltfAthlete, readBoneName } from "./gltfAthlete";
import { SCALE, SOLE, solveRig } from "./rig";

/** A T-posed, Mixamo-style skeleton in centimetres, facing +z, with its own proportions. */
function skeleton() {
  const bone = (name: string, at: [number, number, number], parent: Group | Bone) => {
    const b = Object.assign(new Bone(), { name: `mixamorig:${name}` });
    b.position.set(...at);
    parent.add(b);
    return b;
  };
  const root = new Group();
  const body = new Mesh(new BoxGeometry(30, 170, 20));
  body.position.y = 85;
  root.add(body);
  const hips = bone("Hips", [0, 100, 0], root);
  const chest = bone("Spine2", [0, 15, 0], bone("Spine1", [0, 12, 0], bone("Spine", [0, 10, 0], hips)));
  bone("Head", [0, 10, 0], bone("Neck", [0, 14, 0], chest));
  for (const [s, k] of [["Left", 1], ["Right", -1]] as const) {
    const hand = bone(`${s}Hand`, [26 * k, 0, 0], bone(`${s}ForeArm`, [28 * k, 0, 0], bone(`${s}Arm`, [12 * k, 0, 0], bone(`${s}Shoulder`, [6 * k, 10, 0], chest))));
    bone(`${s}HandIndex1`, [9 * k, 0, 0], hand);
    bone(`${s}ToeBase`, [0, -7, 12], bone(`${s}Foot`, [0, -43, 0], bone(`${s}Leg`, [0, -45, 0], bone(`${s}UpLeg`, [9 * k, -4, 0], hips))));
  }
  return root;
}

describe("rigged models", () => {
  it("reads bone names from the common rigs", () => {
    expect(readBoneName("mixamorig:LeftForeArm")).toEqual({ side: "L", part: "forearm" });
    expect(readBoneName("mixamorigRightUpLeg")).toEqual({ side: "R", part: "upleg" });
    expect(readBoneName("upperarm_l")).toEqual({ side: "L", part: "upperarm" });
    expect(readBoneName("CC_Base_R_Thigh")).toEqual({ side: "R", part: "thigh" });
    expect(readBoneName("DEF-shin.L")).toEqual({ side: "L", part: "shin" });
    expect(readBoneName("Bip01_L_Thigh")).toEqual({ side: "L", part: "thigh" });
    expect(readBoneName("Bip01_R_Toe0")).toEqual({ side: "R", part: "toe0" });
    expect(readBoneName("J_Bip_C_Hips")).toEqual({ side: null, part: "hips" });
  });

  it("puts the feet where every exercise puts them, facing the right way", () => {
    const a = new GltfAthlete("female", skeleton());
    const bones = new Map<string, Bone>();
    a.group.traverse((o) => void (o instanceof Bone && bones.set(o.name, o)));
    const at = (n: string) => bones.get(`mixamorig:${n}`)!.getWorldPosition(new Vector3()).divideScalar(SCALE);
    const lift = 8 * (46 / 88) - SOLE; // the model's ankle height against the rig's
    let worst = 0;
    for (const e of EXERCISES) {
      if (e.anim.hands?.planted === "bar") continue; // the hands are fixed there, and the feet hang where the body does
      for (let i = 0; i < 12; i++) {
        const { pose } = poseAt(e.anim, (cycleLength(e.anim) * i) / 12);
        const rig = solveRig(pose, { view: e.anim.view, character: "female", hands: e.anim.hands, props: e.anim.props, armCircles: e.anim.armCircles });
        a.pose(rig);
        for (const [s, n] of [["R", "Right"], ["L", "Left"]] as const) {
          const want = rig.joints[`ankle${s}`].clone().add(new Vector3(0, lift, 0));
          worst = Math.max(worst, at(`${n}Foot`).distanceTo(want));
        }
      }
    }
    // Hips differ in width between bodies, so allow a little.
    expect(worst).toBeLessThan(2.5);
    const squat = EXERCISES.find((x) => x.slug === "bodyweight-squat")!.anim;
    a.pose(solveRig(poseAt(squat, 0).pose, { view: squat.view, character: "female" }));
    expect(at("RightHand").z).toBeGreaterThan(at("LeftHand").z);
    expect(at("RightToeBase").x).toBeGreaterThan(at("RightFoot").x + 3);
    expect(at("Head").y).toBeGreaterThan(at("Hips").y + 15);
  });

  it("keeps the hands on what they press on, though its arms are shorter", () => {
    const a = new GltfAthlete("female", skeleton());
    for (const slug of ["push-up", "knee-push-up", "mountain-climbers", "tricep-dips", "wall-push-up", "forearm-plank", "bird-dog"]) {
      const { anim } = EXERCISES.find((x) => x.slug === slug)!;
      for (let i = 0; i < 12; i++) {
        const rig = solveRig(poseAt(anim, (cycleLength(anim) * i) / 12).pose, { view: anim.view, character: "female", hands: anim.hands, props: anim.props });
        const got = a.pose(rig);
        for (const s of ["R", "L"] as const) {
          if (rig.hold[s] < 1) continue;
          const [want, is] = [rig.bones[`hand${s}`].pos, got.bones[`hand${s}`].pos];
          expect(Math.abs(rig.press === "wall" ? is.x - want.x : is.y - want.y), `${slug} ${i}${s}`).toBeLessThan(1.5);
        }
      }
    }
  });

  it("refuses a file without a usable skeleton", () => {
    expect(() => new GltfAthlete("male", new Group())).toThrow(/no bone/);
  });
});
