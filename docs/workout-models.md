# Using your own 3D characters in the workout demos

The demos use a rigged woman and man from Microsoft Rocketbox (MIT licence, see
`public/models/LICENSE.txt`), with athletes made in code as the fallback. To use another character:

1. Put the file in `public/models/`, e.g. `public/models/female.glb`.
2. Name it in `src/lib/workout/models.ts`:
   ```ts
   export const ATHLETE_MODELS = { female: "/models/female.glb", male: "/models/male.glb" };
   ```

All exercises are retargeted to it automatically. If the file is missing or unusable, the built-in
athlete is shown and the browser console says why.

## What the file needs

- **Format:** `.glb` (glTF binary). Convert `.fbx` with Blender: *File > Import > FBX*, then *File > Export > glTF 2.0*.
- **A humanoid skeleton with skin weights.** A model without bones cannot move; upload it to
  [Mixamo](https://www.mixamo.com) to have it rigged. Mixamo, Unreal, Character Creator, Rigify, VRM and 3ds Max Biped bone names are recognised.
- **Resting pose:** A-pose or T-pose, standing, feet flat. A character modelled in a pose (hand on hip, hand at the face) will not deform well.
- **Size:** aim for under 5 MB and 60,000 triangles, textures of 1024 px. No Draco, Meshopt or KTX2 compression.
- **Licence:** it must allow use in an app. Check the model page and give credit where it asks for it.

No animations are needed in the file. Limits: the glow on working muscles belongs to the built-in
athlete only. A character with shorter arms leans further to reach the floor in push-ups.
