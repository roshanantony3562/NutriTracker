"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { buildDayContext } from "@/lib/ai/context";
import {
  type AiSuggestion,
  analyzeFoodPhoto,
  chatReply,
  contextualSuggestions,
  interpretFoodText,
  type PhotoAnalysis,
  photoFoodSchema,
  toAssistantError,
} from "@/lib/ai/gemini";
import { requireUser } from "@/lib/auth";
import { rankedFoods } from "@/lib/catalogue/query";
import { todayIso } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { MEAL_LABEL, MEAL_TYPES } from "@/lib/nutrition/types";
import { ASSISTANT_LIMIT, assistantLimiter } from "@/lib/rateLimit";
import type { ActionResult } from "./meals";

const MAX_MESSAGE = 1000;
/** Turns replayed to Gemini: enough for context, bounded for cost. */
const MAX_HISTORY = 20;

const chatSchema = z.object({
  message: z.string().trim().min(1, "Type a message first").max(MAX_MESSAGE, `Keep messages under ${MAX_MESSAGE} characters`),
  history: z
    .array(z.object({ role: z.enum(["user", "model"]), text: z.string().max(4000) }))
    .max(200)
    .default([]),
});

type Gate = { ok: true; user: Awaited<ReturnType<typeof requireUser>> } | { ok: false; error: string };

/** Signed in, AI consent on, and under the per-user request limit. */
async function gate(): Promise<Gate> {
  const user = await requireUser();
  if (!user.aiConsent) return { ok: false, error: "Turn on AI consent in Privacy & data to use the assistant." };
  const wait = assistantLimiter.retryAfterMs(user.id);
  if (wait > 0) {
    const sec = Math.ceil(wait / 1000);
    const when = sec < 90 ? `${sec} seconds` : `about ${Math.ceil(sec / 60)} minutes`;
    return { ok: false, error: `Vital's own assistant limit reached: ${ASSISTANT_LIMIT.max} requests per ${ASSISTANT_LIMIT.windowMin} minutes (this protects the Gemini quota). Try again in ${when}.` };
  }
  assistantLimiter.recordFailure(user.id);
  return { ok: true, user };
}

/** One chatbot turn. The browser keeps the conversation and sends it back each time. */
export async function askAssistant(input: z.input<typeof chatSchema>): Promise<{ ok: true; reply: string } | { ok: false; error: string }> {
  const parsed = chatSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid message" };
  const g = await gate();
  if (!g.ok) return g;
  try {
    const context = await buildDayContext(g.user);
    const reply = await chatReply(parsed.data.history.slice(-MAX_HISTORY), parsed.data.message, context);
    return { ok: true, reply };
  } catch (e) {
    return { ok: false, error: toAssistantError(e).message };
  }
}

/** 3–5 Gemini suggestions for the rest of today, from the user's actual log. */
export async function getAssistantSuggestions(): Promise<{ ok: true; suggestions: AiSuggestion[] } | { ok: false; error: string }> {
  const g = await gate();
  if (!g.ok) return g;
  try {
    const suggestions = await contextualSuggestions(await buildDayContext(g.user));
    return { ok: true, suggestions };
  } catch (e) {
    return { ok: false, error: toAssistantError(e).message };
  }
}

export interface AiFoodMatch {
  id: string;
  name: string;
  category: string;
  kind: string;
  /** Default serving and its energy, when known ("1 piece (40 g) · 85 kcal"). */
  serving: string | null;
}
export interface AiFoodItem {
  /** What Gemini understood, e.g. "Dosa". */
  name: string;
  quantity: number;
  portion: string;
  /** Up to 3 catalogue foods, best first. Empty when nothing in the catalogue fits. */
  matches: AiFoodMatch[];
}

const aiSearchSchema = z.string().trim().min(2, "Type what you ate first").max(300, "Keep it under 300 characters");

/**
 * Log page "Ask AI": Gemini splits free text into separate foods with quantities; each one is then
 * looked up in the local catalogue, so every nutrient value still comes from Vital's own data.
 * Only the typed text is sent to Google (no log, profile or targets).
 */
export async function aiFoodSearch(text: string): Promise<{ ok: true; items: AiFoodItem[] } | { ok: false; error: string }> {
  const parsed = aiSearchSchema.safeParse(text);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid text" };
  const g = await gate();
  if (!g.ok) return g;
  let guesses;
  try {
    guesses = await interpretFoodText(parsed.data);
  } catch (e) {
    return { ok: false, error: toAssistantError(e).message };
  }

  const items = await Promise.all(
    guesses.map(async (guess): Promise<AiFoodItem> => {
      const seen = new Set<string>();
      const matches: AiFoodMatch[] = [];
      // The plain name first, then Gemini's alternatives (regional names, spellings), until 3 foods are found.
      for (const term of [guess.name, ...guess.searchTerms]) {
        if (matches.length >= 3) break;
        for (const f of (await rankedFoods(g.user.id, term.slice(0, 60))).slice(0, 3)) {
          if (matches.length >= 3 || seen.has(f.id)) continue;
          seen.add(f.id);
          const s = f.servings[0];
          const n = f.nutrients;
          const kcal = s && n?.energyKcal != null && n.referenceQty ? Math.round((n.energyKcal / n.referenceQty) * s.grams) : null;
          matches.push({
            id: f.id,
            name: f.name,
            category: f.category,
            kind: f.kind,
            serving: s ? `${s.label}${kcal !== null ? ` · ${kcal} kcal` : ""}` : null,
          });
        }
      }
      return { name: guess.name, quantity: Math.round(guess.quantity * 100) / 100, portion: guess.portion, matches };
    }),
  );
  return { ok: true, items };
}

