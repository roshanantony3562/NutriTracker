import { Cookie, Moon, Sun, Sunrise, type LucideIcon } from "lucide-react";
import type { MealType } from "./nutrition/types";

/** Shared meal accents (outside the dashboard cards): a pale wash, a strong colour (AA on white) and an icon. */
export const MEAL_THEME: Record<MealType, { wash: string; solid: string; icon: LucideIcon }> = {
  breakfast: { wash: "linear-gradient(120deg, #fff0c9 0%, #ffe6cc 60%, #fff8ee 100%)", solid: "#c2410c", icon: Sunrise },
  lunch: { wash: "linear-gradient(120deg, #e3f4e8 0%, #f2faf4 100%)", solid: "#1f7a3d", icon: Sun },
  dinner: { wash: "linear-gradient(120deg, #2a1f50 0%, #4a3b95 100%)", solid: "#5b45c9", icon: Moon },
  snack: { wash: "linear-gradient(120deg, #ffe4ec 0%, #fff3f6 100%)", solid: "#be2f68", icon: Cookie },
};
