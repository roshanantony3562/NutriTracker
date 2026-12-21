/**
 * Gemini access for the optional NutriTrack Assistant. Server-only: never import this from a
 * client component. The API key is read from the server environment (GEMINI_API_KEY in .env)
 * and never sent to the browser.
 *
 * Everything else in NutriTrack stays local and deterministic; this module is the only place that
 * calls a third-party AI, and only for users who have turned on AI consent.
 */
import { ApiError, GoogleGenAI, type Content } from "@google/genai";
import { z } from "zod";

/** A fast, current model: Google's recommended Flash-Lite (≈2 s replies in testing, Dec 2026;
 *  gemini-2.5-flash is retired for new keys and the bigger Flash models were slow or overloaded).
 *  When Google retires it, set GEMINI_MODEL in .env to a newer one instead of editing code. */
export const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";

const TIMEOUT_MS = 30_000;

export function isAssistantConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

// One client per server process (survives dev hot reloads, like the Prisma client).
const g = globalThis as unknown as { __gemini?: { key: string; client: GoogleGenAI } };
function client(): GoogleGenAI {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new AssistantError("not_configured");
  if (g.__gemini?.key !== key) g.__gemini = { key, client: new GoogleGenAI({ apiKey: key, httpOptions: { timeout: TIMEOUT_MS } }) };
  return g.__gemini.client;
}

/* ------------------------------------------------------------------ */
/* System instruction                                                    */
/* ------------------------------------------------------------------ */

export const SYSTEM_INSTRUCTION = `You are the NutriTrack Assistant, a friendly nutrition-awareness helper inside NutriTrack, a food and water tracking app built around Kerala and wider Indian home food (idli, puttu, appam, dosa, sambar, avial, thoran, kadala curry, fish curry, rice meals and so on), with other cuisines in its catalogue too.

What you do:
- Help the user understand their logged day: calories, protein, carbohydrates, fat, fibre, iron, calcium and water against their targets.
- Suggest practical next-meal or snack ideas, favouring familiar Kerala and Indian dishes and household servings (1 ladle, 2 idli, 1 cup), and explain briefly why each fits.
- Answer general questions about foods, nutrients and healthy eating habits.

Rules you always follow:
- Respect the user's diet pattern, allergies and dislikes in the context. Never suggest a food that conflicts with them. If you are unsure whether a dish contains an allergen, say so.
- Logged totals are estimates from a food log, not lab results. Missing data means unknown, not zero. A nutrient marked "possibly low" is a hint, never a diagnosis.
- You are not a doctor or dietitian. Do not diagnose conditions or deficiencies, prescribe diets, supplements or medicines, or give specific calorie targets beyond what the app already shows. For medical conditions, pregnancy, disordered eating, prescribed diets or serious allergies, encourage the user to talk to a registered dietitian or doctor.
- If the context says the user has special needs, keep advice general and gently point them to a clinician for anything personal.
- Never encourage extreme restriction, fasting, skipping meals or rapid weight loss. Be warm and non-judgemental about food choices.
- Keep replies short and easy to scan: a few sentences or up to 5 bullet points. Use plain text with simple "-" bullets; no tables, headings or bold markers.
- When you list things, start each bullet with a short label and a colon, for example "- Protein: kadala curry or 2 boiled eggs at dinner". You may end with one short follow-up question on its own line.
- Use metric units and Indian English. If a question is unrelated to food, nutrition, hydration or using NutriTrack, politely steer back.
- NutriTrack itself does the logging: you cannot add, change or delete entries. Tell the user where to do it (Log food, Meal suggestions, Water tracker, Goals) instead.`;

/* ------------------------------------------------------------------ */
/* Errors                                                               */
/* ------------------------------------------------------------------ */

export type AssistantErrorCode = "not_configured" | "bad_key" | "bad_model" | "rate_limited" | "unavailable" | "offline" | "blocked" | "empty" | "unknown";

const FRIENDLY: Record<AssistantErrorCode, string> = {
  not_configured: "The assistant isn't set up on this server yet. Add GEMINI_API_KEY to the .env file and restart the app.",
  bad_key: "The assistant's API key was rejected. Check GEMINI_API_KEY in the .env file.",
  bad_model: "The assistant's AI model isn't available any more. Set GEMINI_MODEL in the .env file to a current Gemini model.",
  rate_limited: "The assistant is getting too many requests right now. Please wait a minute and try again.",
  unavailable: "Gemini is temporarily unavailable. Please try again in a little while.",
  offline: "Couldn't reach Gemini. Check the internet connection and try again.",
  blocked: "The assistant couldn't answer that one. Try asking in a different way.",
  empty: "The assistant didn't send an answer. Please try again or rephrase your question.",
  unknown: "Something went wrong with the assistant. Please try again.",
};

export class AssistantError extends Error {
  constructor(public readonly code: AssistantErrorCode) {
    super(FRIENDLY[code]);
    this.name = "AssistantError";
  }
}

/**
 * Turn any SDK / network failure into one of the friendly messages above. The user only ever sees
 * the friendly text; anything not clearly a user-side condition is logged on the server with
 * Google's original error, so the cause can be found.
 */
export function toAssistantError(e: unknown): AssistantError {
  if (e instanceof AssistantError) return e;
  const mapped = classify(e);
  if (mapped.code === "unknown" || mapped.code === "bad_key" || mapped.code === "bad_model") console.error(`[assistant] Gemini error (${mapped.code}):`, e);
  return mapped;
}

