/**
 * Fixed-window counters: password guessing, sign-ups, assistant use and general API abuse.
 *
 * In-memory on purpose: the app is a single local Node process (SQLite),
 * so there is nothing to share between instances. A restart clears it.
 * For a multi-instance deployment, move this to the database or Redis.
 */

export type LimiterOptions = {
  /** Failures allowed inside one window before the key is locked. */
  maxFailures: number;
  /** Window (and lockout) length in milliseconds. */
  windowMs: number;
};

const MAX_KEYS = 10_000;

type Entry = { failures: number; windowStart: number };

export class FailureLimiter {
  private entries = new Map<string, Entry>();

  constructor(
    private readonly opts: LimiterOptions,
    private readonly now: () => number = Date.now,
  ) {}

  private current(key: string): Entry | undefined {
    const e = this.entries.get(key);
    if (e && this.now() - e.windowStart >= this.opts.windowMs) {
      this.entries.delete(key);
      return undefined;
    }
    return e;
  }

  /** Milliseconds until the key may try again, or 0 if it is not locked. */
  retryAfterMs(key: string): number {
    const e = this.current(key);
    if (!e || e.failures < this.opts.maxFailures) return 0;
    return e.windowStart + this.opts.windowMs - this.now();
  }

  recordFailure(key: string): void {
    const e = this.current(key);
    if (e) e.failures += 1;
    else this.entries.set(key, { failures: 1, windowStart: this.now() });
    if (this.entries.size > MAX_KEYS) this.prune();
  }

  /**
   * Count one attempt BEFORE doing the slow work, so parallel requests can't all slip past the check.
   * Returns 0 if the attempt may go ahead, else the milliseconds to wait (a refused attempt isn't counted).
   */
  take(key: string): number {
    const wait = this.retryAfterMs(key);
    if (wait === 0) this.recordFailure(key);
    return wait;
  }

  /** Give back one attempt counted by take() that turned out to be fine. */
  release(key: string): void {
    const e = this.current(key);
    if (e && e.failures > 0) e.failures -= 1;
  }

  /** Call on a successful login so honest typos don't accumulate. */
  reset(key: string): void {
    this.entries.delete(key);
  }

  private prune(): void {
    for (const key of [...this.entries.keys()]) this.current(key);
    // Still full of live keys (someone is inventing them): drop the oldest so memory stays bounded.
    for (const key of this.entries.keys()) {
      if (this.entries.size <= MAX_KEYS) break;
      this.entries.delete(key);
    }
  }
}

const FIFTEEN_MIN = 15 * 60 * 1000;

// Survive Next.js dev hot reloads, like the Prisma client does.
const g = globalThis as unknown as {
  __loginLimiters?: { byEmail: FailureLimiter; byIp: FailureLimiter; direct: FailureLimiter };
  __assistantLimiter?: FailureLimiter;
  __signupLimiters?: { byIp: FailureLimiter; direct: FailureLimiter };
  __signupCodeLimiters?: { byEmail: FailureLimiter; everyone: FailureLimiter; guesses: FailureLimiter };
};

/**
 * Assistant requests per user: 30 per 10 minutes, to protect the Gemini quota.
 * Every request is "recorded" (not only failures), so this works as a plain fixed-window counter.
 */
export const ASSISTANT_LIMIT = { max: 30, windowMin: 10 } as const;
export const assistantLimiter =
  g.__assistantLimiter ?? (g.__assistantLimiter = new FailureLimiter({ maxFailures: ASSISTANT_LIMIT.max, windowMs: ASSISTANT_LIMIT.windowMin * 60 * 1000 }));

export const loginLimiters =
  g.__loginLimiters ??
  (g.__loginLimiters = {
    /** One account: 5 wrong passwords per 15 minutes. */
    byEmail: new FailureLimiter({ maxFailures: 5, windowMs: FIFTEEN_MIN }),
    /** One client trying many accounts: 20 failures per 15 minutes. */
    byIp: new FailureLimiter({ maxFailures: 20, windowMs: FIFTEEN_MIN }),
    /** All visitors together, when their addresses can't be trusted (see clientIp.ts). */
    direct: new FailureLimiter({ maxFailures: 100, windowMs: FIFTEEN_MIN }),
  });

const ONE_HOUR = 60 * 60 * 1000;

/** Sign-up codes requested per hour. */
export const signupLimiters =
  g.__signupLimiters ??
  (g.__signupLimiters = {
    byIp: new FailureLimiter({ maxFailures: 10, windowMs: ONE_HOUR }),
    direct: new FailureLimiter({ maxFailures: 40, windowMs: ONE_HOUR }),
  });

/** Emailed sign-up codes. */
export const signupCodeLimiters =
  g.__signupCodeLimiters ??
  (g.__signupCodeLimiters = {
    /** One address: 5 emails an hour, so nobody's inbox can be flooded. */
    byEmail: new FailureLimiter({ maxFailures: 5, windowMs: ONE_HOUR }),
    /** All sign-ups together: stays under Gmail's daily sending limit. */
    everyone: new FailureLimiter({ maxFailures: 300, windowMs: 24 * ONE_HOUR }),
    /** Tries per code. */
    guesses: new FailureLimiter({ maxFailures: 5, windowMs: ONE_HOUR }),
  });

/** The limiter that fits a key from clientKeyFrom(). */
export function forClient<T extends { byIp: FailureLimiter; direct: FailureLimiter }>(limiters: T, clientKey: string): FailureLimiter {
  return clientKey === "direct" ? limiters.direct : limiters.byIp;
}

const ONE_MIN = 60 * 1000;

/**
 * Requests per signed-in user per minute, checked in the middleware before any work is done. Set far above
 * what a person tapping quickly can reach. /api/parse scores the whole catalogue and /api/export reads
 * everything the user has, so those two are tighter.
 */
const requestRules: { name: string; max: number; test: (method: string, path: string) => boolean }[] = [
  { name: "parse", max: 30, test: (_m, p) => p === "/api/parse" },
  { name: "export", max: 10, test: (_m, p) => p === "/api/export" },
  { name: "write", max: 240, test: (m) => m !== "GET" && m !== "HEAD" },
  { name: "api", max: 240, test: (_m, p) => p.startsWith("/api/") },
  { name: "page", max: 600, test: () => true },
];
const requestLimiters = new Map(requestRules.map((r) => [r.name, new FailureLimiter({ maxFailures: r.max, windowMs: ONE_MIN })]));

/** Milliseconds this user must wait before the request may run, or 0. */
export function takeRequest(userId: string, method: string, path: string): number {
  const rule = requestRules.find((r) => r.test(method, path))!;
  return requestLimiters.get(rule.name)!.take(userId);
}
