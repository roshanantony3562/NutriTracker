import { ApiError } from "@google/genai";
import { describe, expect, it } from "vitest";
import { AssistantError, toAssistantError } from "./gemini";

const code = (e: unknown) => toAssistantError(e).code;

describe("toAssistantError", () => {
  it("maps Gemini API statuses to friendly codes", () => {
    expect(code(new ApiError({ message: "Resource exhausted", status: 429 }))).toBe("rate_limited");
    expect(code(new ApiError({ message: "Permission denied", status: 403 }))).toBe("bad_key");
    expect(code(new ApiError({ message: "API key not valid. Please pass a valid API key.", status: 400 }))).toBe("bad_key");
    expect(code(new ApiError({ message: "Overloaded", status: 503 }))).toBe("unavailable");
    expect(code(new ApiError({ message: "Deadline expired before operation could complete.", status: 504 }))).toBe("unavailable");
    expect(code(new ApiError({ message: "models/gemini-2.5-flash is no longer available", status: 404 }))).toBe("bad_model");
    expect(code(new ApiError({ message: "Bad request", status: 400 }))).toBe("unknown");
  });

  it("treats network failures as offline", () => {
    expect(code(new TypeError("fetch failed"))).toBe("offline");
    expect(code(Object.assign(new Error("getaddrinfo ENOTFOUND generativelanguage.googleapis.com")))).toBe("offline");
  });

  it("keeps an AssistantError and never leaks raw error text", () => {
    const e = new AssistantError("empty");
    expect(toAssistantError(e)).toBe(e);
    const mapped = toAssistantError(new Error("internal stack details"));
    expect(mapped.code).toBe("unknown");
    expect(mapped.message).not.toContain("internal");
  });
});
