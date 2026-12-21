import type { User } from "@prisma/client";
import { BASIS_LABEL, fmtNutrient as fmt, getDay, userPrefs } from "@/lib/data";
import { formatDay, hourNow, todayIso } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { DIET_LABEL, MEAL_LABEL, MEAL_TYPES, NUTRIENT_META } from "@/lib/nutrition/types";

const GOAL_LABEL: Record<string, string> = {
  balanced: "Balanced eating",
  more_protein: "More protein",
  more_fibre: "More fibre",
  energy_awareness: "Energy awareness",
};

const STATUS_TEXT: Record<string, string> = {
  below: "possibly low so far",
  on_track: "on track",
  above: "above expected so far",
  unknown: "unknown (items lack data)",
  insufficient_data: "not enough logged to judge",
  no_target: "no target set",
};

/**
 * A compact plain-text summary of the user's day for the assistant.
 * Data minimisation: no name, email, weight or body measurements; only what the assistant needs
 * to give food advice (log, targets, diet, allergies, dislikes, a special-needs flag).
 */
export async function buildDayContext(user: User, date = todayIso()): Promise<string> {
  const [day, body] = await Promise.all([
    getDay(user.id, date),
    prisma.bodyProfile.findUnique({ where: { userId: user.id }, select: { specialNeeds: true } }),
  ]);
  const prefs = userPrefs(user);
  const isToday = date === todayIso();
  const lines: string[] = [];

  lines.push("NutriTrack context (app data, not written by the user):");
  lines.push(`- Date: ${formatDay(date)}${isToday ? ` (today, about ${hourNow()}:00 local time)` : " (a past day)"}`);
  lines.push(`- Diet: ${DIET_LABEL[prefs.diet]}`);
  lines.push(`- Allergies: ${prefs.allergies.length ? prefs.allergies.join(", ") : "none declared"}`);
  lines.push(`- Dislikes: ${prefs.dislikes.length ? prefs.dislikes.join(", ") : "none declared"}`);
  if (prefs.availableIngredients.length) lines.push(`- Ingredients at home: ${prefs.availableIngredients.join(", ")}`);
  lines.push(`- Wellness goal: ${GOAL_LABEL[user.wellnessGoal] ?? "Balanced eating"}`);
  if (body?.specialNeeds) lines.push("- Special needs: yes (pregnancy, a diet-related medical condition or a history of disordered eating). Keep advice general and suggest a clinician.");
  lines.push(`- Targets are ${BASIS_LABEL[day.basis]}.`);

  lines.push("", "Meals logged:");
  for (const m of MEAL_TYPES) {
    const meal = day.meals.find((x) => x.mealType === m);
    const items = meal?.items ?? [];
    lines.push(
      items.length
        ? `- ${MEAL_LABEL[m]}: ${items.map((i) => `${i.foodName} (${i.servingQty !== 1 ? `${i.servingQty} × ` : ""}${i.servingLabel})`).join("; ")}`
        : `- ${MEAL_LABEL[m]}: not logged`,
    );
  }

  lines.push("", `Nutrients so far vs daily target (${day.completeness.summary}):`);
  for (const gap of day.gaps) {
    const { label, unit } = NUTRIENT_META[gap.key];
    const logged = gap.logged === null ? "unknown" : `${gap.partial ? "at least " : ""}${fmt(gap.logged, gap.key)} ${unit}`;
    const target = gap.target === null ? "no target" : `${fmt(gap.target, gap.key)} ${unit}`;
    lines.push(`- ${label}: ${logged} of ${target}; ${STATUS_TEXT[gap.status] ?? gap.status}`);
  }
  lines.push(`- Water: ${(day.waterTotal / 1000).toFixed(1)} L of ${(day.waterMl / 1000).toFixed(1)} L`);

  return lines.join("\n");
}
