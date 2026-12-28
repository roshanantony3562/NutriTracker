import { ManualFoodForm } from "@/components/ManualFoodForm";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { resolveDate } from "@/lib/dates";
import { isMealType } from "@/lib/nutrition/types";

export default async function NewFoodPage({ searchParams }: { searchParams: Promise<{ meal?: string; date?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const date = resolveDate(sp.date);
  const meal = isMealType(sp.meal) ? sp.meal : "snack";
  return (
    <div className="mx-auto max-w-2xl space-y-6 lg:mx-0 lg:max-w-6xl">
      <PageHeader
        title="Enter a food manually"
        back={`/log?date=${date}&meal=${meal}`}
        sub="For anything not in the catalogue: a packaged product, a restaurant dish or a drink. Only the values you enter are stored."
      />
      <ManualFoodForm date={date} meal={meal} />
    </div>
  );
}
