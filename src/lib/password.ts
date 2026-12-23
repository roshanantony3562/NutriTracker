import bcrypt from "bcryptjs";
import { z } from "zod";

export const BCRYPT_COST = 12;
/** bcrypt ignores everything after 72 bytes, so longer passwords are refused rather than silently cut. */
const MAX_BYTES = 72;

const COMMON = new Set([
  "password", "password1", "password12", "password123", "password1234", "passw0rd", "p@ssw0rd", "p@ssword", "12345678", "123456789", "1234567890",
  "87654321", "11111111", "00000000", "88888888", "12341234", "123123123", "qwertyui", "qwertyuiop", "qwerty123", "1q2w3e4r", "1qaz2wsx", "asdfghjkl",
  "iloveyou", "sunshine", "princess", "football", "baseball", "superman", "letmein1", "welcome1", "welcome123", "abcd1234", "abc12345", "admin123",
  "admin1234", "demo1234", "test1234", "changeme", "computer", "whatever", "trustno1", "india123", "krishna1",
]);

/** Rules for a NEW password. Sign-in doesn't use this, so existing accounts are never locked out by it. */
export const newPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .refine((v) => new TextEncoder().encode(v).length <= MAX_BYTES, `Password must be at most ${MAX_BYTES} characters`)
  .refine((v) => !COMMON.has(v.toLowerCase()) && new Set(v).size > 2, "That password is too easy to guess. Choose a different one");

export const hashPassword = (password: string) => bcrypt.hash(password, BCRYPT_COST);

/** Hashes made with an older, cheaper cost are upgraded at the next successful sign-in. */
export function needsRehash(hash: string): boolean {
  const cost = Number(/^\$2[aby]\$(\d\d)\$/.exec(hash)?.[1]);
  return !(cost >= BCRYPT_COST);
}

// A valid hash of a random value nobody knows, used so an unknown email takes as long as a wrong password.
let dummy: Promise<string> | undefined;

export async function verifyPassword(password: string, hash: string | undefined): Promise<boolean> {
  dummy ??= hashPassword(crypto.randomUUID());
  if (hash) {
    if (await bcrypt.compare(password, hash)) return true;
    if (!needsRehash(hash)) return false;
  }
  await bcrypt.compare(password, await dummy);
  return false;
}

/** The seeded demo logins. Their passwords are printed in a public repository, so anyone can know them. */
const PUBLISHED: Record<string, string> = { "admin@nutritrack.local": "admin1234", "demo@nutritrack.local": "demo1234" };

/** Allowed in development, and in production only when the owner opts in with DEMO_LOGINS=true. */
export function demoLoginsAllowed(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.DEMO_LOGINS === "true";
}

export function isPublishedLogin(email: string, password: string): boolean {
  return Object.hasOwn(PUBLISHED, email) && PUBLISHED[email] === password;
}
