"use server";

import { randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { endSession, signIn } from "@/lib/auth";
import { clientKeyFrom } from "@/lib/clientIp";
import { prisma } from "@/lib/db";
import { mailConfigured, sendAlreadyRegistered, sendSignupCode } from "@/lib/mail";
import { GENERAL_REFERENCE } from "@/lib/nutrition/reference";
import { demoLoginsAllowed, hashPassword, isPublishedLogin, needsRehash, newPasswordSchema, verifyPassword } from "@/lib/password";
import { safeNextPath } from "@/lib/redirect";
import { forClient, loginLimiters, signupCodeLimiters, signupLimiters } from "@/lib/sharedLimiter";
import { codeMatches, newCode, openSignup, type PendingSignup, sealSignup, SIGNUP_COOKIE, SIGNUP_MINUTES } from "@/lib/signupToken";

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

const SENDING_FAILED = "We couldn't send the email just now. Check the address and try again in a few minutes";

/** Email a fresh code and keep the unconfirmed sign-up in the visitor's encrypted cookie. Returns an error to show, or null. */
async function sendCode(who: Pick<PendingSignup, "email" | "name" | "passwordHash">): Promise<string | null> {
  const client = await clientKey();
  const wait = (await forClient(signupLimiters, client).take(client)) || (await signupCodeLimiters.byEmail.take(who.email)) || (await signupCodeLimiters.everyone.take("all"));
  if (wait > 0) return `Too many codes requested. Try again in ${inMinutes(wait)}.`;

  const code = newCode();
  if (mailConfigured()) {
    try {
      // An address that already has an account gets a different email, and this page looks the same either way,
      // so nobody can use sign-up to find out who has an account.
      if (await prisma.user.findUnique({ where: { email: who.email }, select: { id: true } })) await sendAlreadyRegistered(who.email);
      else await sendSignupCode(who.email, code, SIGNUP_MINUTES);
    } catch (e) {
      console.error("sign-up email failed:", (e as { code?: string }).code ?? "unknown error"); // no address or code in the log
      return SENDING_FAILED;
    }
  } else if (process.env.NODE_ENV !== "production") {
    console.log(`[development] email isn't set up. Sign-up code: ${code}`);
  } else {
    console.error("sign-up is off: GMAIL_USER / GMAIL_APP_PASSWORD are not set");
    return "New accounts can't be created right now. Please try again later";
  }

  (await cookies()).set(SIGNUP_COOKIE, await sealSignup({ ...who, id: randomUUID(), code }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/signup",
    maxAge: SIGNUP_MINUTES * 60,
  });
  return null;
}

const pendingSignup = async () => openSignup((await cookies()).get(SIGNUP_COOKIE)?.value);
const EXPIRED = "This sign-up has expired. Go back and enter your details again";

/** Step 1: check the form and email a code. The account is created by verifySignup, never here. */
export async function signup(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, password, name } = parsed.data;
  const error = await sendCode({ email, name: name || null, passwordHash: await hashPassword(password) });
  if (error) return { error };
  redirect("/signup/verify");
}

export async function resendSignupCode(): Promise<FormState> {
  const pending = await pendingSignup();
  if (!pending) return { error: EXPIRED };
  const error = await sendCode(pending);
  return error ? { error } : { ok: "We sent a new code. The old one no longer works" };
}

/** Step 2: the right code proves the address is theirs, so the account is created and signed in. */
export async function verifySignup(_: FormState, formData: FormData): Promise<FormState> {
  const code = z.string().trim().regex(/^\d{6}$/).safeParse(formData.get("code"));
  if (!code.success) return { error: "Enter the 6-digit code from the email" };
  const pending = await pendingSignup();
  if (!pending) return { error: EXPIRED };
  // Counted before the check, so parallel guesses can't all get through.
  if ((await signupCodeLimiters.guesses.take(pending.id)) > 0) return { error: "Too many wrong codes. Send a new code and try again" };
  if (!codeMatches(code.data, pending.code)) return { error: "That code isn't right. Check the latest email and try again" };

  const { email, name, passwordHash } = pending;
  let user;
  try {
    user = await prisma.user.create({
      data: { email, name, passwordHash, goal: { create: { ...GENERAL_REFERENCE, basis: "general_reference" } } },
    });
  } catch (e) {
    // The unique index: the same sign-up was confirmed twice, or the address got an account meanwhile.
    if ((e as { code?: string }).code === "P2002") return { error: "This email already has an account. Please sign in" };
    throw e;
  }
  (await cookies()).delete({ name: SIGNUP_COOKIE, path: "/signup" });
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
