"use server";

/*
 * Kept apart from workout.ts on purpose. /admin/workouts uses this switch, and an action sent from another page is
 * forwarded to any page that bundles its file. If that were the admin page, saving workout progress would be refused.
 */

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { requireUser } from "@/lib/auth";
import { DEMO_COOKIE } from "@/lib/workout/data";
import { isCharacter } from "@/lib/workout/render";
import type { ActionResult } from "./meals";

/** Remember which demo athlete (female / male) to show in the exercise figures. */
export async function setDemoCharacter(character: string): Promise<ActionResult> {
  await requireUser();
  if (!isCharacter(character)) return { ok: false, error: "Choose the woman or the man" };
  (await cookies()).set(DEMO_COOKIE, character, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true });
  revalidatePath("/workout", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/admin/workouts");
  return { ok: true };
}
