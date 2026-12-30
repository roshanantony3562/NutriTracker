import { createHash, hkdfSync, randomInt, timingSafeEqual } from "node:crypto";
import { EncryptJWT, jwtDecrypt } from "jose";

/**
 * A sign-up waiting for its emailed code. It lives only in an encrypted cookie in the visitor's own browser,
 * so nothing about an unconfirmed person is stored on the server, and no account exists until the code is right.
 */
export const SIGNUP_COOKIE = "nt_signup";
export const SIGNUP_MINUTES = 15;

export interface PendingSignup {
  /** Changes with every code, so wrong guesses are counted per code. */
  id: string;
  email: string;
  name: string | null;
  passwordHash: string;
  code: string;
}

function key(): Uint8Array {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET is missing or too short — see .env.example");
  return new Uint8Array(hkdfSync("sha256", s, "", "vital-pending-signup", 32));
}

export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

export async function sealSignup(p: PendingSignup): Promise<string> {
  return new EncryptJWT({ ...p }).setProtectedHeader({ alg: "dir", enc: "A256GCM" }).setIssuedAt().setExpirationTime(`${SIGNUP_MINUTES}m`).encrypt(key());
}

export async function openSignup(token: string | undefined): Promise<PendingSignup | null> {
  if (!token) return null;
  try {
    const { payload: p } = await jwtDecrypt(token, key(), { keyManagementAlgorithms: ["dir"], contentEncryptionAlgorithms: ["A256GCM"], requiredClaims: ["exp"] });
    if (typeof p.id !== "string" || typeof p.email !== "string" || typeof p.passwordHash !== "string" || typeof p.code !== "string") return null;
    return { id: p.id, email: p.email, name: typeof p.name === "string" ? p.name : null, passwordHash: p.passwordHash, code: p.code };
  } catch {
    return null;
  }
}

const digest = (s: string) => createHash("sha256").update(s).digest();
export const codeMatches = (typed: string, code: string) => timingSafeEqual(digest(typed), digest(code));
