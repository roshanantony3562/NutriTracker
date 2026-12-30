import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { codeMatches, newCode, openSignup, sealSignup, SIGNUP_MINUTES } from "./signupToken";

const pending = { id: "a1", email: "a@example.com", name: null, passwordHash: "$2b$12$hash", code: "012345" };

describe("pending sign-up", () => {
  beforeEach(() => vi.stubEnv("AUTH_SECRET", "x".repeat(40)));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("comes back unchanged and can't be read from the cookie", async () => {
    const t = await sealSignup(pending);
    expect(await openSignup(t)).toEqual(pending);
    const readable = t.split(".").map((p) => Buffer.from(p, "base64url").toString("latin1")).join();
    expect(readable).not.toContain(pending.code);
    expect(readable).not.toContain(pending.email);
  });

  it("is refused when changed, missing, expired or made with another secret", async () => {
    const t = await sealSignup(pending);
    const parts = t.split(".");
    parts[3] = (parts[3][0] === "A" ? "B" : "A") + parts[3].slice(1);
    expect(await openSignup(parts.join("."))).toBeNull();
    expect(await openSignup(undefined)).toBeNull();
    vi.useFakeTimers({ now: Date.now() + (SIGNUP_MINUTES + 1) * 60_000 });
    expect(await openSignup(t)).toBeNull();
    vi.useRealTimers();
    vi.stubEnv("AUTH_SECRET", "y".repeat(40));
    expect(await openSignup(t)).toBeNull();
  });

  it("makes six-digit codes and compares them exactly", () => {
    for (let i = 0; i < 200; i++) expect(newCode()).toMatch(/^\d{6}$/);
    expect(codeMatches("012345", "012345")).toBe(true);
    expect(codeMatches("12345", "012345")).toBe(false);
  });
});
