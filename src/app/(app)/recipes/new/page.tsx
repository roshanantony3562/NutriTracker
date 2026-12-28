import { RecipeBuilder } from "@/components/RecipeBuilder";
import { PageTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export default async function NewRecipePage() {
  await requireUser();
  return (
    <div className="mx-auto max-w-2xl space-y-6 lg:mx-0 lg:max-w-6xl">
      <PageTitle back="/log" title="New homemade recipe" sub="Break a dish into ingredients and servings. It stays private to you and appears in search." />
      <RecipeBuilder />
    </div>
  );
}
