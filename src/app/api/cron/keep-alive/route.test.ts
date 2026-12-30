import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const findFirst = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ prisma: { food: { findFirst } } }));
import { GET } from "./route";

const call = (authorization?: string) => GET(new Request("http://localhost/api/cron/keep-alive", { headers: authorization ? { authorization } : {} }));

describe("keep-alive cron", () => {
  beforeEach(() => {
    findFirst.mockReset().mockResolvedValue({ id: "x" });
    vi.stubEnv("CRON_SECRET", "test-secret");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("queries the database when the secret matches", async () => {
    expect((await call("Bearer test-secret")).status).toBe(200);
    expect(findFirst).toHaveBeenCalledOnce();
  });

  it("refuses a missing or wrong secret without touching the database", async () => {
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("refuses everything when no secret is configured", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
    expect((await call("Bearer undefined")).status).toBe(401);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it("reports a database failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    findFirst.mockRejectedValue(new Error("down"));
    expect((await call("Bearer test-secret")).status).toBe(503);
  });
});
