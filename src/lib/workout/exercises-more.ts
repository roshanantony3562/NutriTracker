/*
  The second half of the exercise library (added in session 19): more back, advanced, band and pull-up bar work.
  Same format and rules as exercises.ts, which joins the two lists. Instructions are written for this app.
*/
import type { ExerciseDef } from "./exercises";
import type { Keyframe, Pose, Prop } from "./figure";
import { ARMS_DOWN, flip, HANDS_ON_HIPS, ik, line, onBall, plank, QUAD, rel, stand, SUPINE } from "./poses";

const MAT: Prop[] = [{ kind: "mat" }];
/** The dumbbell row's hip hinge, arms still to be set. */
const HINGE: Omit<Pose, "a" | "b"> = { hip: [-11.5, 45.4], t: 114, h: 2, l: ik(0, 3), m: ik(0, 3), gz: 0.05 };
/** Standing, seen from the front, feet hip-width. */
const FRONT: Omit<Pose, "a" | "b"> = { hip: [0, 48.8], t: 180, l: ik(8, 3), m: ik(8, 3) };
/** Feet split: near foot in front, far foot behind on its ball. */
const split = (y: number, over: Partial<Pose> = {}): Pose => ({ hip: [-4, y], t: 178, a: [2, 8], b: [2, 8], l: ik(13, 3), m: onBall(-27, 42), fm: 42, gz: 0.8, ...over });
const BAR = 112;
/** Hanging from the bar with the knees bent, so tall people clear the floor. */
const hang = (y: number, over: Partial<Pose> = {}): Pose => ({ hip: [-1, y], t: 180, a: ik(0, BAR, "f"), b: ik(0, BAR, "f"), l: [6, -62], m: [6, -62], ft: -20, gz: 0.8, ...over });

