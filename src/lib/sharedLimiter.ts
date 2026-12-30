import { createHash } from "node:crypto";
import { prisma } from "./db";

/**
 * Fixed-window limits stored in PostgreSQL, so every server instance counts together. On a serverless
 * host each instance has its own memory, and an in-memory counter could be dodged by reaching another one.
 * (The middleware keeps the cheap in-memory limits in rateLimit.ts as a first line; it can't reach the database.)
 */
export class SharedLimiter {
  constructor(
    private readonly name: string,
    private readonly opts: { max: number; windowMs: number },
  ) {}

  /** Hashed, so the table never holds an email or an IP address in the clear. */
  private id(key: string): string {
    return createHash("sha256").update(`${this.name}:${key}`).digest("hex");
  }

  /**
   * Count one attempt BEFORE doing the slow work. Returns 0 if it may go ahead, else the milliseconds to
   * wait. One atomic statement: parallel requests queue on the row, so exactly `max` get through.
   */
  async take(key: string): Promise<number> {
    const id = this.id(key);
    const seconds = this.opts.windowMs / 1000;
    const taken = await prisma.$queryRaw<{ count: number }[]>`
      INSERT INTO "RateLimit" ("id", "count", "expiresAt")
      VALUES (${id}, 1, now() + make_interval(secs => ${seconds}::double precision))
      ON CONFLICT ("id") DO UPDATE SET
        "count" = CASE WHEN "RateLimit"."expiresAt" <= now() THEN 1 ELSE "RateLimit"."count" + 1 END,
        "expiresAt" = CASE WHEN "RateLimit"."expiresAt" <= now() THEN EXCLUDED."expiresAt" ELSE "RateLimit"."expiresAt" END
      WHERE "RateLimit"."expiresAt" <= now() OR "RateLimit"."count" < ${this.opts.max}::int
      RETURNING "count"`;
    if (taken.length) {
      if (Math.random() < 0.01) await prisma.$executeRaw`DELETE FROM "RateLimit" WHERE "expiresAt" < now() - interval '1 day'`;
      return 0;
    }
    const row = await prisma.$queryRaw<{ ms: number }[]>`
      SELECT (extract(epoch FROM "expiresAt" - now()) * 1000)::double precision AS ms FROM "RateLimit" WHERE "id" = ${id}`;
    return Math.max(1, Math.ceil(row[0]?.ms ?? 1));
  }

  /** Give back one attempt that turned out to be fine. */
  async release(key: string): Promise<void> {
    await prisma.$executeRaw`UPDATE "RateLimit" SET "count" = GREATEST("count" - 1, 0) WHERE "id" = ${this.id(key)}`;
  }

  async reset(key: string): Promise<void> {
    await prisma.$executeRaw`DELETE FROM "RateLimit" WHERE "id" = ${this.id(key)}`;
  }
}

const MIN = 60_000;

export const loginLimiters = {
  /** One account: 5 wrong passwords per 15 minutes. */
  byEmail: new SharedLimiter("login-email", { max: 5, windowMs: 15 * MIN }),
  /** One client trying many accounts. */
  byIp: new SharedLimiter("login-ip", { max: 20, windowMs: 15 * MIN }),
  /** All visitors together, when their addresses can't be trusted (see clientIp.ts). */
  direct: new SharedLimiter("login-direct", { max: 100, windowMs: 15 * MIN }),
};

/** Sign-up codes requested per hour. */
export const signupLimiters = {
  byIp: new SharedLimiter("signup-ip", { max: 10, windowMs: 60 * MIN }),
  direct: new SharedLimiter("signup-direct", { max: 40, windowMs: 60 * MIN }),
};

/** Emailed sign-up codes. */
export const signupCodeLimiters = {
  /** One address: 5 emails an hour, so nobody's inbox can be flooded. */
  byEmail: new SharedLimiter("signup-email", { max: 5, windowMs: 60 * MIN }),
  /** All sign-ups together: stays under Gmail's daily sending limit. */
  everyone: new SharedLimiter("signup-emails", { max: 300, windowMs: 24 * 60 * MIN }),
  /** Tries per code. */
  guesses: new SharedLimiter("signup-guess", { max: 5, windowMs: 60 * MIN }),
};

/** The limiter that fits a key from clientKeyFrom(). */
export function forClient(limiters: { byIp: SharedLimiter; direct: SharedLimiter }, clientKey: string): SharedLimiter {
  return clientKey === "direct" ? limiters.direct : limiters.byIp;
}

/** Assistant requests per user, to protect the Gemini quota. */
export const ASSISTANT_LIMIT = { max: 30, windowMin: 10 } as const;
export const assistantLimiter = new SharedLimiter("assistant", { max: ASSISTANT_LIMIT.max, windowMs: ASSISTANT_LIMIT.windowMin * MIN });

/** The two heavy API routes, per user per minute. */
export const parseLimiter = new SharedLimiter("parse", { max: 30, windowMs: MIN });
export const exportLimiter = new SharedLimiter("export", { max: 10, windowMs: MIN });
