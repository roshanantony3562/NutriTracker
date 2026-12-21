import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { visibleFoodsWhere } from "@/lib/data";
import { prisma } from "@/lib/db";
import { parseMealText } from "@/lib/engine/parse";
import { parseList } from "@/lib/json";

/** Deterministic, local parsing of a typed/dictated meal description. No third-party AI is called. */
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { text?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.slice(0, 500) : "";
  if (!text.trim()) return NextResponse.json({ phrases: [] });
  const foods = await prisma.food.findMany({
    where: { AND: [visibleFoodsWhere(session.userId), { kind: { not: "ingredient" } }] },
    select: { id: true, name: true, localNames: true },
  });
  const phrases = parseMealText(
    text,
    foods.map((f) => ({ ...f, localNames: parseList(f.localNames) })),
  );
  return NextResponse.json({ phrases });
}
