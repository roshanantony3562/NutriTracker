/**
 * General reference targets used until the user sets their own.
 * These are illustrative adult reference values of the kind used on food labels.
 * They are NOT personalised, NOT clinical, and may not suit every person.
 */
export const GENERAL_REFERENCE = {
  energyKcal: 2000,
  proteinG: 50,
  carbsG: 260,
  fatG: 65,
  fibreG: 30,
  ironMg: 18,
  calciumMg: 1000,
  waterMl: 2000,
} as const;

export const REFERENCE_CAVEAT =
  "General reference values are illustrative adult estimates, not personal recommendations. " +
  "Needs vary with age, body size, activity, pregnancy and health conditions.";

export const SAFETY_NOTICE =
  "NutriTrack is a wellness and nutrition-awareness tool, not a medical device. It does not diagnose " +
  "deficiencies or prescribe diets. If you have a medical condition, are pregnant, have a history of " +
  "disordered eating, follow a prescribed diet or have significant allergies, please seek guidance " +
  "from a registered dietitian or clinician.";

/** Simple general guide (≈0.8 g protein per kg body weight). Only ever shown as a suggestion. */
export function proteinSuggestionFromWeight(weightKg: number): number | null {
  if (!Number.isFinite(weightKg) || weightKg < 25 || weightKg > 300) return null;
  return Math.round(weightKg * 0.8);
}
