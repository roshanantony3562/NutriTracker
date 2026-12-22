import { ApiError } from "@google/genai";
import { describe, expect, it } from "vitest";
import { AssistantError, describeQuota, hoursToPacificMidnight, toAssistantError } from "./gemini";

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

/** A 429 body shaped like Google's real RESOURCE_EXHAUSTED response (as the SDK stringifies it). */
function quota429(violations: object[], retryDelay?: string, message = "You exceeded your current quota, please check your plan and billing details.") {
  const details: object[] = [{ "@type": "type.googleapis.com/google.rpc.QuotaFailure", violations }];
  if (retryDelay) details.push({ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay });
  return new ApiError({ message: JSON.stringify({ error: { code: 429, message, status: "RESOURCE_EXHAUSTED", details } }), status: 429 });
}

describe("Gemini quota errors show the exact reason", () => {
  // 17:00 UTC = 09:00 Pacific (PST) → 15 h to Pacific midnight.
  const now = new Date("2026-12-22T17:00:00Z");

  it("per-minute request limit: names the limit, model and wait", () => {
    const e = quota429(
      [{ quotaMetric: "generativelanguage.googleapis.com/generate_content_free_tier_requests", quotaId: "GenerateRequestsPerMinutePerProjectPerModel-FreeTier", quotaDimensions: { model: "gemini-3.5-flash-lite", location: "global" }, quotaValue: "15" }],
      "41s",
    );
    const m = toAssistantError(e);
    expect(m.code).toBe("rate_limited");
    expect(m.message).toBe("Gemini free-tier limit reached: 15 requests per minute for gemini-3.5-flash-lite. Please wait 41 seconds and try again.");
  });

  it("daily request limit: says it is used up and when it resets", () => {
    const e = quota429(
      [{ quotaMetric: "generativelanguage.googleapis.com/generate_content_free_tier_requests", quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaDimensions: { model: "gemini-3.5-flash-lite" }, quotaValue: "1000" }],
      "5741s",
    );
    const msg = describeQuota(e.message, now);
    expect(msg).toContain("Gemini free-tier limit reached: 1,000 requests per day for gemini-3.5-flash-lite.");
    expect(msg).toContain("resets at midnight Pacific time (in about 1 h 36 min)");
    expect(msg).toContain("GEMINI_MODEL");
  });

  it("prefers the daily limit when both daily and per-minute limits are hit", () => {
    const e = quota429([
      { quotaMetric: "x/generate_content_free_tier_requests", quotaId: "GenerateRequestsPerMinutePerProjectPerModel-FreeTier", quotaValue: "15" },
      { quotaMetric: "x/generate_content_free_tier_requests", quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaValue: "1000" },
    ]);
    expect(describeQuota(e.message, now)).toContain("1,000 requests per day");
  });

  it("token limit is reported as input tokens", () => {
    const e = quota429([{ quotaMetric: "x/generate_content_paid_tier_input_token_count", quotaId: "GenerateContentPaidTierInputTokensPerModelPerMinute", quotaDimensions: { model: "gemini-3.5-flash" }, quotaValue: "4000000" }], "7s");
    expect(describeQuota(e.message, now)).toBe("Gemini limit reached: 40,00,000 input tokens per minute for gemini-3.5-flash. Please wait 7 seconds and try again.");
  });

  it("without quota details, uses Google's own reason and retry time", () => {
    const e = new ApiError({
      message: `got status: RESOURCE_EXHAUSTED. ${JSON.stringify({ error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "Resource has been exhausted (e.g. check quota). Please retry in 12.5s." } })}`,
      status: 429,
    });
    expect(toAssistantError(e).message).toBe('Gemini rate limit reached (too many requests). Google says: "Resource has been exhausted (e.g. check quota)." Please wait 13 seconds and try again.');
  });

  it("an unparseable 429 still gives a clear rate-limit message", () => {
    expect(toAssistantError(new ApiError({ message: "Too Many Requests", status: 429 })).message).toMatch(/^Gemini rate limit reached/);
  });

  it("hours to Pacific midnight", () => {
    expect(hoursToPacificMidnight(now)).toBe(15);
    expect(hoursToPacificMidnight(new Date("2026-12-23T07:59:00Z"))).toBe(1);
  });
});

describe("the real 429 seen on 22 Dec 2026 (daily free-tier limit)", () => {
  // Exactly what the server logged; inside Next.js this error did not pass `instanceof ApiError`.
  const body = {
    error: {
      code: 429,
      message:
        "You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate-limits. \n* Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 500, model: gemini-3.5-flash-lite, description: Generate content requests per day limit exceeded on Free Tier.\nPlease retry in 1h35m41.045763569s.",
      status: "RESOURCE_EXHAUSTED",
      details: [
        { "@type": "type.googleapis.com/google.rpc.Help", links: [{ description: "Learn more about Gemini API quotas", url: "https://aistudio.google.com/docs/rate-limits" }] },
        {
          "@type": "type.googleapis.com/google.rpc.QuotaFailure",
          violations: [
            {
              description: "Generate content requests per day limit exceeded on Free Tier.",
              quotaMetric: "generativelanguage.googleapis.com/generate_content_free_tier_requests",
              quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier",
              quotaDimensions: { location: "global", model: "gemini-3.5-flash-lite" },
              quotaValue: "500",
            },
          ],
        },
        { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "5741s" },
      ],
    },
  };
  const expected =
    "Gemini free-tier limit reached: 500 requests per day for gemini-3.5-flash-lite. Today's quota is used up; it resets at midnight Pacific time (in about 1 h 36 min). To keep chatting now, set GEMINI_MODEL to another model or enable billing for the API key.";

  it("is explained exactly when it is a real ApiError", () => {
    expect(toAssistantError(new ApiError({ message: JSON.stringify(body), status: 429 })).message).toBe(expected);
  });

  it("is explained exactly even when the class check fails (a look-alike error from another copy of the SDK)", () => {
    const lookAlike = Object.assign(new Error(JSON.stringify(body)), { name: "ApiError", status: 429 });
    expect(lookAlike instanceof ApiError).toBe(false);
    const m = toAssistantError(lookAlike);
    expect(m.code).toBe("rate_limited");
    expect(m.message).toBe(expected);
  });

  it("is recognised from the JSON body alone (no status property)", () => {
    expect(toAssistantError(new Error(JSON.stringify(body))).code).toBe("rate_limited");
  });
});
