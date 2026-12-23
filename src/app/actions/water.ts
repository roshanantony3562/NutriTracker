"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { isLoggableDate } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { isId } from "@/lib/ids";
import type { ActionResult } from "./meals";

const schema = z.object({
  date: z.string().refine(isLoggableDate, "You can only log water for today or earlier"),
  ml: z.coerce.number().int("Use whole millilitres").min(10, "At least 10 ml").max(3000, "At most 3000 ml at once"),
});

export async function addWater(input: z.input<typeof schema>): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await prisma.hydrationLog.create({ data: { userId: user.id, ...parsed.data } });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteWater(id: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!isId(id)) return { ok: false, error: "Entry not found" };
  const { count } = await prisma.hydrationLog.deleteMany({ where: { id, userId: user.id } });
  revalidatePath("/", "layout");
  return count ? { ok: true } : { ok: false, error: "Entry not found" };
}
