import { prisma } from "./db";

/** URL of the user's photo (with a version so a new photo isn't cached), or null when none is set. */
export async function avatarUrl(userId: string): Promise<string | null> {
  const a = await prisma.userAvatar.findUnique({ where: { userId }, select: { updatedAt: true } });
  return a ? `/api/avatar?v=${a.updatedAt.getTime()}` : null;
}
