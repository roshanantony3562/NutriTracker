import bcrypt from "bcryptjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readLimited } from "./apiResponse";
import { clientKeyFrom } from "./clientIp";
import { isId } from "./ids";
import { sniffImage } from "./image";
import { demoLoginsAllowed, isPublishedLogin, needsRehash, newPasswordSchema, verifyPassword } from "./password";
import { FailureLimiter, takeRequest } from "./rateLimit";
import { safeNextPath } from "./redirect";
import { contentSecurityPolicy, isCrossSiteWrite } from "./requestGuard";

afterEach(() => vi.unstubAllEnvs());

describe("safeNextPath", () => {
  it("keeps normal in-app paths with their query", () => {
    expect(safeNextPath("/log?date=2026-12-01&meal=lunch")).toBe("/log?date=2026-12-01&meal=lunch");
    expect(safeNextPath("/")).toBe("/");
  });
  it.each(["", "dashboard", "https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "/\n/evil.example", "/.//evil.example", "/x/..//evil.example", "javascript:alert(1)"])("refuses %j", (v) => {
    expect(safeNextPath(v)).toBeNull();
  });
});

describe("isId", () => {
  it("accepts cuids and refuses everything else", () => {
    expect(isId("cmf0a1b2c3d4e5f6g7h8i9j0")).toBe(true);
    for (const v of [{ not: "x" }, ["a"], "", "a b", "a".repeat(65), null, undefined, 5]) expect(isId(v)).toBe(false);
  });
});

describe("clientKeyFrom", () => {
  it("ignores the header unless a proxy is configured", () => {
    expect(clientKeyFrom("1.2.3.4", 0)).toBe("direct");
    expect(clientKeyFrom("1.2.3.4", Number("nonsense"))).toBe("direct");
  });
  it("counts from the right, so invented entries on the left don't matter", () => {
    expect(clientKeyFrom("6.6.6.6, 203.0.113.9", 1)).toBe("203.0.113.9");
    expect(clientKeyFrom("6.6.6.6, 203.0.113.9, 10.0.0.1", 2)).toBe("203.0.113.9");
    expect(clientKeyFrom(null, 1)).toBe("direct");
  });
});

describe("rate limits", () => {
  it("take() counts before the work, so only `max` parallel attempts get through", () => {
    const l = new FailureLimiter({ maxFailures: 5, windowMs: 1000 }, () => 0);
    expect(Array.from({ length: 40 }, () => l.take("a")).filter((w) => w === 0)).toHaveLength(5);
    l.release("a");
    expect(l.take("a")).toBe(0);
  });
  it("stays bounded when someone invents endless keys", () => {
    const l = new FailureLimiter({ maxFailures: 1, windowMs: 1e9 }, () => 0);
    for (let i = 0; i < 10_050; i++) l.recordFailure(`k${i}`);
    expect((l as unknown as { entries: Map<string, unknown> }).entries.size).toBeLessThanOrEqual(10_000);
    expect(l.retryAfterMs("k10049")).toBeGreaterThan(0);
  });
  it("limits per user and per kind of request", () => {
    const served = Array.from({ length: 40 }, () => takeRequest("u1", "POST", "/api/parse")).filter((w) => w === 0).length;
    expect(served).toBe(30);
    expect(takeRequest("u2", "POST", "/api/parse")).toBe(0);
    expect(takeRequest("u1", "GET", "/dashboard")).toBe(0);
  });
});

describe("passwords", () => {
  it("refuses short, common, repetitive and over-long passwords", () => {
    for (const p of ["short", "Password123", "aaaaaaaaaa", "admin1234", "é".repeat(40)]) expect(newPasswordSchema.safeParse(p).success).toBe(false);
    expect(newPasswordSchema.safeParse("coconut-puttu-7").success).toBe(true);
  });
  it("verifies, flags old hashes, and fails safely without a user", async () => {
    const old = await bcrypt.hash("coconut-puttu-7", 4);
    expect(await verifyPassword("coconut-puttu-7", old)).toBe(true);
    expect(await verifyPassword("wrong", old)).toBe(false);
    expect(await verifyPassword("anything", undefined)).toBe(false);
    expect(needsRehash(old)).toBe(true);
    expect(needsRehash("$2b$12$" + "x".repeat(53))).toBe(false);
  });
  it("published demo logins need an explicit opt-in in production", () => {
    expect(isPublishedLogin("admin@nutritrack.local", "admin1234")).toBe(true);
    expect(isPublishedLogin("admin@nutritrack.local", "changed")).toBe(false);
    expect(isPublishedLogin("constructor", "x")).toBe(false);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEMO_LOGINS", "");
    expect(demoLoginsAllowed()).toBe(false);
    vi.stubEnv("DEMO_LOGINS", "true");
    expect(demoLoginsAllowed()).toBe(true);
  });
});

describe("isCrossSiteWrite", () => {
  const h = (o: Record<string, string>) => new Headers({ host: "app.test", ...o });
  it("lets reads and same-origin writes through", () => {
    expect(isCrossSiteWrite("GET", h({ "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(isCrossSiteWrite("POST", h({ origin: "https://app.test", "sec-fetch-site": "same-origin" }))).toBe(false);
    expect(isCrossSiteWrite("POST", h({}))).toBe(false);
  });
  it("refuses writes from anywhere else", () => {
    expect(isCrossSiteWrite("POST", h({ origin: "https://evil.test" }))).toBe(true);
    expect(isCrossSiteWrite("POST", h({ origin: "null" }))).toBe(true);
    expect(isCrossSiteWrite("POST", h({ "sec-fetch-site": "same-site" }))).toBe(true);
  });
});

describe("contentSecurityPolicy", () => {
  it("allows eval only in development and outside hosts only on /hero-demo", () => {
    expect(contentSecurityPolicy("n", "/dashboard", false)).not.toMatch(/unsafe-eval|https:/);
    expect(contentSecurityPolicy("n", "/dashboard", true)).toContain("'unsafe-eval'");
    expect(contentSecurityPolicy("n", "/hero-demo", false)).toContain("https://assets.unicorn.studio");
  });
});

describe("sniffImage", () => {
  it("goes by content and never accepts SVG or HTML", () => {
    expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(sniffImage(Buffer.from("<!doctype html><script>1</script>"))).toBeNull();
  });
});

describe("readLimited", () => {
  const post = (body: BodyInit) => new Request("http://x/", { method: "POST", body, duplex: "half" } as RequestInit);
  it("reads small bodies and stops at the limit even without a Content-Length", async () => {
    expect(await readLimited(post("hello"), 10)).toBe("hello");
    const endless = new ReadableStream({ pull: (c) => c.enqueue(new Uint8Array(1024)) });
    expect(await readLimited(post(endless), 4096)).toBeNull();
  });
});
