import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { visibleFoodsWhere } from "@/lib/data";
import { prisma } from "@/lib/db";
import { parseList, parseNullableList } from "@/lib/json";
import { pickNutrients } from "@/lib/nutrition/calc";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await params;
  const f = await prisma.food.findFirst({
    where: { AND: [{ id }, visibleFoodsWhere(session.userId)] },
    include: { nutrients: true, servings: { orderBy: [{ isDefault: "desc" }, { grams: "asc" }] } },
  });
  if (!f) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({
    id: f.id,
    name: f.name,
    localNames: parseList(f.localNames),
    kind: f.kind,
    category: f.category,
    verified: f.verified,
    source: f.nutrients?.source ?? f.source,
    allergens: parseNullableList(f.allergens),
    referenceQty: f.nutrients?.referenceQty ?? 100,
    referenceUnit: f.nutrients?.referenceUnit ?? "g",
    per: pickNutrients(f.nutrients),
    servings: f.servings.map((s) => ({ id: s.id, label: s.label, grams: s.grams })),
  });
}