export const MORE_EXERCISES: ExerciseDef[] = [
  /* ======================= Back ======================= */
  {
    slug: "band-row", name: "Bent-over band row", patterns: ["pull", "arms"], phases: ["main"], muscles: ["Upper back", "Lats", "Biceps"],
    difficulty: 1, impact: "low", met: 4, equipment: ["bands"], position: "standing", stress: ["lower_back"], mode: "reps", tempo: 3,
    instructions: ["Stand on the middle of the band, one end in each hand.", "Soften the knees and hinge forward with a flat back.", "Pull your elbows back past your ribs and squeeze the shoulder blades.", "Let the band pull your arms long again, slowly."],
    mistakes: ["Rounding the back", "Shrugging towards the ears", "Letting the band snap back"],
    safety: ["Check the band for small tears before you start.", "Keep both feet firmly on the band so it can't slip."],
    anim: { view: "side", band: "feet", highlight: ["arms", "torso"], frames: [
      { pose: { ...HINGE, a: [8, 12], b: [8, 12], za: 0.5, zb: 0.5 }, label: "Hinge, arms long", move: 900, hold: 250 },
      { pose: { ...HINGE, t: 116, a: rel(-9, -15, "u"), b: rel(-9, -15, "u"), za: 1, zb: 1, ea: 16, eb: 16 }, label: "Pull the elbows back", move: 750, hold: 400 },
    ] },
  },
  {
    slug: "band-pull-apart", name: "Band pull-apart", patterns: ["pull", "shoulders"], phases: ["main"], muscles: ["Rear shoulders", "Upper back"],
    difficulty: 1, impact: "low", met: 3.5, equipment: ["bands"], position: "standing", stress: [], mode: "reps", tempo: 2.5,
    instructions: ["Hold the band in front of you at chest height, hands shoulder-width apart.", "Keep a small bend in the elbows.", "Pull your hands apart until the band nears your chest.", "Return slowly, keeping some tension."],
    mistakes: ["Arching the lower back", "Bending the elbows to cheat the pull", "Lifting the shoulders"],
    safety: ["Take a wider grip if it feels too hard.", "Keep the band below eye level."],
    anim: { view: "front", band: "hands", highlight: ["arms", "torso"], frames: [
      { pose: { ...FRONT, a: [82, 92], b: [82, 92], za: 34, zb: 34, ea: -4, eb: -4 }, label: "Hands in front of the chest", move: 1100, hold: 250 },
      { pose: { ...FRONT, a: [82, 92], b: [82, 92], za: 5, zb: 5, ea: -4, eb: -4 }, label: "Pull apart, squeeze the shoulder blades", move: 950, hold: 400 },
    ] },
  },
  {
    slug: "band-pulldown", name: "Band lat pulldown", patterns: ["pull"], phases: ["main"], muscles: ["Lats", "Upper back", "Biceps"],
    difficulty: 1, impact: "low", met: 3.5, equipment: ["bands"], position: "standing", stress: ["shoulder"], mode: "reps", tempo: 3,
    instructions: ["Hold the band overhead with your hands just wider than your shoulders.", "Brace your middle and keep your ribs down.", "Pull your elbows down and out until the band reaches your upper chest.", "Rise slowly back to the start."],
    mistakes: ["Leaning back", "Letting the band go slack at the top", "Pulling with the hands instead of the elbows"],
    safety: ["Stop short of overhead if your shoulders pinch.", "Keep the band in front of your face, never behind the neck."],
    anim: { view: "front", band: "hands", highlight: ["arms", "torso"], frames: [
      { pose: { ...FRONT, a: [160, 168], b: [160, 168], za: 5, zb: 5 }, label: "Band overhead, arms long", move: 1000, hold: 250 },
      { pose: { ...FRONT, a: [58, 142], b: [58, 142], za: 8, zb: 8 }, label: "Pull the elbows down and out", move: 850, hold: 400 },
    ] },
  },
  {
    slug: "reverse-fly", name: "Dumbbell reverse fly", patterns: ["pull", "shoulders"], phases: ["main"], muscles: ["Rear shoulders", "Upper back"],
    difficulty: 2, impact: "low", met: 4, equipment: ["dumbbells"], position: "standing", stress: ["lower_back", "shoulder"], mode: "reps", tempo: 3,
    instructions: ["Hinge forward with a flat back, light weights hanging under your chest.", "Keep a soft bend in the elbows.", "Open your arms out to the sides until they reach shoulder height.", "Lower slowly."],
    mistakes: ["Swinging the weights", "Using weights that are too heavy", "Rounding the back"],
    safety: ["Start very light: these are small muscles.", "Rest your forehead on a high surface if your back tires."],
    anim: { view: "side", dumbbells: true, highlight: ["arms", "torso"], frames: [
      { pose: { ...HINGE, a: [-3, 7], b: [-3, 7], za: 0, zb: 0, ea: 10, eb: 10 }, label: "Hinge, weights under the chest", move: 1100, hold: 250 },
      { pose: { ...HINGE, a: [-3, 7], b: [-3, 7], za: 33.5, zb: 33.5, ea: 10, eb: 10 }, label: "Open the arms wide", move: 950, hold: 350 },
    ] },
  },
  {
    slug: "prone-y-raise", name: "Prone Y raise", patterns: ["pull"], phases: ["main"], muscles: ["Upper back", "Rear shoulders", "Lower back"],
    difficulty: 2, impact: "low", met: 3.5, equipment: [], position: "prone", stress: ["lower_back", "neck"], mode: "reps", tempo: 3.5,
    instructions: ["Lie face down with your arms overhead in a Y.", "Turn your thumbs up to the ceiling.", "Lift your chest and arms a few centimetres, legs staying down.", "Pause, then lower with control."],
    mistakes: ["Craning the neck up", "Lifting too high and pinching the lower back", "Rushing"],
    safety: ["Look at the floor to keep your neck long.", "Put a folded towel under your forehead for breaks."],
    anim: { view: "side", hands: { palm: "in" }, props: MAT, highlight: ["torso", "arms"], frames: [
      { pose: { hip: [0, 7.4], t: 91, h: -2, a: [86, 87], b: [86, 87], za: 10, zb: 10, l: [-88, -87], m: [-88, -87], ft: -92, gz: 0 }, label: "Lie face down, arms in a Y", move: 1000, hold: 300 },
      { pose: { hip: [0, 7.4], t: 98, c: -3, h: -5, a: [106, 108], b: [106, 108], za: 12, zb: 12, l: [-88, -87], m: [-88, -87], ft: -92, gz: 0 }, label: "Lift the chest and arms, thumbs up", move: 900, hold: 800 },
    ] },
  },
  {
    slug: "bench-row", name: "One-arm bench row", patterns: ["pull", "arms"], phases: ["main"], muscles: ["Lats", "Upper back", "Biceps"],
    difficulty: 1, impact: "low", met: 4, equipment: ["chair", "dumbbells"], position: "standing", stress: ["knee", "wrist"], mode: "reps", perSide: true, tempo: 3,
    instructions: ["Put one knee and the same-side hand on a bench, the other foot on the floor.", "Let the dumbbell hang under your shoulder, back flat.", "Pull your elbow up past your ribs.", "Lower until your arm is long. Switch sides halfway."],
    mistakes: ["Twisting the body to lift the weight", "Rounding the back", "Pulling towards the shoulder instead of the hip"],
    safety: ["Use a bench or two firm chairs that can't slide.", "Put a folded towel under your knee."],
    anim: { view: "side", dumbbells: true, oneBell: true, hands: { planted: "bench" }, props: [{ kind: "bench", x: -42, w: 68, h: 22 }], highlight: ["arms", "torso"], frames: (() => {
      const base: Pose = { hip: [-14, 48.4], t: 109, h: 2, a: [0, 2], b: ik(11.5, 22, "b"), l: ik(-9, 3), m: [0, -90], fm: -92, za: 1, zb: 0, zl: 3, gz: 0.05 };
      return [
        { pose: base, label: "Knee and hand on the bench, arm long", move: 950, hold: 250 },
        { pose: { ...base, a: rel(-12, -13, "u"), ea: 10, tw: -4 }, label: "Pull the elbow up past the ribs", move: 800, hold: 350 },
      ];
    })() },
  },
  {
    slug: "pull-up", name: "Pull-up", patterns: ["pull"], phases: ["main"], muscles: ["Lats", "Upper back", "Biceps"],
    difficulty: 3, impact: "low", met: 7, equipment: ["pullup_bar"], position: "standing", stress: ["shoulder"], mode: "reps", tempo: 4,
    instructions: ["Hang from the bar with palms facing away, hands wider than your shoulders.", "Pull your shoulders down first.", "Drive your elbows down until your chin clears the bar.", "Lower all the way with control."],
    mistakes: ["Swinging or kicking", "Half repetitions", "Shrugging at the bottom"],
    safety: ["Make sure the bar is fixed and rated for your weight.", "Step down from the bar rather than dropping."],
    anim: { view: "front", hands: { fist: true, palm: "in", planted: "bar" }, props: [{ kind: "bar", x: 0, y: BAR }], highlight: ["arms", "torso"], frames: [
      { pose: { hip: [0, 52], t: 180, a: ik(21, BAR), b: ik(21, BAR), l: rel(1, -36), m: rel(1, -36), zl: -14, zm: -14, ft: 20 }, label: "Hang, shoulders down", move: 1500, hold: 300 },
      { pose: { hip: [0, 81], t: 180, a: ik(21, BAR), b: ik(21, BAR), l: rel(1, -36), m: rel(1, -36), zl: -14, zm: -14, ft: 20 }, label: "Pull until the chin clears the bar", move: 1200, hold: 350 },
    ] },
  },
  {
    slug: "chin-up", name: "Chin-up", patterns: ["pull", "arms"], phases: ["main"], muscles: ["Lats", "Biceps", "Upper back"],
    difficulty: 3, impact: "low", met: 7, equipment: ["pullup_bar"], position: "standing", stress: ["shoulder"], mode: "reps", tempo: 4,
    instructions: ["Hang with palms facing you, hands shoulder-width apart.", "Squeeze your shoulder blades down.", "Pull your chest towards the bar, elbows close to your ribs.", "Lower slowly until your arms are straight."],
    mistakes: ["Craning the chin instead of pulling higher", "Dropping fast", "Crossing into a swing"],
    safety: ["Build up with slow lowering only if you can't pull up yet.", "Skip it if your elbows or shoulders hurt."],
    anim: { view: "side", hands: { fist: true, palm: "out", planted: "bar" }, props: [{ kind: "bar", x: 0, y: BAR }], highlight: ["arms", "torso"], frames: [
      { pose: hang(51, { hip: [-2, 51] }), label: "Hang, palms facing you", move: 1500, hold: 300 },
      { pose: hang(73.5, { hip: [-9, 73.5], t: 175 }), label: "Pull the chest to the bar", move: 1200, hold: 350 },
    ] },
  },
  {
    slug: "dead-hang", name: "Dead hang", patterns: ["pull", "stretch"], phases: ["main"], muscles: ["Grip", "Lats", "Shoulders"],
    difficulty: 2, impact: "low", met: 3, equipment: ["pullup_bar"], position: "standing", stress: ["shoulder"], mode: "time", tempo: 1,
    instructions: ["Hold the bar with both hands, shoulder-width apart.", "Take your feet off the floor.", "Keep your shoulders gently pulled down.", "Breathe slowly and hold."],
    mistakes: ["Sinking fully into the shoulder joints", "Holding your breath"],
    safety: ["Keep your toes on a chair to take some weight off.", "Step down before your grip gives out."],
    anim: { view: "side", hands: { fist: true, palm: "in", planted: "bar" }, props: [{ kind: "bar", x: 0, y: BAR }], highlight: ["arms"], frames: [
      { pose: hang(50.5), label: "Hang long, shoulders active", move: 1400, hold: 900 },
      { pose: hang(51.2, { hip: [-0.4, 51.2] }), label: "Breathe slowly", move: 1400, hold: 900 },
    ] },
  },

  /* ======================= Chest, shoulders, arms ======================= */
  {
    slug: "floor-press", name: "Dumbbell floor press", patterns: ["push", "arms"], phases: ["main"], muscles: ["Chest", "Triceps", "Front shoulders"],
    difficulty: 2, impact: "low", met: 4, equipment: ["dumbbells"], position: "supine", stress: ["shoulder"], mode: "reps", tempo: 3,
    instructions: ["Lie on your back, knees bent, a dumbbell in each hand.", "Rest your upper arms on the floor at about 45° from your body.", "Press the weights up until your arms are straight.", "Lower until your upper arms touch the floor softly."],
    mistakes: ["Bouncing the elbows off the floor", "Flaring the elbows to shoulder height", "Bending the wrists back"],
    safety: ["The floor limits the range, which is kind to the shoulders.", "Roll to your side with the weights close to get up."],
    anim: { view: "side", dumbbells: true, hands: { palm: "in" }, props: MAT, highlight: ["arms", "torso"], frames: [
      { pose: { ...SUPINE, a: rel(4, 17, "d"), b: rel(4, 17, "d"), za: 13, zb: 13, ea: 80, eb: 80, l: ik(22, 3, "u"), m: ik(22, 3, "u") }, label: "Upper arms on the floor", move: 1000, hold: 250 },
      { pose: { ...SUPINE, a: rel(1, 34.5, "d"), b: rel(1, 34.5, "d"), za: -1, zb: -1, ea: 80, eb: 80, l: ik(22, 3, "u"), m: ik(22, 3, "u") }, label: "Press until the arms are straight", move: 850, hold: 300 },
    ] },
  },
  {
    slug: "wide-push-up", name: "Wide push-up", patterns: ["push"], phases: ["main"], muscles: ["Chest", "Shoulders", "Core"],
    difficulty: 2, impact: "low", met: 5.5, equipment: [], position: "prone", stress: ["wrist", "shoulder"], mode: "reps", tempo: 3,
    instructions: ["Start in a high plank with your hands well outside your shoulders.", "Turn your fingers slightly outwards.", "Lower your chest between your hands.", "Press back up in one straight line."],
    mistakes: ["Sagging hips", "Hands level with the ears", "Short, bouncy repetitions"],
    safety: ["Narrow your hands if the front of your shoulder complains.", "Do it from your knees to make it easier."],
    anim: { view: "side", hands: { planted: "floor" }, props: MAT, highlight: ["arms", "torso"], frames: [
      { pose: plank(-38.6, 21.5, 28, 1, { za: 11, zb: 11, ea: 70, eb: 70 }), label: "Hands wide, body straight", move: 850, hold: 250 },
      { pose: plank(-38.6, 5, 28, 1, { za: 11, zb: 11, ea: 70, eb: 70 }), label: "Chest down between the hands", move: 1000, hold: 250 },
    ] },
  },
  {
    slug: "diamond-push-up", name: "Diamond push-up", patterns: ["push", "arms"], phases: ["main"], muscles: ["Triceps", "Chest", "Core"],
    difficulty: 3, impact: "low", met: 6, equipment: [], position: "prone", stress: ["wrist", "shoulder"], mode: "reps", tempo: 3,
    instructions: ["Start in a high plank with your hands together under your chest, thumbs and forefingers touching.", "Keep your elbows close to your body.", "Lower your chest towards your hands.", "Press up until your arms are straight."],
    mistakes: ["Elbows flaring out", "Hands too far forward", "Hips dropping"],
    safety: ["Move your hands slightly apart if your wrists hurt."],
    anim: { view: "side", hands: { planted: "floor" }, props: MAT, highlight: ["arms"], frames: [
      { pose: plank(-38.6, 22.5, 27, 1, { za: -7.5, zb: -7.5, ea: 24, eb: 24 }), label: "Hands together under the chest", move: 900, hold: 250 },
      { pose: plank(-38.6, 6.5, 27, 1, { za: -7.5, zb: -7.5, ea: 24, eb: 24 }), label: "Lower, elbows close", move: 1050, hold: 250 },
    ] },
  },
  {
    slug: "decline-push-up", name: "Decline push-up", patterns: ["push", "shoulders"], phases: ["main"], muscles: ["Upper chest", "Shoulders", "Triceps"],
    difficulty: 3, impact: "low", met: 6, equipment: ["chair"], position: "prone", stress: ["wrist", "shoulder", "neck"], mode: "reps", tempo: 3,
    instructions: ["Place your toes on a sturdy step and your hands on the floor.", "Make one straight line from head to heels.", "Lower your chest towards the floor.", "Press back up without letting your hips sag."],
    mistakes: ["Using a chair that slides", "Letting the head drop first", "Arching the lower back"],
    safety: ["Put the step against a wall.", "Skip it if head-down positions make you dizzy."],
    anim: { view: "side", hands: { planted: "floor" }, props: [{ kind: "box", x: -58, w: 22, h: 14, label: "step" }], highlight: ["arms", "torso"], frames: [
      { pose: { ...plank(0, 0, 26), ...line(-44, 21.6, 8.5), l: ik(-44, 21.6, "d"), m: ik(-44, 21.6, "d") }, label: "Feet up, body straight", move: 900, hold: 250 },
      { pose: { ...plank(0, 0, 26), ...line(-44, 21.6, -7), l: ik(-44, 21.6, "d"), m: ik(-44, 21.6, "d") }, label: "Lower the chest", move: 1050, hold: 250 },
    ] },
  },
  {
    slug: "band-chest-press", name: "Band chest press", patterns: ["push", "arms"], phases: ["main"], muscles: ["Chest", "Triceps", "Front shoulders"],
    difficulty: 1, impact: "low", met: 3.5, equipment: ["bands"], position: "standing", stress: [], mode: "reps", tempo: 3,
    instructions: ["Pass the band round your upper back and hold an end in each hand by your chest.", "Stand tall with one foot slightly forward.", "Press both hands straight forward.", "Return slowly until your hands are back at your chest."],
    mistakes: ["Leaning into the press", "Shrugging", "Letting the band ride up to the neck"],
    safety: ["Keep the band flat across your shoulder blades.", "Look away from the band as you set up."],
    anim: { view: "side", band: "back", highlight: ["arms", "torso"], frames: [
      { pose: stand(0, { a: rel(14, -5), b: rel(14, -5), za: 2, zb: 2, ea: 35, eb: 35, gz: 0.8 }), label: "Hands by the chest", move: 950, hold: 250 },
      { pose: stand(0, { a: rel(34.5, -3), b: rel(34.5, -3), za: -2, zb: -2, ea: 35, eb: 35, gz: 0.8 }), label: "Press straight forward", move: 800, hold: 350 },
    ] },
  },
  {
    slug: "band-shoulder-press", name: "Band shoulder press", patterns: ["shoulders", "push"], phases: ["main"], muscles: ["Shoulders", "Triceps"],
    difficulty: 2, impact: "low", met: 4, equipment: ["bands"], position: "standing", stress: ["shoulder", "neck"], mode: "reps", tempo: 3,
    instructions: ["Stand on the band and bring the ends up to shoulder height.", "Brace your middle.", "Press overhead until your arms are straight.", "Lower slowly to your shoulders."],
    mistakes: ["Leaning back", "Pushing the head forward", "Losing tension at the bottom"],
    safety: ["Keep both feet on the band the whole time.", "Use a lighter band if you have to arch your back."],
    anim: { view: "front", band: "feet", hands: { palm: "in" }, highlight: ["arms"], frames: [
      { pose: { ...FRONT, a: [50, 170], b: [50, 170], za: 6, zb: 6, ea: 4, eb: 4 }, label: "Hands at the shoulders", move: 1050, hold: 250 },
      { pose: { ...FRONT, a: [166, 182], b: [166, 182], za: 2, zb: 2, ea: 4, eb: 4 }, label: "Press overhead", move: 850, hold: 300 },
    ] },
  },
  {
    slug: "lateral-raise", name: "Lateral raise", patterns: ["shoulders"], phases: ["main"], muscles: ["Side shoulders"],
    difficulty: 1, impact: "low", met: 3.5, equipment: ["dumbbells"], position: "standing", stress: ["shoulder"], mode: "reps", tempo: 3,
    instructions: ["Stand tall with light dumbbells by your sides.", "Keep a soft bend in your elbows.", "Raise your arms out to the sides to shoulder height.", "Lower slowly."],
    mistakes: ["Swinging the body", "Raising above shoulder height", "Shrugging"],
    safety: ["Start lighter than you think.", "Bring your arms slightly forward if your shoulders pinch."],
    anim: { view: "front", dumbbells: true, highlight: ["arms"], frames: [
      { pose: { ...FRONT, a: [12, 10], b: [12, 10], za: 2, zb: 2 }, label: "Weights by your sides", move: 1050, hold: 250 },
      { pose: { ...FRONT, a: [84, 92], b: [84, 92], za: 5, zb: 5 }, label: "Raise to shoulder height", move: 850, hold: 300 },
    ] },
  },
  {
    slug: "front-raise", name: "Front raise", patterns: ["shoulders"], phases: ["main"], muscles: ["Front shoulders"],
    difficulty: 1, impact: "low", met: 3.5, equipment: ["dumbbells"], position: "standing", stress: ["shoulder"], mode: "reps", tempo: 3,
    instructions: ["Stand tall with the weights in front of your thighs.", "Raise both arms forward to shoulder height.", "Pause for a moment.", "Lower slowly without leaning back."],
    mistakes: ["Swinging the weights up", "Leaning back", "Dropping them on the way down"],
    safety: ["Use light weights.", "Raise one arm at a time if your back arches."],
    anim: { view: "side", dumbbells: true, hands: { palm: "in" }, highlight: ["arms"], frames: [
      { pose: stand(0, { hip: [0, 48.8], a: [10, 14], b: [10, 14], gz: 0.8 }), label: "Weights in front of the thighs", move: 1050, hold: 250 },
      { pose: stand(0, { hip: [-0.8, 48.8], a: [86, 92], b: [86, 92], gz: 0.8 }), label: "Raise to shoulder height", move: 850, hold: 300 },
    ] },
  },
  {
    slug: "hammer-curl", name: "Hammer curl", patterns: ["arms"], phases: ["main"], muscles: ["Biceps", "Forearms"],
    difficulty: 1, impact: "low", met: 3.5, equipment: ["dumbbells"], position: "standing", stress: [], mode: "reps", tempo: 3,
    instructions: ["Stand tall, weights by your sides, palms facing each other.", "Curl one weight up, keeping the thumb on top.", "Lower it as the other one rises.", "Keep your elbows close to your ribs."],
    mistakes: ["Swinging the shoulders", "Elbows drifting forward", "Rushing the way down"],
    safety: ["Keep your wrists straight."],
    anim: { view: "side", dumbbells: true, highlight: ["arms"], frames: (() => {
      const up: Keyframe = { pose: stand(0, { hip: [0, 48.8], a: [3, 136], b: [-2, 6], za: 3, zb: 3, ea: 4, eb: 4, gz: 0.8 }), label: "Curl one side, thumb on top", move: 950, hold: 250 };
      return [up, flip(up, "Switch as it lowers")];
    })() },
  },
  {
    slug: "band-curl", name: "Band biceps curl", patterns: ["arms"], phases: ["main"], muscles: ["Biceps"],
    difficulty: 1, impact: "low", met: 3.5, equipment: ["bands"], position: "standing", stress: [], mode: "reps", tempo: 3,
    instructions: ["Stand on the band, an end in each hand, palms forward.", "Keep your elbows by your sides.", "Curl your hands towards your shoulders.", "Lower slowly against the pull."],
    mistakes: ["Elbows moving forward", "Leaning back", "Letting the band pull you down fast"],
    safety: ["Check the band for tears first."],
    anim: { view: "side", band: "feet", hands: { palm: "out" }, highlight: ["arms"], frames: [
      { pose: stand(0, { hip: [0, 48.8], a: [-1, 10], b: [-1, 10], za: 2.6, zb: 2.6, ea: 4, eb: 4, gz: 0.8 }), label: "Arms long, elbows in", move: 1000, hold: 250 },
      { pose: stand(0, { hip: [0, 48.8], a: [4, 132], b: [4, 132], za: 1.8, zb: 1.8, ea: 4, eb: 4, gz: 0.8 }), label: "Curl towards the shoulders", move: 800, hold: 350 },
    ] },
  },
  {
    slug: "overhead-triceps", name: "Overhead triceps extension", patterns: ["arms"], phases: ["main"], muscles: ["Triceps"],
    difficulty: 2, impact: "low", met: 3.5, equipment: ["dumbbells"], position: "standing", stress: ["shoulder", "neck"], mode: "reps", tempo: 3,
    instructions: ["Hold one dumbbell overhead with both hands.", "Keep your upper arms close to your ears.", "Bend your elbows to lower the weight behind your head.", "Straighten your arms again."],
    mistakes: ["Elbows drifting wide", "Arching the lower back", "Moving the upper arms"],
    safety: ["Hold the weight securely with both hands.", "Sit down if you feel unsteady."],
    anim: { view: "side", dumbbells: true, goblet: true, highlight: ["arms"], frames: [
      { pose: stand(0, { a: [172, 184], b: [172, 184], za: -6, zb: -6, ea: 6, eb: 6, gz: 0.8 }), label: "Weight overhead", move: 950, hold: 250 },
      { pose: stand(0, { a: [166, 284], b: [166, 284], za: -6, zb: -6, ea: 6, eb: 6, gz: 0.8 }), label: "Lower it behind the head", move: 1050, hold: 250 },
    ] },
  },
  {
    slug: "triceps-kickback", name: "Triceps kickback", patterns: ["arms"], phases: ["main"], muscles: ["Triceps"],
    difficulty: 1, impact: "low", met: 3.5, equipment: ["dumbbells"], position: "standing", stress: ["lower_back"], mode: "reps", tempo: 2.5,
    instructions: ["Hinge forward with a flat back and tuck your elbows by your ribs.", "Straighten your arms behind you.", "Squeeze for a moment.", "Bend the elbows again without moving the upper arms."],
    mistakes: ["Dropping the elbows", "Swinging the weights", "Rounding the back"],
    safety: ["Use light weights and slow repetitions."],
    anim: { view: "side", dumbbells: true, highlight: ["arms"], frames: [
      { pose: { ...HINGE, a: [-76, 8], b: [-76, 8], za: 0.5, zb: 0.5, ea: 6, eb: 6 }, label: "Elbows by the ribs", move: 850, hold: 250 },
      { pose: { ...HINGE, a: [-77, -72], b: [-77, -72], za: 0.5, zb: 0.5, ea: 6, eb: 6 }, label: "Straighten the arms back", move: 750, hold: 350 },
    ] },
  },

  /* ======================= Legs and glutes ======================= */
  {
    slug: "chair-squat", name: "Sit-to-stand squat", patterns: ["squat"], phases: ["main"], muscles: ["Quadriceps", "Glutes"],
    difficulty: 1, impact: "low", met: 4, equipment: ["chair"], position: "standing", stress: [], mode: "reps", tempo: 3.5,
    instructions: ["Stand in front of a sturdy chair, feet hip-width apart.", "Reach your hips back and lower until you touch the seat.", "Lean slightly forward and press through your whole foot.", "Stand up tall."],
    mistakes: ["Dropping onto the seat", "Knees falling inwards", "Pushing off the thighs"],
    safety: ["Put the chair against a wall.", "Add a cushion to make the seat higher and easier."],
    anim: { view: "side", props: [{ kind: "box", x: -38, w: 24, h: 21, label: "chair" }], highlight: ["legs"], frames: [
      { pose: stand(0, { zl: 1, zm: 1, a: [30, 44], b: [30, 44], gz: 0.7 }), label: "Stand tall in front of the chair", move: 1000, hold: 300 },
      { pose: { hip: [-19, 28.5], t: 146, a: [84, 92], b: [84, 92], l: ik(0, 3), m: ik(0, 3), zl: 1, zm: 1, kl: 8, km: 8, gz: 0.7 }, label: "Touch the seat lightly", move: 1200, hold: 350 },
    ] },
  },
  {
    slug: "band-squat", name: "Band squat", patterns: ["squat"], phases: ["main"], muscles: ["Quadriceps", "Glutes"],
    difficulty: 2, impact: "low", met: 5, equipment: ["bands"], position: "standing", stress: ["knee"], mode: "reps", tempo: 3,
    instructions: ["Stand on the band and hold the ends at your shoulders.", "Sit your hips back and down.", "Keep your chest up and your knees over your toes.", "Drive up against the band."],
    mistakes: ["Hands dropping from the shoulders", "Heels lifting", "Rounding the back"],
    safety: ["Step on the band with the middle of your feet.", "Use a lighter band before you use a shorter range."],
    anim: { view: "side", band: "feet", highlight: ["legs"], frames: [
      { pose: stand(0, { a: rel(10, 0), b: rel(10, 0), za: 1, zb: 1, ea: 14, eb: 14, zl: 1.5, zm: 1.5, gz: 0.6 }), label: "Hands at the shoulders", move: 850, hold: 300 },
      { pose: { hip: [-12.5, 27], t: 150, a: rel(9, 1), b: rel(9, 1), za: 1, zb: 1, ea: 14, eb: 14, l: ik(0, 3), m: ik(0, 3), zl: 1.5, zm: 1.5, kl: 16, km: 16, gz: 0.6 }, label: "Sit back and down", move: 1050, hold: 350 },
    ] },
  },
  {
    slug: "split-squat", name: "Split squat", patterns: ["lunge"], phases: ["main"], muscles: ["Quadriceps", "Glutes"],
    difficulty: 1, impact: "low", met: 4.5, equipment: [], position: "standing", stress: ["knee"], mode: "reps", perSide: true, tempo: 3,
    instructions: ["Take a long step and stay there, back heel lifted.", "Lower straight down until both knees are bent.", "Keep most of your weight on the front foot.", "Press up, then switch legs halfway."],
    mistakes: ["Stance too narrow, like a tightrope", "Front heel lifting", "Leaning forward"],
    safety: ["Hold a wall or chair for balance.", "Go only as low as your knees are happy with."],
    anim: { view: "side", highlight: ["legs"], frames: [
      { pose: split(43, { ...HANDS_ON_HIPS }), label: "Long stance, back heel up", move: 950, hold: 300 },
      { pose: split(27, { ...HANDS_ON_HIPS }), label: "Lower straight down", move: 1050, hold: 350 },
    ] },
  },
  {
    slug: "dumbbell-split-squat", name: "Dumbbell split squat", patterns: ["lunge"], phases: ["main"], muscles: ["Quadriceps", "Glutes", "Core"],
    difficulty: 2, impact: "low", met: 5.5, equipment: ["dumbbells"], position: "standing", stress: ["knee"], mode: "reps", perSide: true, tempo: 3,
    instructions: ["Stand in a long stance, a dumbbell in each hand.", "Lower straight down with a tall chest.", "Stop just above the floor.", "Drive up through the front foot. Switch legs halfway."],
    mistakes: ["Letting the weights pull you forward", "Bouncing off the back knee", "Front knee falling inwards"],
    safety: ["Learn it without weights first."],
    anim: { view: "side", dumbbells: true, highlight: ["legs"], frames: [
      { pose: split(43, { t: 177, a: [1, 4], b: [1, 4] }), label: "Weights by your sides", move: 1000, hold: 300 },
      { pose: split(26.5, { t: 174, a: [2, 5], b: [2, 5] }), label: "Lower, chest tall", move: 1100, hold: 350 },
    ] },
  },
  {
    slug: "bulgarian-split-squat", name: "Bulgarian split squat", patterns: ["lunge"], phases: ["main"], muscles: ["Quadriceps", "Glutes"],
    difficulty: 3, impact: "low", met: 6, equipment: ["chair"], position: "standing", stress: ["knee", "hip", "ankle"], mode: "reps", perSide: true, tempo: 3.5,
    instructions: ["Stand in front of a step and rest the top of your back foot on it.", "Put your weight on the front leg.", "Lower until your front thigh is close to level.", "Press up through the whole front foot. Switch legs halfway."],
    mistakes: ["Standing too close to the step", "Pushing off the back foot", "Front heel lifting"],
    safety: ["Hold a wall for balance.", "Use a low, stable step against a wall."],
    anim: { view: "side", props: [{ kind: "box", x: -50, w: 22, h: 17, label: "step" }], highlight: ["legs"], frames: [
      { pose: { hip: [0, 46.5], t: 175, ...HANDS_ON_HIPS, l: ik(9, 3), m: ik(-31, 20.5), fm: -92, gz: 0.8 }, label: "Back foot on the step", move: 1000, hold: 300 },
      { pose: { hip: [-6, 30], t: 168, ...HANDS_ON_HIPS, l: ik(9, 3), m: ik(-31, 20.5), fm: -92, gz: 0.8 }, label: "Lower on the front leg", move: 1150, hold: 350 },
    ] },
  },
  {
    slug: "side-lunge", name: "Side lunge", patterns: ["lunge"], phases: ["main"], muscles: ["Inner thighs", "Glutes", "Quadriceps"],
    difficulty: 2, impact: "low", met: 5, equipment: [], position: "standing", stress: ["knee", "hip"], mode: "reps", perSide: true, tempo: 3,
    instructions: ["Stand with your feet wide, toes forward.", "Bend one knee and sit your hips towards that side.", "Keep the other leg straight and both feet flat.", "Push back to the middle and change sides."],
    mistakes: ["Bent knee falling inwards", "Lifting the heel", "Rounding the back"],
    safety: ["Take a smaller step if you feel your groin pulling."],
    anim: { view: "front", highlight: ["legs"], frames: (() => {
      const arms = { a: rel(-4.5, -6), b: rel(-4.5, -6), za: 11, zb: 11, ea: -5, eb: -5 };
      const mid: Pose = { hip: [0, 42], t: 180, ...arms, l: ik(24, 3), m: ik(24, 3) };
      return [
        { pose: mid, label: "Feet wide", move: 800, hold: 150 },
        { pose: { hip: [11, 32], t: 176, ...arms, l: ik(24, 3), m: ik(46, 3), kl: 24, km: 0 }, label: "Sit into one side", move: 900, hold: 350 },
        { pose: mid, label: "Back to the middle", move: 800, hold: 150 },
        { pose: { hip: [-11, 32], t: 184, ...arms, l: ik(24, 3), m: ik(2, 3), kl: 0, km: 24 }, label: "Other side", move: 900, hold: 350 },
      ];
    })() },
  },
  {
    slug: "single-leg-bridge", name: "Single-leg glute bridge", patterns: ["hinge"], phases: ["main"], muscles: ["Glutes", "Hamstrings", "Core"],
    difficulty: 2, impact: "low", met: 4, equipment: [], position: "supine", stress: ["lower_back"], mode: "reps", perSide: true, tempo: 3,
    instructions: ["Lie on your back with one foot flat and the other leg long.", "Press through the heel to lift your hips.", "Keep your hips level and your thighs side by side.", "Lower slowly. Switch legs halfway."],
    mistakes: ["One hip dropping", "Pushing through the toes", "Arching the lower back"],
    safety: ["Go back to two legs if your hamstring cramps."],
    anim: { view: "side", props: MAT, highlight: ["legs"], frames: [
      { pose: { ...SUPINE, ...ARMS_DOWN, l: ik(20, 3, "u"), m: [112, 110], fm: 170 }, label: "One foot flat, one leg long", move: 1000, hold: 250 },
      { pose: { hip: [-5.4, 25], t: -51, h: -39, gz: 0, ...ARMS_DOWN, l: ik(20, 3, "u"), m: [126, 122], fm: 180 }, label: "Lift, hips level", move: 900, hold: 700 },
    ] },
  },
  {
    slug: "dumbbell-deadlift", name: "Dumbbell deadlift", patterns: ["hinge"], phases: ["main"], muscles: ["Glutes", "Hamstrings", "Back"],
    difficulty: 1, impact: "low", met: 5, equipment: ["dumbbells"], position: "standing", stress: ["lower_back"], mode: "reps", tempo: 3.5,
    instructions: ["Stand with the weights by your sides.", "Push your hips back and bend your knees to lower the weights towards your shins.", "Keep your back flat and chest open.", "Push the floor away to stand tall."],
    mistakes: ["Rounding the back", "Weights drifting forward", "Leaning back at the top"],
    safety: ["Only go as low as your back stays flat.", "Put the weights down with the same care."],
    anim: { view: "side", dumbbells: true, highlight: ["legs", "torso"], frames: [
      { pose: stand(0, { hip: [0, 48.8], a: [3, 5], b: [3, 5], za: 2.5, zb: 2.5, gz: 0.7 }), label: "Stand tall", move: 1100, hold: 250 },
      { pose: { hip: [-15, 33], t: 130, a: [4, 6], b: [4, 6], za: 3, zb: 3, l: ik(0, 3), m: ik(0, 3), gz: 0.3 }, label: "Hips back, weights to the shins", move: 1200, hold: 300 },
    ] },
  },
  {
    slug: "single-leg-deadlift", name: "Single-leg deadlift", patterns: ["hinge"], phases: ["main"], muscles: ["Hamstrings", "Glutes", "Core"],
    difficulty: 3, impact: "low", met: 5, equipment: ["dumbbells"], position: "standing", stress: ["lower_back", "ankle"], mode: "reps", perSide: true, tempo: 3.5,
    instructions: ["Stand on one leg, knee soft, weights in front of your thighs.", "Hinge forward as the other leg reaches back.", "Keep your hips square to the floor.", "Return by squeezing the standing glute. Switch legs halfway."],
    mistakes: ["Opening the hip to the side", "Rounding the back", "Rushing"],
    safety: ["Keep the back toes on the floor, or hold a wall, until you're steady."],
    anim: { view: "side", dumbbells: true, highlight: ["legs", "torso"], frames: [
      { pose: stand(0, { hip: [0, 48.4], a: [3, 5], b: [3, 5], m: [-4, -40], fm: 30, sw: 2.6, gz: 0.7 }), label: "Balance on one leg", move: 1300, hold: 250 },
      { pose: { hip: [-7, 47], t: 104, a: [0, 2], b: [0, 2], l: ik(0, 3), m: [-80, -84], fm: 10, sw: 2.2, gz: 0.1 }, label: "Hinge, back leg long", move: 1400, hold: 350 },
    ] },
  },
  {
    slug: "donkey-kick", name: "Donkey kick", patterns: ["hinge"], phases: ["main"], muscles: ["Glutes", "Core"],
    difficulty: 1, impact: "low", met: 3.5, equipment: [], position: "kneeling", stress: ["wrist", "knee"], mode: "reps", perSide: true, tempo: 2.5,
    instructions: ["Start on hands and knees with a flat back.", "Keep one knee bent and press that heel towards the ceiling.", "Stop when your thigh is level with your back.", "Lower with control. Switch legs halfway."],
    mistakes: ["Arching the lower back", "Swinging the leg", "Shifting onto one arm"],
    safety: ["Fold the mat under your knees for comfort."],
    anim: { view: "side", hands: { planted: "floor" }, props: MAT, highlight: ["legs"], frames: [
      { pose: QUAD, label: "Hands and knees, back flat", move: 800, hold: 200 },
      { pose: { ...QUAD, l: [-82, -176], fl: -90, sw: -1.2 }, label: "Press one heel up", move: 850, hold: 400 },
    ] },
  },
  {
    slug: "single-leg-calf-raise", name: "Single-leg calf raise", patterns: ["calf"], phases: ["main"], muscles: ["Calves"],
    difficulty: 2, impact: "low", met: 3.5, equipment: [], position: "standing", stress: ["ankle"], mode: "reps", perSide: true, tempo: 2.5,
    instructions: ["Stand on one foot near a wall, fingertips on it if needed.", "Rise onto the ball of your foot.", "Pause at the top.", "Lower slowly. Switch legs halfway."],
    mistakes: ["Rolling onto the outer toes", "Bouncing", "Bending the knee to help"],
    safety: ["Use two feet if your heel or Achilles hurts."],
    anim: { view: "side", highlight: ["legs"], frames: [
      { pose: stand(0, { ...HANDS_ON_HIPS, m: [10, -70], sw: 2.8, gz: 0.9 }), label: "Balance on one foot", move: 850, hold: 200 },
      { pose: stand(0, { ...HANDS_ON_HIPS, hip: [2.6, 53.2], l: onBall(0, 52), fl: 52, m: [10, -70], sw: 2.8, gz: 0.9 }), label: "Rise onto the ball of the foot", move: 750, hold: 450 },
    ] },
  },

  /* ======================= Core ======================= */
  {
    slug: "plank-shoulder-tap", name: "Plank shoulder tap", patterns: ["core"], phases: ["main"], muscles: ["Core", "Shoulders"],
    difficulty: 2, impact: "low", met: 4.5, equipment: [], position: "prone", stress: ["wrist", "shoulder"], mode: "time", tempo: 1,
    instructions: ["Take a high plank with your feet wide.", "Lift one hand and tap the opposite shoulder.", "Place it back quietly.", "Alternate sides without rocking your hips."],
    mistakes: ["Hips swinging side to side", "Feet too close together", "Racing"],
    safety: ["Do it from your knees if your back sags."],
    anim: { view: "side", hands: { planted: "floor" }, props: MAT, highlight: ["torso", "arms"], frames: (() => {
      const base = plank(-38.6, 23, 28, 1, { zl: 5, zm: 5 });
      const down: Keyframe = { pose: base, label: "High plank, feet wide", move: 760, hold: 120 };
      const tap: Keyframe = { pose: { ...base, a: rel(9, -13), za: -14, ea: 25, sw: -1.2 }, label: "Tap the opposite shoulder", move: 760, hold: 160 };
      return [down, tap, flip(down), flip(tap, "Other side")];
    })() },
  },
  {
    slug: "bear-hold", name: "Bear hold", patterns: ["core"], phases: ["main"], muscles: ["Core", "Shoulders", "Quadriceps"],
    difficulty: 2, impact: "low", met: 4, equipment: [], position: "kneeling", stress: ["wrist", "knee"], mode: "time", tempo: 1,
    instructions: ["Start on hands and knees, toes tucked under.", "Lift your knees just off the floor.", "Keep your back flat like a table.", "Breathe and hold."],
    mistakes: ["Hips rising high", "Holding your breath", "Rounding the back"],
    safety: ["Rest your knees down for a moment whenever you need to."],
    anim: { view: "side", hands: { planted: "floor" }, props: MAT, highlight: ["torso"], frames: [
      { pose: { ...QUAD, l: ik(-35.5, 7.6, "f"), m: ik(-35.5, 7.6, "f"), ft: 8 }, label: "Toes tucked, back flat", move: 1100, hold: 500 },
      { pose: { ...QUAD, hip: [-14.5, 29.5], t: 107, l: ik(-35.5, 7.6, "f"), m: ik(-35.5, 7.6, "f"), ft: 8 }, label: "Hover the knees and hold", move: 1000, hold: 1500 },
    ] },
  },
  {
    slug: "hollow-hold", name: "Hollow hold", patterns: ["core"], phases: ["main"], muscles: ["Deep core", "Hip flexors"],
    difficulty: 3, impact: "low", met: 4, equipment: [], position: "supine", stress: ["lower_back", "neck"], mode: "time", tempo: 1,
    instructions: ["Lie on your back, arms by your ears, legs long.", "Press your lower back into the floor.", "Lift your shoulders and legs a little.", "Hold and keep breathing."],
    mistakes: ["Lower back lifting", "Legs too low too soon", "Chin jammed to the chest"],
    safety: ["Bend your knees or raise your legs higher to make it easier."],
    anim: { view: "side", props: MAT, highlight: ["torso"], frames: [
      { pose: { ...SUPINE, a: [-91, -90], b: [-91, -90], za: 1, zb: 1, l: [92, 91], m: [92, 91], ft: 150 }, label: "Lie long, back pressed down", move: 1300, hold: 400 },
      { pose: { hip: [0, 8.2], t: -103, c: 4, h: -6, gz: 0, a: [-116, -118], b: [-116, -118], za: 1, zb: 1, l: [108, 107], m: [108, 107], ft: 155 }, label: "Lift into a shallow dish and hold", move: 1200, hold: 1700 },
    ] },
  },
  {
    slug: "russian-twist", name: "Russian twist", patterns: ["core"], phases: ["main"], muscles: ["Obliques", "Core"],
    difficulty: 2, impact: "low", met: 4, equipment: [], position: "supine", stress: ["lower_back"], mode: "time", tempo: 1,
    instructions: ["Sit with your knees bent and lean back about 45 degrees, back straight.", "Hold your hands together in front of you, elbows bent.", "Turn your ribs and lower your hands beside one hip, then the other.", "Keep your back long and heels light."],
    mistakes: ["Only moving the arms", "Slumping", "Going too fast"],
    safety: ["Keep your heels down and lean back less if your back feels it."],
    anim: { view: "side", quarter: true, hands: { fist: true }, props: MAT, highlight: ["torso"], frames: (() => {
      const sit: Pose = { hip: [-6, 8.4], t: 216, gz: 0.6, a: ik(-1, 27, "d"), b: ik(-1, 27, "d"), za: -6.2, zb: -6.2, ea: 42, eb: 42, l: ik(29, 4, "u"), m: ik(29, 4, "u"), kl: 8, km: 8 };
      // The hands go round the outside of the thigh, never through it.
      const over: Pose = { ...sit, a: ik(-5, 23.5, "d"), b: ik(-5, 23.5, "d"), za: 3.2, zb: -15.8, eb: 95, tw: -28, pw: -3, ht: -14 };
      const down: Pose = { ...sit, a: ik(-9, 17, "d"), b: ik(-9, 17, "d"), za: 7.2, zb: -19.8, eb: 135, tw: -42, pw: -6, ht: -24 };
      const middle: Keyframe = { pose: sit, move: 440, hold: 0 };
      const out: Keyframe = { pose: over, move: 400, hold: 0 };
      const low: Keyframe = { pose: down, label: "Turn, hands down beside one hip", move: 460, hold: 300 };
      const back: Keyframe = { pose: over, move: 460, hold: 0 };
      return [low, back, middle, flip(out), flip(low, "Slowly over to the other side"), flip(back), middle, out];
    })() },
  },
  {
    slug: "hanging-knee-raise", name: "Hanging knee raise", patterns: ["core"], phases: ["main"], muscles: ["Lower abs", "Hip flexors", "Grip"],
    difficulty: 3, impact: "low", met: 5, equipment: ["pullup_bar"], position: "standing", stress: ["shoulder"], mode: "reps", tempo: 3,
    instructions: ["Hang from the bar with active shoulders.", "Curl your knees up towards your chest.", "Pause for a moment.", "Lower slowly without swinging."],
    mistakes: ["Swinging for momentum", "Only lifting the thighs, not curling the hips", "Shrugging"],
    safety: ["Step down before your grip gives out."],
    anim: { view: "side", hands: { fist: true, palm: "in", planted: "bar" }, props: [{ kind: "bar", x: 0, y: BAR }], highlight: ["torso"], frames: [
      { pose: hang(50.5), label: "Hang still", move: 1100, hold: 250 },
      { pose: hang(51, { hip: [2, 51], t: 185, c: 2, l: [108, 8], m: [108, 8], ft: 70 }), label: "Curl the knees up", move: 950, hold: 350 },
    ] },
  },

  /* ======================= Cardio ======================= */
  {
    slug: "skaters", name: "Skaters", patterns: ["cardio"], phases: ["main"], muscles: ["Glutes", "Quadriceps", "Heart and lungs"],
    difficulty: 2, impact: "high", met: 7.5, equipment: [], position: "standing", stress: ["knee", "ankle", "hip"], mode: "time", tempo: 1,
    instructions: ["Leap sideways onto one foot.", "Let the other leg sweep behind you.", "Land softly with a bent knee.", "Leap back the other way in a smooth rhythm."],
    mistakes: ["Landing on a straight leg", "Knee falling inwards", "Looking at the floor"],
    safety: ["Step instead of leaping for a low-impact version."],
    anim: { view: "front", highlight: ["legs"], frames: (() => {
      const right: Pose = { hip: [11, 40], t: 174, a: [30, 8], b: [26, -30], za: 6, zb: 12, l: ik(15, 3), m: [-14, -64], zm: -12, fm: 20, kl: 8 };
      const left: Pose = { hip: [-11, 40], t: 186, a: [26, -30], b: [30, 8], za: 12, zb: 6, l: [-14, -64], m: ik(-7, 3), zl: -12, fl: 20, km: 8 };
      const fly: Pose = { hip: [0, 51], t: 180, a: [34, 20], b: [34, 20], za: 6, zb: 6, l: ik(9, 9), m: ik(9, 9), ft: 56 };
      return [
        { pose: right, label: "Land softly on one side", move: 300, hold: 140 },
        { pose: fly, label: "Leap across", move: 300, hold: 0, air: true },
        { pose: left, label: "Land on the other side", move: 300, hold: 140 },
        { pose: fly, label: "Leap back", move: 300, hold: 0, air: true },
      ];
    })() },
  },
  {
    slug: "plank-jacks", name: "Plank jacks", patterns: ["cardio", "core"], phases: ["main"], muscles: ["Core", "Shoulders", "Heart and lungs"],
    difficulty: 2, impact: "high", met: 7, equipment: [], position: "prone", stress: ["wrist", "shoulder", "ankle"], mode: "time", tempo: 1,
    instructions: ["Start in a high plank, feet together.", "Jump your feet wide.", "Jump them back together.", "Keep your hips low and still."],
    mistakes: ["Bouncing hips", "Sagging back", "Hands creeping forward"],
    safety: ["Step one foot at a time for a low-impact version."],
    anim: { view: "side", hands: { planted: "floor" }, props: MAT, highlight: ["torso", "legs"], frames: [
      { pose: plank(-38.6, 23, 28, 1, { zl: -3, zm: -3 }), label: "Plank, feet together", move: 170, hold: 160 },
      { pose: { ...plank(-38.6, 23.4, 28), l: ik(-38, 10.5, "d"), m: ik(-38, 10.5, "d"), zl: 5, zm: 5 }, move: 170, hold: 0 },
      { pose: plank(-38.6, 23, 28, 1, { zl: 13, zm: 13 }), label: "Jump the feet wide", move: 170, hold: 160 },
      { pose: { ...plank(-38.6, 23.4, 28), l: ik(-38, 10.5, "d"), m: ik(-38, 10.5, "d"), zl: 5, zm: 5 }, move: 170, hold: 0 },
    ] },
  },
  {
    slug: "boxer-step", name: "Boxer step", patterns: ["cardio"], phases: ["warmup", "main"], muscles: ["Calves", "Shoulders", "Heart and lungs"],
    difficulty: 1, impact: "low", met: 5, equipment: [], position: "standing", stress: [], mode: "time", tempo: 1,
    instructions: ["Stand with your fists up by your chin, knees soft.", "Bounce your weight from one foot to the other, side to side.", "Let the other foot lift lightly as the weight leaves it.", "Stay loose and keep breathing."],
    mistakes: ["Dropping the hands", "Stiff knees", "Leaning back"],
    safety: ["Keep both feet close to the floor if your balance is unsteady."],
    anim: { view: "front", hands: { fist: true, palm: "in", elbowsDown: true }, highlight: ["legs"], frames: (() => {
      const guard = { a: rel(-9, 8, "d"), b: rel(-9, 8, "d"), za: 9.5, zb: 9.5 };
      // In the front view the far leg's x is measured outwards, mirrored about the hips.
      const right: Pose = { hip: [5, 46.2], t: 178, ...guard, l: ik(8, 3), m: ik(19, 7), fm: 62 };
      const left: Pose = { hip: [-5, 46.2], t: 182, ...guard, l: ik(9, 7), m: ik(-2, 3), fl: 62 };
      const mid: Pose = { hip: [0, 48], t: 180, ...guard, l: ik(8, 4.6), m: ik(8, 4.6), ft: 74 };
      return [
        { pose: right, label: "Weight on one foot, fists up", move: 260, hold: 90 },
        { pose: mid, move: 240, hold: 0 },
        { pose: left, label: "Bounce to the other", move: 260, hold: 90 },
        { pose: mid, move: 240, hold: 0 },
      ];
    })() },
  },

  /* ======================= Mobility and stretches ======================= */
  {
    slug: "hip-flexor-stretch", name: "Standing hip flexor stretch", patterns: ["stretch"], phases: ["cooldown"], muscles: ["Hip flexors", "Quadriceps"],
    difficulty: 1, impact: "low", met: 2.3, equipment: [], position: "standing", stress: [], mode: "time", perSide: true, tempo: 1,
    instructions: ["Take a long step forward, back heel lifted.", "Tuck your tailbone under and stand tall.", "Bend the front knee until you feel the front of the back hip.", "Breathe slowly, then switch sides."],
    mistakes: ["Arching the lower back", "Leaning forward"],
    safety: ["Hold a wall for balance.", "Ease off if you feel pinching."],
    anim: { view: "side", highlight: ["legs"], frames: [
      { pose: split(43, { ...HANDS_ON_HIPS }), label: "Long stance, stand tall", move: 1400, hold: 400 },
      { pose: split(35.5, { ...HANDS_ON_HIPS, hip: [1, 35.5], t: 182 }), label: "Sink forward and breathe", move: 1400, hold: 2200 },
    ] },
  },
  {
    slug: "chest-opener", name: "Standing chest opener", patterns: ["stretch", "mobility"], phases: ["warmup", "cooldown"], muscles: ["Chest", "Front shoulders"],
    difficulty: 1, impact: "low", met: 2.3, equipment: [], position: "standing", stress: ["shoulder"], mode: "time", tempo: 1,
    instructions: ["Stand tall and bring your arms forward.", "Open them wide with your palms forward.", "Lift your breastbone gently.", "Breathe in as you open, out as you close."],
    mistakes: ["Arching the lower back", "Forcing the arms behind you"],
    safety: ["Keep your hands below shoulder height if your shoulders are stiff."],
    anim: { view: "front", highlight: ["torso", "arms"], frames: [
      { pose: { ...FRONT, a: [74, 84], b: [74, 84], za: 34, zb: 34, ea: -4, eb: -4 }, label: "Arms forward (breathe out)", move: 1700, hold: 300 },
      { pose: { ...FRONT, a: [76, 86], b: [76, 86], za: -6, zb: -6, ea: -4, eb: -4 }, label: "Open wide (breathe in)", move: 1700, hold: 1200 },
    ] },
  },
  {
    slug: "cobra-stretch", name: "Cobra stretch", patterns: ["stretch"], phases: ["cooldown"], muscles: ["Abdominals", "Chest", "Spine"],
    difficulty: 1, impact: "low", met: 2.3, equipment: [], position: "prone", stress: ["lower_back", "wrist"], mode: "time", tempo: 1,
    instructions: ["Lie face down with your hands under your shoulders.", "Press gently to lift your chest.", "Keep your hips on the floor and shoulders away from your ears.", "Breathe slowly and lower."],
    mistakes: ["Pushing up too high", "Throwing the head back"],
    safety: ["Stay on your forearms if your lower back pinches."],
    anim: { view: "side", hands: { planted: "floor" }, props: MAT, highlight: ["torso"], frames: (() => {
      const low: Pose = { hip: [-10, 7.6], t: 94, a: ik(11, 1, "b"), b: ik(11, 1, "b"), za: 2.5, zb: 2.5, ea: 10, eb: 10, l: ik(-55.9, 2.6, "d"), m: ik(-55.9, 2.6, "d"), ft: -70, gz: 0 };
      return [
        { pose: low, label: "Hands under the shoulders", move: 1500, hold: 400 },
        { pose: { ...low, t: 128, c: -5, h: 6, gz: 0.3 }, label: "Lift the chest, hips stay down", move: 1500, hold: 1900 },
      ];
    })() },
  },
  {
    slug: "downward-dog", name: "Downward dog", patterns: ["stretch", "mobility"], phases: ["cooldown"], muscles: ["Hamstrings", "Calves", "Shoulders"],
    difficulty: 1, impact: "low", met: 2.5, equipment: [], position: "kneeling", stress: ["wrist", "shoulder"], mode: "time", tempo: 1,
    instructions: ["Start on hands and feet with your hips high.", "Press the floor away and lengthen your back.", "Ease one heel towards the floor, then the other.", "Breathe slowly."],
    mistakes: ["Rounding the back to straighten the legs", "Shrugging"],
    safety: ["Keep your knees bent if your hamstrings are tight.", "Skip it if head-down positions make you dizzy."],
    anim: { view: "side", hands: { planted: "floor" }, props: MAT, highlight: ["legs", "arms"], frames: (() => {
      const pedal: Keyframe = { pose: { hip: [-7, 46], t: 46, a: ik(36, 1, "b"), b: ik(36, 1, "b"), za: 1, zb: 1, ea: 10, eb: 10, l: onBall(-23, 88), m: onBall(-23, 58), fl: 88, fm: 58, gz: 0 }, label: "Hips high, ease one heel down", move: 1300, hold: 900 };
      return [pedal, flip(pedal, "Then the other")];
    })() },
  },
];
