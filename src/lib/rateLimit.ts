/**
 * In-memory fixed-window counters for the middleware: a cheap first line that needs no database.
 * Each server instance counts on its own, so sign-in, sign-up, the assistant and the heavy API routes
 * also have limits shared through the database (sharedLimiter.ts).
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
