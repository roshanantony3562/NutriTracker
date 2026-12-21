"use server";

import bcrypt from "bcryptjs";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { destroySession, signIn } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loginLimiters } from "@/lib/rateLimit";
import { GENERAL_REFERENCE } from "@/lib/nutrition/reference";

export type FormState = { error?: string; ok?: string } | undefined;

const signupSchema = z.object({
  name: z.string().trim().max(60).optional(),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});

export async function signup(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, password, name } = parsed.data;

  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) return { error: "An account with this email already exists" };

  const user = await prisma.user.create({
    data: {
      email,
      name: name || null,
      passwordHash: await bcrypt.hash(password, 10),
      goal: { create: { ...GENERAL_REFERENCE, basis: "general_reference" } },
    },
  });
  await signIn(user);
  redirect("/onboarding");
}

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
  next: z.string().optional(),
});

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, password, next } = parsed.data;

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const wait = Math.max(loginLimiters.byEmail.retryAfterMs(email), loginLimiters.byIp.retryAfterMs(ip));
  if (wait > 0) {
    const minutes = Math.ceil(wait / 60_000);
    return { error: `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.` };
  }

  const user = await prisma.user.findUnique({ where: { email } });
  // Same message for unknown email / wrong password (no account enumeration).
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    loginLimiters.byEmail.recordFailure(email);
    loginLimiters.byIp.recordFailure(ip);
    return { error: "Email or password is incorrect" };
  }

  loginLimiters.byEmail.reset(email);
  await signIn(user);
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
  redirect(safeNext ?? (user.role === "admin" ? "/admin" : user.onboarded ? "/dashboard" : "/onboarding"));
}

export async function logout() {
  await destroySession();
  redirect("/login");
}
