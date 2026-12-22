/**
 * Fixed-window failure counter used to slow down password guessing.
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
    if (this.entries.size > 10_000) this.prune();
  }

  /** Call on a successful login so honest typos don't accumulate. */
  reset(key: string): void {
    this.entries.delete(key);
  }

  private prune(): void {
    for (const key of [...this.entries.keys()]) this.current(key);
  }
}

const FIFTEEN_MIN = 15 * 60 * 1000;

// Survive Next.js dev hot reloads, like the Prisma client does.
const g = globalThis as unknown as { __loginLimiters?: { byEmail: FailureLimiter; byIp: FailureLimiter }; __assistantLimiter?: FailureLimiter };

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
  });
