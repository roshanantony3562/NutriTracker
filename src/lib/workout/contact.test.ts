import { describe, expect, it } from "vitest";
import { EXERCISES } from "./exercises";
import { cycleLength, extentX, poseAt } from "./figure";
import { gripOffset, solveRig } from "./rig";

/** Where the middle of each closed hand is, through one whole repetition. */
function grips(slug: string, character: "female" | "male") {
  const { anim } = EXERCISES.find((e) => e.slug === slug)!;
  const [lo, hi] = extentX(anim);
  const cx = anim.view === "side" ? (lo + hi) / 2 : 0;
  const total = cycleLength(anim);
  return Array.from({ length: 40 }, (_, i) => {
    const rig = solveRig(poseAt(anim, (total * i) / 40).pose, { view: anim.view, character, cx: (lo + hi) / 2, hands: anim.hands, props: anim.props });
    return (["R", "L"] as const).map((s) => ({ x: 0, hold: rig.hold[s], cx, at: gripOffset(s, character).applyQuaternion(rig.bones[`hand${s}`].rot).add(rig.bones[`hand${s}`].pos) }));
  }).flat();
}

describe.each(["female", "male"] as const)("equipment contact (%s)", (character) => {
  const hanging = EXERCISES.filter((e) => e.anim.props?.some((p) => p.kind === "bar"));

  it("every pull-up bar exercise keeps both hands closed round the bar", () => {
    expect(hanging.map((e) => e.slug).sort()).toEqual(["chin-up", "dead-hang", "hanging-knee-raise", "pull-up"]);
    for (const e of hanging) {
      const bar = e.anim.props!.find((p) => p.kind === "bar") as { x: number; y: number };
      for (const { at, cx } of grips(e.slug, character)) expect(Math.hypot(at.x - (bar.x - cx), at.y - bar.y), e.slug).toBeLessThan(1.6);
    }
  });

  it("the one-arm row has a bench under the hand", () => {
    const { anim } = EXERCISES.find((e) => e.slug === "bench-row")!;
    expect(anim.props).toContainEqual(expect.objectContaining({ kind: "bench", h: 22 }));
    expect(anim.oneBell).toBe(true);
  });
});
