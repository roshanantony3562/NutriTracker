"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { buildDayContext } from "@/lib/ai/context";
import { type AiSuggestion, chatReply, contextualSuggestions, toAssistantError } from "@/lib/ai/gemini";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { assistantLimiter } from "@/lib/rateLimit";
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
  if (wait > 0) return { ok: false, error: `You've sent a lot of messages. Please wait about ${Math.ceil(wait / 60000)} min and try again.` };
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

/** The opt-in from the assistant page; the same switch as Profile → Privacy & data. */
export async function enableAiConsent(): Promise<ActionResult> {
  const user = await requireUser();
  await prisma.user.update({ where: { id: user.id }, data: { aiConsent: true } });
  revalidatePath("/", "layout");
  return { ok: true };
}
