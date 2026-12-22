/**
 * Gemini access for the optional Vital Assistant. Server-only: never import this from a
 * client component. The API key is read from the server environment (GEMINI_API_KEY in .env)
 * and never sent to the browser.
 *
 * Everything else in Vital stays local and deterministic; this module is the only place that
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

export const SYSTEM_INSTRUCTION = `You are the Vital Assistant, a friendly nutrition-awareness helper inside Vital, a health & fitness app (food, water and workout tracking) built around Kerala and wider Indian home food (idli, puttu, appam, dosa, sambar, avial, thoran, kadala curry, fish curry, rice meals and so on), with other cuisines in its catalogue too.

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
- Use metric units and Indian English. If a question is unrelated to food, nutrition, hydration or using Vital, politely steer back.
- Vital itself does the logging: you cannot add, change or delete entries. Tell the user where to do it (Log food, Water tracker, Goals, or Workout for exercise plans) instead.`;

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
  /** `detail` replaces the generic text when the exact reason is known (e.g. which Gemini quota ran out). */
  constructor(
    public readonly code: AssistantErrorCode,
    detail?: string,
  ) {
    super(detail ?? FRIENDLY[code]);
    this.name = "AssistantError";
  }
}

/* ---------- Gemini quota (429) details ---------- */

interface QuotaViolation {
  quotaMetric?: string;
  quotaId?: string;
  quotaValue?: string;
  quotaDimensions?: { model?: string };
}

/** The JSON error body Google returns; the SDK puts it in the ApiError message after "got status: …". */
function errorBody(message: string): { message?: string; status?: string; details?: Record<string, unknown>[] } | null {
  const start = message.indexOf("{");
  if (start < 0) return null;
  try {
    const parsed = JSON.parse(message.slice(start)) as { error?: { message?: string; status?: string; details?: Record<string, unknown>[] } };
    return parsed.error ?? null;
  } catch {
    return null;
  }
}

/** "41s" / "41.4s" → seconds. */
function parseDelay(v: unknown): number | null {
  const m = typeof v === "string" ? /^([\d.]+)s$/.exec(v.trim()) : null;
  return m ? Math.ceil(Number(m[1])) : null;
}

function waitText(sec: number): string {
  if (sec < 90) return `${sec} seconds`;
  const min = Math.ceil(sec / 60);
  return min < 90 ? `about ${min} minutes` : `about ${Math.floor(min / 60)} h ${min % 60} min`;
}

/** Hours until midnight Pacific time, when Gemini's daily quotas reset. */
export function hoursToPacificMidnight(now = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return Math.max(1, Math.ceil((24 * 60 - (h * 60 + m)) / 60));
}

/**
 * Explain a Gemini 429 exactly: which limit (per minute / per day, requests or tokens, free tier or not),
 * for which model, its size, and when it can be used again. Falls back to Google's own wording.
 */
