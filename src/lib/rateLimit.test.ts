import { describe, expect, it } from "vitest";
import { FailureLimiter } from "./rateLimit";

function setup(maxFailures = 3, windowMs = 1000) {
  let t = 0;
  const limiter = new FailureLimiter({ maxFailures, windowMs }, () => t);
  return { limiter, advance: (ms: number) => (t += ms) };
}

describe("FailureLimiter", () => {
  it("allows attempts until the failure limit is reached", () => {
    const { limiter } = setup(3);
    limiter.recordFailure("a");
    limiter.recordFailure("a");
    expect(limiter.retryAfterMs("a")).toBe(0);
    limiter.recordFailure("a");
    expect(limiter.retryAfterMs("a")).toBe(1000);
  });

  it("unlocks when the window ends and reports remaining time before that", () => {
    const { limiter, advance } = setup(1, 1000);
    limiter.recordFailure("a");
    advance(400);
    expect(limiter.retryAfterMs("a")).toBe(600);
    advance(600);
    expect(limiter.retryAfterMs("a")).toBe(0);
  });

  it("keeps keys independent", () => {
    const { limiter } = setup(1);
    limiter.recordFailure("a");
    expect(limiter.retryAfterMs("a")).toBeGreaterThan(0);
    expect(limiter.retryAfterMs("b")).toBe(0);
  });

  it("reset clears the failure count", () => {
    const { limiter } = setup(2);
    limiter.recordFailure("a");
    limiter.reset("a");
    limiter.recordFailure("a");
    expect(limiter.retryAfterMs("a")).toBe(0);
  });

  it("starts a fresh window after expiry", () => {
    const { limiter, advance } = setup(2, 1000);
    limiter.recordFailure("a");
    advance(1000);
    limiter.recordFailure("a");
    expect(limiter.retryAfterMs("a")).toBe(0);
  });
});
