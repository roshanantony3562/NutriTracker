import { beforeEach, describe, expect, it, vi } from "vitest";

const findUnique = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ prisma: { bodyProfile: { findUnique } } }));

import { getDemoCharacter } from "./data";

describe("demo athlete follows the body profile", () => {
  beforeEach(() => findUnique.mockReset());

  it.each([
    ["male", "male"],
    ["female", "female"],
    ["unspecified", "female"],
  ])("sex %s shows the %s figure", async (sex, figure) => {
    findUnique.mockResolvedValue({ sex });
    expect(await getDemoCharacter("u1")).toBe(figure);
    expect(findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "u1" } }));
  });

  it("shows the female figure when there is no body profile yet", async () => {
    findUnique.mockResolvedValue(null);
    expect(await getDemoCharacter("u1")).toBe("female");
  });
});
