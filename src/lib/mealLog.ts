import { prisma } from "./db";

/** Find-or-create the user's meal log for a slot. Retries once if a parallel request created it first. */
export async function upsertMealLog(userId: string, date: string, mealType: string) {
  const args = {
    where: { userId_date_mealType: { userId, date, mealType } },
    update: {},
    create: { userId, date, mealType },
  };
  try {
    return await prisma.mealLog.upsert(args);
  } catch (e) {
    if ((e as { code?: string }).code !== "P2002") throw e;
    return prisma.mealLog.upsert(args);
  }
}