/* ------------------------------------------------------------------ */
/* Food photo → estimate → log                                          */
/* ------------------------------------------------------------------ */

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/** The real image type from the file's first bytes (the browser's claimed type is not trusted). */
function sniffImage(b: Buffer): string | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (b.length > 12 && b.toString("ascii", 4, 8) === "ftyp") {
    const brand = b.toString("ascii", 8, 12);
    if (/^(heic|heix|hevc|heim|heis|mif1|msf1)$/.test(brand)) return "image/heic";
  }
  return null;
}

/**
 * Chat "food photo": Gemini identifies the foods and estimates the visible serving's nutrients.
 * Only the photo is sent to Google. Nothing is saved until the user confirms with logPhotoEstimate.
 */
export async function analyzeFoodImage(form: FormData): Promise<{ ok: true; analysis: PhotoAnalysis } | { ok: false; error: string }> {
  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a photo first." };
  if (file.size > MAX_PHOTO_BYTES) return { ok: false, error: "That photo is too large. Please use one under 5 MB." };
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = sniffImage(bytes);
  if (!mime) return { ok: false, error: "That file isn't a supported photo. Use a JPEG, PNG, WebP or HEIC image." };
  const g = await gate();
  if (!g.ok) return g;
  try {
    return { ok: true, analysis: await analyzeFoodPhoto(bytes.toString("base64"), mime) };
  } catch (e) {
    return { ok: false, error: toAssistantError(e).message };
  }
}

const photoLogSchema = z.object({
  mealType: z.enum(MEAL_TYPES),
  /** Portion multiplier the user chose on the card (½× … 2×). */
  scale: z.number().min(0.25).max(4),
  foods: z.array(photoFoodSchema).min(1, "Pick at least one food to add").max(6),
  clientKey: z.string().regex(/^[A-Za-z0-9-]{8,56}$/, "Invalid request key"),
});

/**
 * Save confirmed photo estimates to today's log. Each food becomes one entry with no catalogue
 * link, marked as an estimate with Gemini as its source (so the log shows "· estimate").
 */
export async function logPhotoEstimate(input: z.input<typeof photoLogSchema>): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = photoLogSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid request" };
  const { mealType, scale, foods, clientKey } = parsed.data;
  const keys = foods.map((_, i) => `${clientKey}-${i}`);
  // A double tap or retry: the first request already saved these.
  const dup = await prisma.mealLogItem.findFirst({ where: { clientKey: { in: keys } }, select: { mealLog: { select: { userId: true } } } });
  if (dup) return dup.mealLog.userId === user.id ? { ok: true, message: "Already added" } : { ok: false, error: "Invalid request key" };

  const date = todayIso();
  const r1 = (v: number) => Math.round(v * scale * 10) / 10;
  try {
    const log = await prisma.mealLog.upsert({ where: { userId_date_mealType: { userId: user.id, date, mealType } }, update: {}, create: { userId: user.id, date, mealType } });
    await prisma.$transaction(
      foods.map((f, i) =>
        prisma.mealLogItem.create({
          data: {
            mealLogId: log.id,
            foodId: null,
            foodName: f.name,
            servingLabel: `${f.portion} (photo estimate)`,
            servingQty: scale,
            grams: r1(f.grams),
            energyKcal: Math.round(f.energyKcal * scale),
            proteinG: r1(f.proteinG),
            carbsG: r1(f.carbsG),
            fatG: r1(f.fatG),
            fibreG: r1(f.fibreG),
            ironMg: null,
            calciumMg: null,
            estimated: true,
            source: "AI photo estimate (Google Gemini)",
            clientKey: keys[i],
          },
        }),
      ),
    );
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return { ok: true, message: "Already added" };
    return { ok: false, error: "Couldn't save to your log. Please try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: `Added to ${MEAL_LABEL[mealType].toLowerCase()}` };
}

/** The opt-in from the assistant page; the same switch as Profile → Privacy & data. */
export async function enableAiConsent(): Promise<ActionResult> {
  const user = await requireUser();
  await prisma.user.update({ where: { id: user.id }, data: { aiConsent: true } });
  revalidatePath("/", "layout");
  return { ok: true };
}
