import { describe, expect, it } from "vitest";
import { diaryQuery } from "./diary";

describe("diaryQuery", () => {
  it("keeps the day and meal", () => expect(diaryQuery({ date: "2026-01-02", meal: "dinner" })).toBe("?date=2026-01-02&meal=dinner"));
  it("drops anything that isn't one", () => {
    expect(diaryQuery({})).toBe("");
    expect(diaryQuery({ date: "2999-01-01", meal: "x&y=1" })).toBe("");
  });
});
