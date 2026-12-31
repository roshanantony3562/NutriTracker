import { NextResponse } from "next/server";
import { privateJson, tooMany } from "@/lib/apiResponse";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { exportLimiter } from "@/lib/sharedLimiter";

/** FR-13: export all of the signed-in user's personal data as JSON. */
export async function GET() {
  const session = await getSession();
  if (!session) return privateJson({ error: "Not signed in" }, 401);
  const wait = await exportLimiter.take(session.userId);
  if (wait > 0) return tooMany(wait);
  const userId = session.userId;
  const [user, goal, mealLogs, hydration, suggestions, feedback, reminders, foods, bodyProfile, weightHistory, avatar, fitnessProfile, workoutProgram, workoutCustomDays, workouts] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        email: true, name: true, dietPattern: true, dislikes: true, allergies: true, availableIngredients: true,
        budgetPerMealInr: true, wellnessGoal: true, weightFeatures: true, weightKg: true, aiConsent: true, createdAt: true,
      },
    }),
    prisma.nutritionGoal.findUnique({ where: { userId } }),
    prisma.mealLog.findMany({ where: { userId }, include: { items: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } }, orderBy: { date: "asc" } }),
    prisma.hydrationLog.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    prisma.mealSuggestion.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    prisma.userFeedback.findMany({ where: { userId } }),
    prisma.reminder.findMany({ where: { userId } }),
    prisma.food.findMany({ where: { createdById: userId }, include: { nutrients: true, servings: true, recipe: { include: { ingredients: true } } } }),
    prisma.bodyProfile.findUnique({ where: { userId } }),
    prisma.weightEntry.findMany({ where: { userId }, orderBy: { date: "asc" } }),
    prisma.userAvatar.findUnique({ where: { userId } }),
    prisma.fitnessProfile.findUnique({ where: { userId } }),
    prisma.workoutProgram.findUnique({ where: { userId } }),
    prisma.workoutCustomDay.findMany({ where: { userId }, orderBy: { weekday: "asc" } }),
    prisma.workoutSession.findMany({ where: { userId }, include: { exercises: { orderBy: { position: "asc" } } }, orderBy: { date: "asc" } }),
  ]);
  const profilePhoto = avatar ? { contentType: "image/jpeg", updatedAt: avatar.updatedAt, base64: Buffer.from(avatar.data).toString("base64") } : null;
  const body = JSON.stringify(
    { exportedAt: new Date().toISOString(), user, profilePhoto, goal, bodyProfile, weightHistory, mealLogs, hydration, fitnessProfile, workoutProgram, workoutCustomDays, workouts, suggestions, feedback, reminders, customFoods: foods },
    null,
    2,
  );
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="vital-export-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
