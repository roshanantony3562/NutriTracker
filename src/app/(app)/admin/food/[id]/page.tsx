import { notFound } from "next/navigation";
import { AdminFoodForm } from "@/components/AdminFoodForm";
import { PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { pickNutrients } from "@/lib/nutrition/calc";

export default async function AdminFoodPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const food = await prisma.food.findFirst({ where: { id, createdById: null }, include: { nutrients: true } });
  if (!food) notFound();
  return (
    <div className="space-y-6">
      <PageHeader back="/admin" title={`Edit: ${food.name}`} sub="Changes affect future logs only; past log entries keep their snapshot." />
      <div className="card mx-auto max-w-2xl p-5 lg:mx-0 lg:max-w-5xl">
        <AdminFoodForm
          food={{
            id: food.id,
            name: food.name,
            source: food.nutrients?.source ?? food.source,
            verified: food.verified,
            costInr: food.costInr,
            referenceQty: food.nutrients?.referenceQty ?? 100,
            unit: food.nutrients?.referenceUnit ?? "g",
            per: pickNutrients(food.nutrients),
          }}
        />
      </div>
    </div>
  );
}
