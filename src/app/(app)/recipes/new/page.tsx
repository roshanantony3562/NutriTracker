import { RecipeBuilder } from "@/components/RecipeBuilder";
import { PageTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { diaryQuery } from "@/lib/diary";

export default async function NewRecipePage({ searchParams }: { searchParams: Promise<{ meal?: string; date?: string }> }) {
  await requireUser();
  const back = diaryQuery(await searchParams);
  return (
    <div className="mx-auto max-w-2xl space-y-6 lg:mx-0 lg:max-w-6xl">
      <PageTitle back={`/log${back}`} title="New homemade recipe" sub="Break a dish into ingredients and servings. It stays private to you and appears in search." />
      <RecipeBuilder back={back} />
    </div>
  );
}
