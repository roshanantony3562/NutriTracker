import { notFound } from "next/navigation";
import { ManualFoodForm } from "@/components/ManualFoodForm";
import { RecipeBuilder } from "@/components/RecipeBuilder";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { resolveDate } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { diaryQuery } from "@/lib/diary";
import { parseList } from "@/lib/json";
import { pickNutrients } from "@/lib/nutrition/calc";
import { isMealType } from "@/lib/nutrition/types";

/** Change a food or recipe the user added. Shared catalogue foods are edited by an administrator. */
export default async function EditFoodPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ date?: string; meal?: string }> }) {
  const user = await requireUser();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const food = await prisma.food.findFirst({
    where: { id, createdById: user.id },
    include: { nutrients: true, recipe: { include: { ingredients: { include: { food: { select: { name: true, category: true, kind: true } } } } } } },
  });
  if (!food) notFound();
  const diary = diaryQuery(sp);
  return (
    <div className="mx-auto max-w-2xl space-y-6 lg:mx-0 lg:max-w-6xl">
      <PageHeader title={food.recipe ? "Edit recipe" : "Edit food"} back={`/food/${id}${diary}`} sub="Meals you already logged keep the values they were logged with." />
      {food.recipe ? (
        <RecipeBuilder
          back={diary}
          edit={{
            id,
            name: food.name,
            servings: food.recipe.servings,
            yieldGrams: food.recipe.yieldGrams,
            prepMinutes: food.prepMinutes,
            notes: food.recipe.notes ?? "",
            meals: parseList(food.mealTypes).filter(isMealType),
            ingredients: food.recipe.ingredients.map((i) => ({ foodId: i.foodId, name: i.food.name, category: i.food.category, kind: i.food.kind, grams: String(i.grams) })),
          }}
        />
      ) : (
        <ManualFoodForm
          date={resolveDate(sp.date)}
          meal={isMealType(sp.meal) ? sp.meal : "snack"}
          edit={{
            id,
            name: food.name,
            type: food.category === "packaged" ? "packaged" : food.category === "beverage" ? "drink" : "dish",
            diet: food.diet,
            servingSize: food.nutrients?.referenceQty ?? 100,
            unit: food.nutrients?.referenceUnit ?? "g",
            nutrients: pickNutrients(food.nutrients),
          }}
        />
      )}
    </div>
  );
}
