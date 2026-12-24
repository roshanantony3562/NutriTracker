import type { Character } from "./render";

/**
 * Rigged character files, if there are any. Put a humanoid `.glb` in public/models/ and name it here,
 * for example `female: "/models/female.glb"`: it then performs every exercise in place of the built-in
 * athlete. See docs/workout-models.md for what a file needs. Without one (or if it fails to load) the
 * built-in athlete is used.
 */
export const ATHLETE_MODELS: Partial<Record<Character, string>> = {};
