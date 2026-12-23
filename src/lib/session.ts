/** Edge-safe session token helpers (used by middleware and server code). */
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "nt_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export interface SessionPayload {
  userId: string;
  role: "user" | "admin";
  /** Must match User.sessionVersion; a password change/reset bumps it so older cookies stop working. */
  version?: number;
}

function secretKey(): Uint8Array {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET is missing or too short — see .env.example");
  return new TextEncoder().encode(s);
}

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ role: payload.role, v: payload.version ?? 0 })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey());
}

export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"], requiredClaims: ["sub", "iat", "exp"] });
    if (typeof payload.sub !== "string") return null;
    return { userId: payload.sub, role: payload.role === "admin" ? "admin" : "user", version: typeof payload.v === "number" ? payload.v : 0 };
  } catch {
    return null;
  }
}
