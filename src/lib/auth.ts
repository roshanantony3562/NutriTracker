import type { User } from "@prisma/client";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "./db";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, type SessionPayload, signSession, verifySession } from "./session";

export async function createSession(payload: SessionPayload) {
  const token = await signSession(payload);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

/** Start a session for a user (carries their current session version). */
export async function signIn(user: Pick<User, "id" | "role" | "sessionVersion">) {
  await createSession({ userId: user.id, role: user.role === "admin" ? "admin" : "user", version: user.sessionVersion });
}

/**
 * Sign out for real: the session version goes up, so any copy of the cookie stops working too.
 * Cookies are stateless, so this signs the person out on their other devices as well.
 */
export async function endSession() {
  const user = await sessionUser();
  if (user) await prisma.user.updateMany({ where: { id: user.id }, data: { sessionVersion: { increment: 1 } } });
  await destroySession();
}

export async function destroySession() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

/** The user behind the session cookie, if the cookie is valid and not from before a password change. */
async function sessionUser(): Promise<User | null> {
  const store = await cookies();
  const session = await verifySession(store.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user || user.sessionVersion !== (session.version ?? 0)) return null;
  return user;
}

/** Signed in (API routes use this). */
export async function getSession(): Promise<SessionPayload | null> {
  const user = await sessionUser();
  if (!user) return null;
  return { userId: user.id, role: user.role === "admin" ? "admin" : "user", version: user.sessionVersion };
}

/** Every server action / page must go through this: all queries are then scoped by user.id. */
export async function requireUser() {
  const user = await sessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/dashboard");
  return user;
}
