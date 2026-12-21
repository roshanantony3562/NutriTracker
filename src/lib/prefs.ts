import type { User } from "@prisma/client";
import type { PrefValues } from "@/components/PreferencesForm";
import { parseList } from "./json";

export function prefValues(user: User): PrefValues {
  return {
    name: user.name ?? "",
    dietPattern: user.dietPattern,
    dislikes: parseList(user.dislikes).join(", "),
    allergies: parseList(user.allergies).join(", "),
    availableIngredients: parseList(user.availableIngredients).join(", "),
    wellnessGoal: user.wellnessGoal,
    aiConsent: user.aiConsent,
  };
}
