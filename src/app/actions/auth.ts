"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { endSession, signIn } from "@/lib/auth";
import { clientKeyFrom } from "@/lib/clientIp";
import { prisma } from "@/lib/db";
import { GENERAL_REFERENCE } from "@/lib/nutrition/reference";
import { demoLoginsAllowed, hashPassword, isPublishedLogin, needsRehash, newPasswordSchema, verifyPassword } from "@/lib/password";
import { safeNextPath } from "@/lib/redirect";
import { forClient, loginLimiters, signupLimiters } from "@/lib/sharedLimiter";

export type FormState = { error?: string; ok?: string } | undefined;

const signupSchema = z.object({
  name: z.string().trim().max(60).optional(),
  email: z.string().trim().toLowerCase().max(254, "Enter a valid email").email("Enter a valid email"),
  password: newPasswordSchema,
});

const clientKey = async () => clientKeyFrom((await headers()).get("x-forwarded-for"));
const inMinutes = (ms: number) => {
  const m = Math.ceil(ms / 60_000);
  return `${m} minute${m === 1 ? "" : "s"}`;
};

export async function signup(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, password, name } = parsed.data;

  const client = await clientKey();
  const wait = await forClient(signupLimiters, client).take(client);
  if (wait > 0) return { error: `Too many sign-ups from here. Try again in ${inMinutes(wait)}.` };

  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) return { error: "An account with this email already exists" };

  const passwordHash = await hashPassword(password);
  let user;
  try {
    user = await prisma.user.create({
      data: { email, name: name || null, passwordHash, goal: { create: { ...GENERAL_REFERENCE, basis: "general_reference" } } },
    });
  } catch (e) {
    // Two sign-ups with one email at the same moment: the unique index lets only one through.
    if ((e as { code?: string }).code === "P2002") return { error: "An account with this email already exists" };
    throw e;
  }
  await signIn(user);
  redirect("/onboarding");
}

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(254, "Enter a valid email").email("Enter a valid email"),
  password: z.string().min(1, "Enter your password").max(1024, "Email or password is incorrect"),
  next: z.string().optional(),
});

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, password, next } = parsed.data;

  const client = await clientKey();
  const clients = forClient(loginLimiters, client);
  // Counted now and given back on success: hashing is slow, and parallel guesses must not all pass a check done first.
  let wait = await clients.take(client);
  if (wait === 0) {
    wait = await loginLimiters.byEmail.take(email);
    if (wait > 0) await clients.release(client); // refused for the account, so it isn't an attempt by this client
  }
  if (wait > 0) return { error: `Too many failed attempts. Try again in ${inMinutes(wait)}.` };

  const user = await prisma.user.findUnique({ where: { email } });
  // Same message, and about the same time taken, for an unknown email and a wrong password.
  if (!(await verifyPassword(password, user?.passwordHash)) || !user) return { error: "Email or password is incorrect" };
  if (isPublishedLogin(email, password) && !demoLoginsAllowed()) return { error: "Demo logins are switched off on this server" };

  await Promise.all([loginLimiters.byEmail.reset(email), clients.release(client)]);
  if (needsRehash(user.passwordHash)) await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password) } });
  await signIn(user);
  redirect(safeNextPath(next) ?? (user.role === "admin" ? "/admin" : user.onboarded ? "/dashboard" : "/onboarding"));
}

export async function logout() {
  await endSession();
  redirect("/login");
}