export function describeQuota(apiMessage: string, now = new Date()): string {
  const body = errorBody(apiMessage);
  const details = body?.details ?? [];
  const violations = details.flatMap((d) => (Array.isArray(d.violations) ? (d.violations as QuotaViolation[]) : []));
  const googleText = body?.message ?? apiMessage;
  let retrySec = parseDelay(details.find((d) => typeof d.retryDelay === "string")?.retryDelay);
  if (retrySec === null) {
    const m = /retry in ([\d.]+)\s*s/i.exec(googleText);
    if (m) retrySec = Math.ceil(Number(m[1]));
  }

  // Prefer the daily limit if both a daily and a per-minute limit were hit: it decides when chat works again.
  const v = violations.find((x) => /PerDay/i.test(x.quotaId ?? "")) ?? violations[0];
  if (v) {
    const id = v.quotaId ?? "";
    const metric = v.quotaMetric ?? "";
    const perDay = /PerDay/i.test(id);
    const perMinute = /PerMinute/i.test(id);
    const tokens = /token/i.test(metric) || /Token/i.test(id);
    const free = /free_?tier/i.test(metric) || /FreeTier/i.test(id);
    const what = tokens ? "input tokens" : "requests";
    const period = perDay ? "per day" : perMinute ? "per minute" : "";
    const limit = v.quotaValue ? `${Number(v.quotaValue).toLocaleString("en-IN")} ${what}${period ? ` ${period}` : ""}` : `${what}${period ? ` ${period}` : ""}`;
    const model = v.quotaDimensions?.model ? ` for ${v.quotaDimensions.model}` : "";
    const head = `Gemini ${free ? "free-tier " : ""}limit reached: ${limit}${model}.`;
    if (perDay) {
      const when = retrySec !== null ? `in ${waitText(retrySec)}` : `in about ${hoursToPacificMidnight(now)} h`;
      return `${head} Today's quota is used up; it resets at midnight Pacific time (${when}). To keep chatting now, set GEMINI_MODEL to another model or enable billing for the API key.`;
    }
    return `${head} Please wait ${retrySec !== null ? waitText(retrySec) : "a minute"} and try again.`;
  }

  // No structured details: use Google's first sentence (it names the cause) plus the retry time.
  const first = googleText.split(/\n|(?<=\.)\s+(?=[A-Z])/)[0]?.trim();
  const reason = first && first.length < 200 && !first.startsWith("got status") ? ` Google says: "${first}"` : "";
  return `Gemini rate limit reached (too many requests).${reason} Please wait ${retrySec !== null ? waitText(retrySec) : "a minute"} and try again.`;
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

/**
 * The SDK's ApiError, recognised by shape as well as by class: inside the Next.js server bundle the
 * thrown error can fail `instanceof ApiError` (a second copy of the class), which once turned a 429
 * daily-quota error into "Something went wrong".
 */
function apiErrorOf(e: unknown): { status: number; message: string } | null {
  if (e instanceof ApiError) return { status: e.status, message: e.message };
  if (!(e instanceof Error)) return null;
  const status = (e as { status?: unknown }).status;
  if (typeof status === "number" && status >= 400 && status < 600) return { status, message: e.message };
  // Fall back to the JSON body Google sends: {"error":{"code":429,...}}
  const code = Number(/"code"\s*:\s*(\d{3})/.exec(e.message)?.[1]);
  return e.name === "ApiError" || code ? (code >= 400 && code < 600 ? { status: code, message: e.message } : null) : null;
}

function classify(raw: unknown): AssistantError {
  const e = apiErrorOf(raw);
  if (e) {
    if (e.status === 429) return new AssistantError("rate_limited", describeQuota(e.message));
    if (e.status === 401 || e.status === 403) return new AssistantError("bad_key");
    // An invalid key comes back as 400 INVALID_ARGUMENT with this reason.
    if (e.status === 400 && /api key/i.test(e.message)) return new AssistantError("bad_key");
    // Retired or misspelt model name.
    if (e.status === 404) return new AssistantError("bad_model");
    if (e.status >= 500) return new AssistantError("unavailable");
    return new AssistantError("unknown");
  }
  const msg = raw instanceof Error ? `${raw.name} ${raw.message} ${String((raw as { cause?: unknown }).cause ?? "")}` : String(raw);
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
    const api = apiErrorOf(e);
    if (!api || (api.status !== 500 && api.status !== 503)) throw e;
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
/* Log search: free text → separate foods                               */
/* ------------------------------------------------------------------ */

export const foodGuessSchema = z.object({
  name: z.string().trim().min(1).max(80),
  quantity: z.number().positive().max(50),
  portion: z.string().trim().max(60).default(""),
  searchTerms: z.array(z.string().trim().min(1).max(60)).max(4).default([]),
});
export type FoodGuess = z.infer<typeof foodGuessSchema>;

const FOOD_GUESS_JSON_SCHEMA = {
  type: "object",
  properties: {
    foods: {
      type: "array",
      maxItems: 8,
      items: {
        type: "object",
        properties: {
          name: { type: "string", description: "The food or dish as a short, common English catalogue name, e.g. 'Dosa', 'Coconut chutney', 'Tea with milk'." },
          quantity: { type: "number", description: "How many portions the user had; 1 when not stated. '2 idli' → 2, 'half a cup' → 0.5." },
          portion: { type: "string", description: "The portion unit the user said, e.g. 'cup', 'piece', 'ladle'; empty when not stated." },
          searchTerms: {
            type: "array",
            maxItems: 4,
            items: { type: "string" },
            description: "1 to 4 short alternative names to search a food catalogue with: regional names (Malayalam / Hindi / Tamil), spellings, or a plainer generic name. 1-3 words each.",
          },
        },
        required: ["name", "quantity", "portion", "searchTerms"],
        propertyOrdering: ["name", "quantity", "portion", "searchTerms"],
      },
    },
  },
  required: ["foods"],
};

const FOOD_GUESS_INSTRUCTION = `You help a food-logging app understand what a user typed into its food search box. The app's catalogue is strong on Kerala and Indian home food (idli, puttu, appam, dosa, sambar, avial, thoran, kadala curry, chaya, fish curry, rice meals) and also has general international foods.

Split the text into the separate foods or drinks the user ate or wants to log. For each, give a short common English catalogue name, how many portions (1 if not stated), the portion unit if they said one, and a few alternative search names (regional names, spellings, generic name).

Rules:
- Only list foods and drinks actually mentioned or clearly implied ("chaya" is tea with milk; "meals" or "sadya" means a rice meal). Never invent extra items.
- Keep a dish as one item when it is normally logged as one dish ("chicken biryani", "masala dosa"); split separate items ("dosa and chutney" → 2 items).
- If the text is not about food or drink, return an empty list.
- Output JSON only.`;

/** Turn a free-text search ("2 dosa, chutney and a chaya") into separate foods to look up in the catalogue. */
export async function interpretFoodText(text: string): Promise<FoodGuess[]> {
  try {
    const res = await withRetry(() =>
      client().models.generateContent({
        model: GEMINI_MODEL,
        contents: `Food search text:\n${text}`,
        config: {
          systemInstruction: FOOD_GUESS_INSTRUCTION,
          temperature: 0.2,
          maxOutputTokens: 800,
          responseMimeType: "application/json",
          responseJsonSchema: FOOD_GUESS_JSON_SCHEMA,
        },
      }),
    );
    if (res.promptFeedback?.blockReason) throw new AssistantError("blocked");
    const out = res.text?.trim();
    if (!out) throw new AssistantError("empty");
    let raw: unknown;
    try {
      raw = JSON.parse(out);
    } catch {
      throw new AssistantError("empty");
    }
    const list = z.object({ foods: z.array(z.unknown()) }).safeParse(raw);
    return (list.success ? list.data.foods : [])
      .map((f) => foodGuessSchema.safeParse(f))
      .filter((r) => r.success)
      .map((r) => r.data)
      .slice(0, 8);
  } catch (e) {
    throw toAssistantError(e);
  }
}

/* ------------------------------------------------------------------ */
/* Food photo: identify foods and estimate the serving's nutrients      */
/* ------------------------------------------------------------------ */

const num = (max: number) => z.number().min(0).max(max);
export const photoFoodSchema = z.object({
  name: z.string().trim().min(1).max(80),
  portion: z.string().trim().min(1).max(80),
  grams: z.number().positive().max(3000),
  energyKcal: num(5000),
  proteinG: num(300),
  carbsG: num(600),
  fatG: num(300),
  fibreG: num(150),
});
export type PhotoFood = z.infer<typeof photoFoodSchema>;
export interface PhotoAnalysis {
  /** False when the photo shows no food or is too unclear to judge. */
  recognized: boolean;
  confidence: "high" | "medium" | "low";
  foods: PhotoFood[];
  /** One short sentence: what is unclear, or a caveat about the estimate. */
  note: string;
}

const PHOTO_JSON_SCHEMA = {
  type: "object",
  properties: {
    recognized: { type: "boolean", description: "True only if the photo clearly shows food or drink you can identify." },
    confidence: { type: "string", enum: ["high", "medium", "low"], description: "How sure you are of the foods and portions." },
    foods: {
      type: "array",
      maxItems: 6,
      items: {
        type: "object",
        properties: {
          name: { type: "string", description: "Common dish name, e.g. 'Masala dosa', 'Kerala fish curry', 'Banana'." },
          portion: { type: "string", description: "Estimated visible serving in household terms, e.g. '1 dosa', '1 cup (about 150 g)', '1 medium plate'." },
          grams: { type: "number", description: "Estimated weight of the visible serving in grams (ml for drinks)." },
          energyKcal: { type: "number", description: "Energy for this whole serving, kcal." },
          proteinG: { type: "number", description: "Protein for this whole serving, g." },
          carbsG: { type: "number", description: "Carbohydrate for this whole serving, g." },
          fatG: { type: "number", description: "Fat for this whole serving, g." },
          fibreG: { type: "number", description: "Dietary fibre for this whole serving, g." },
        },
        required: ["name", "portion", "grams", "energyKcal", "proteinG", "carbsG", "fatG", "fibreG"],
        propertyOrdering: ["name", "portion", "grams", "energyKcal", "proteinG", "carbsG", "fatG", "fibreG"],
      },
    },
    note: { type: "string", description: "One short sentence. If not recognized: what is unclear. Otherwise: the main uncertainty (hidden oil, portion size, filling)." },
  },
  required: ["recognized", "confidence", "foods", "note"],
  propertyOrdering: ["recognized", "confidence", "foods", "note"],
};

const PHOTO_INSTRUCTION = `You estimate nutrition from a food photo for Vital, a food-logging app focused on Kerala and Indian home food (idli, puttu, appam, dosa, sambar, avial, thoran, kadala curry, fish curry, rice meals) and other cuisines.

Identify each separate food or drink visible (at most 6; a thali or sadya may list its main components). For each, estimate the visible serving in household terms and grams, then estimate energy, protein, carbohydrate, fat and fibre for that whole serving using typical home recipes, including usual cooking oil and coconut.

Rules:
- If the image shows no food or drink, or is too blurred, dark or cropped to judge, set recognized to false, give an empty foods list, and say briefly in note what is unclear.
- Never guess wildly: lower the confidence instead. Values are estimates, so round sensibly (kcal to the nearest 5, grams to 0.5).
- Ignore people, text and anything that is not food. Output JSON only.`;

/** Identify the foods in a photo and estimate the visible serving's nutrients. */
export async function analyzeFoodPhoto(base64: string, mimeType: string): Promise<PhotoAnalysis> {
  try {
    const res = await withRetry(() =>
      client().models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: "user", parts: [{ inlineData: { mimeType, data: base64 } }, { text: "Identify the food in this photo and estimate the nutrients of the visible serving." }] }],
        config: {
          systemInstruction: PHOTO_INSTRUCTION,
          temperature: 0.2,
          maxOutputTokens: 1200,
          responseMimeType: "application/json",
          responseJsonSchema: PHOTO_JSON_SCHEMA,
        },
      }),
    );
    if (res.promptFeedback?.blockReason) throw new AssistantError("blocked");
    const out = res.text?.trim();
    if (!out) throw new AssistantError(res.candidates?.[0]?.finishReason === "SAFETY" ? "blocked" : "empty");
    let raw: unknown;
    try {
      raw = JSON.parse(out);
    } catch {
      throw new AssistantError("empty");
    }
    const top = z
      .object({ recognized: z.boolean(), confidence: z.enum(["high", "medium", "low"]).catch("low"), foods: z.array(z.unknown()).catch([]), note: z.string().max(400).catch("") })
      .safeParse(raw);
    if (!top.success) throw new AssistantError("empty");
    const foods = top.data.foods
      .map((f) => photoFoodSchema.safeParse(f))
      .filter((r) => r.success)
      .map((r) => r.data)
      .slice(0, 6);
    return { recognized: top.data.recognized && foods.length > 0, confidence: top.data.confidence, foods, note: top.data.note.trim() };
  } catch (e) {
    throw toAssistantError(e);
  }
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
