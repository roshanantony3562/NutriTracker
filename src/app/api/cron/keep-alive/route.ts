import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const digest = (s: string) => createHash("sha256").update(s).digest();

/**
 * Called once a day by Vercel Cron (vercel.json) so the free Supabase project isn't paused for inactivity.
 * One read-only query. Vercel sends CRON_SECRET as a bearer token; without that variable every call is refused.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const sent = req.headers.get("authorization") ?? "";
  if (!secret || !timingSafeEqual(digest(sent), digest(`Bearer ${secret}`))) return reply({ error: "Not allowed" }, 401);
  try {
    await prisma.food.findFirst({ select: { id: true } });
    return reply({ ok: true });
  } catch (e) {
    console.error("keep-alive: the database did not answer", e);
    return reply({ ok: false }, 503); // shows as a failed run in Vercel's cron log
  }
}