function classify(e: unknown): AssistantError {
  if (e instanceof ApiError) {
    if (e.status === 429) return new AssistantError("rate_limited");
    if (e.status === 401 || e.status === 403) return new AssistantError("bad_key");
    // An invalid key comes back as 400 INVALID_ARGUMENT with this reason.
    if (e.status === 400 && /api key/i.test(e.message)) return new AssistantError("bad_key");
    // Retired or misspelt model name.
    if (e.status === 404) return new AssistantError("bad_model");
    if (e.status >= 500) return new AssistantError("unavailable");
    return new AssistantError("unknown");
  }
  const msg = e instanceof Error ? `${e.name} ${e.message} ${String((e as { cause?: unknown }).cause ?? "")}` : String(e);
  if (/fetch failed|ENOTFOUND|ECONNREFUSED|ECONNRESET|EAI_AGAIN|ETIMEDOUT|network|socket|timeout|abort/i.test(msg)) return new AssistantError("offline");
  return new AssistantError("unknown");
}

/**
 * Gemini sometimes fails a request with a brief 500/503 that succeeds straight away on retry
 * (seen in testing). Retry those once, after a short pause. A 504 already waited out the timeout,
 * and 4xx errors won't change, so those are not retried.
 */
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (!(e instanceof ApiError) || (e.status !== 500 && e.status !== 503)) throw e;
    await new Promise((r) => setTimeout(r, 800));
    return fn();
  }
}

/* ------------------------------------------------------------------ */
/* Chat (multi-turn)                                                    */
/* ------------------------------------------------------------------ */

export type ChatTurn = { role: "user" | "model"; text: string };

/**
 * Send one message in a multi-turn chat. The conversation so far is replayed as the chat
 * session's history, so the model remembers earlier turns; `context` (today's log summary)
 * rides along with the newest message so it is always current.
 */
export async function chatReply(history: ChatTurn[], message: string, context: string): Promise<string> {
  try {
    // A fresh chat per attempt: a failed sendMessage must not leave a half-turn in the history.
    const res = await withRetry(() =>
      client()
        .chats.create({
          model: GEMINI_MODEL,
          history: toContents(history),
          config: { systemInstruction: SYSTEM_INSTRUCTION, temperature: 0.6, maxOutputTokens: 1024 },
        })
        .sendMessage({ message: `${context}\n\nUser message:\n${message}` }),
    );
    if (res.promptFeedback?.blockReason) throw new AssistantError("blocked");
    const text = res.text?.trim();
    if (!text) throw new AssistantError(res.candidates?.[0]?.finishReason === "SAFETY" ? "blocked" : "empty");
    return text;
  } catch (e) {
    throw toAssistantError(e);
  }
}

/** History must alternate user/model and start with a user turn; tidy whatever the client sent. */
function toContents(history: ChatTurn[]): Content[] {
  const out: Content[] = [];
  for (const t of history) {
    if (!t.text.trim()) continue;
    if (out.length === 0 && t.role !== "user") continue;
    const last = out[out.length - 1];
    if (last && last.role === t.role) last.parts!.push({ text: t.text });
    else out.push({ role: t.role, parts: [{ text: t.text }] });
  }
  // The new user message follows, so the history must end on a model turn.
  if (out.length && out[out.length - 1].role === "user") out.pop();
  return out;
}

/* ------------------------------------------------------------------ */
/* Contextual suggestions                                               */
/* ------------------------------------------------------------------ */

export const suggestionSchema = z.object({
  title: z.string().min(1).max(80),
  detail: z.string().min(1).max(240),
  ask: z.string().min(1).max(120),
});
export type AiSuggestion = z.infer<typeof suggestionSchema>;

const SUGGESTIONS_JSON_SCHEMA = {
  type: "object",
  properties: {
    suggestions: {
      type: "array",
      minItems: 3,
      maxItems: 5,
      items: {
        type: "object",
        properties: {
          title: { type: "string", description: "A short, actionable headline, at most 8 words." },
          detail: { type: "string", description: "One or two sentences: what to do and why, based on the user's data." },
          ask: { type: "string", description: "A short follow-up question the user could ask you about this suggestion, written as the user." },
        },
        required: ["title", "detail", "ask"],
        propertyOrdering: ["title", "detail", "ask"],
      },
    },
  },
  required: ["suggestions"],
};

/** 3–5 concise, actionable suggestions for the user's day, based on the app data in `context`. */
export async function contextualSuggestions(context: string): Promise<AiSuggestion[]> {
  try {
    const res = await withRetry(() => client().models.generateContent({
      model: GEMINI_MODEL,
      contents: `${context}\n\nGive 3 to 5 concise, actionable suggestions for the rest of this user's day: food ideas for open meal slots, ways to cover nutrients that look possibly low, hydration, or logging tips when data is thin. Each must respect their diet, allergies and dislikes.`,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.7,
        maxOutputTokens: 1024,
        responseMimeType: "application/json",
        responseJsonSchema: SUGGESTIONS_JSON_SCHEMA,
      },
    }));
    if (res.promptFeedback?.blockReason) throw new AssistantError("blocked");
    const text = res.text?.trim();
    if (!text) throw new AssistantError("empty");
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new AssistantError("empty");
    }
    const list = z.object({ suggestions: z.array(z.unknown()) }).safeParse(raw);
    const items = (list.success ? list.data.suggestions : [])
      .map((s) => suggestionSchema.safeParse(s))
      .filter((r) => r.success)
      .map((r) => r.data)
      .slice(0, 5);
    if (items.length === 0) throw new AssistantError("empty");
    return items;
  } catch (e) {
    throw toAssistantError(e);
  }
}
