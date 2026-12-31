/* Workout module vocabulary. SQLite has no enums: these lists validate the String columns. */

export const FITNESS_GOALS = ["weight_loss", "weight_gain", "muscle_building", "strength", "general_fitness", "endurance", "maintain"] as const;
export type FitnessGoal = (typeof FITNESS_GOALS)[number];
export const FITNESS_GOAL_LABEL: Record<FitnessGoal, string> = {
  weight_loss: "Weight loss",
  weight_gain: "Weight gain",
  muscle_building: "Muscle building",
  strength: "Muscle strength",
  general_fitness: "General fitness",
  endurance: "Endurance",
  maintain: "Maintain current weight",
};
export const FITNESS_GOAL_HINT: Record<FitnessGoal, string> = {
  weight_loss: "Circuits that keep you moving, with cardio between strength moves",
  weight_gain: "Strength work with longer rests and little cardio, so food goes to muscle",
  muscle_building: "More sets in the 8–12 rep range, split across body parts",
  strength: "Harder variations, fewer reps, longer rests",
  general_fitness: "A balanced mix of strength, cardio and mobility",
  endurance: "Higher reps, timed intervals and short rests",
  maintain: "Steady, moderate sessions to keep what you have",
};

export const EXPERIENCE_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type Experience = (typeof EXPERIENCE_LEVELS)[number];
export const EXPERIENCE_LABEL: Record<Experience, string> = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };
export const EXPERIENCE_HINT: Record<Experience, string> = {
  beginner: "New to exercise, or back after a long break",
  intermediate: "Training regularly for a few months",
  advanced: "Training consistently for a year or more",
};

export const SESSION_MINUTES = [10, 15, 20, 30, 45, 60] as const;
export const DAYS_PER_WEEK = [2, 3, 4, 5, 6] as const;

export const EQUIPMENT = ["chair", "dumbbells", "bands", "pullup_bar"] as const;
export type Equipment = (typeof EQUIPMENT)[number];
export const EQUIPMENT_LABEL: Record<Equipment, string> = { chair: "Sturdy chair or step", dumbbells: "Dumbbells", bands: "Resistance bands", pullup_bar: "Pull-up bar" };

/** Joint areas an exercise loads. A limitation with the same name rules the exercise out. */
export const JOINTS = ["knee", "lower_back", "shoulder", "wrist", "ankle", "hip", "neck"] as const;
export type Joint = (typeof JOINTS)[number];

export const LIMITATIONS = [...JOINTS, "no_jumping", "no_floor", "heart", "pregnancy"] as const;
export type Limitation = (typeof LIMITATIONS)[number];
export const LIMITATION_LABEL: Record<Limitation, string> = {
  knee: "Knee pain or injury",
  lower_back: "Lower back pain",
  shoulder: "Shoulder pain or injury",
  wrist: "Wrist pain",
  ankle: "Ankle or foot pain",
  hip: "Hip pain",
  neck: "Neck pain",
  no_jumping: "No jumping (low impact only)",
  no_floor: "Can't get down to the floor",
  heart: "Heart or blood pressure condition",
  pregnancy: "Pregnant or recently gave birth",
};

export const SESSION_STATUSES = ["planned", "in_progress", "paused", "completed"] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];
export const EXERCISE_STATUSES = ["pending", "done", "skipped"] as const;
export type ExerciseStatus = (typeof EXERCISE_STATUSES)[number];
export type Phase = "warmup" | "main" | "cooldown";
export const PHASE_LABEL: Record<Phase, string> = { warmup: "Warm-up", main: "Workout", cooldown: "Cool-down" };

export const isFitnessGoal = (v: string): v is FitnessGoal => (FITNESS_GOALS as readonly string[]).includes(v);
export const isExperience = (v: string): v is Experience => (EXPERIENCE_LEVELS as readonly string[]).includes(v);
export const isLimitation = (v: string): v is Limitation => (LIMITATIONS as readonly string[]).includes(v);
export const isEquipment = (v: string): v is Equipment => (EQUIPMENT as readonly string[]).includes(v);
