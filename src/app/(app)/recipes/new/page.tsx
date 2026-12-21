import { RecipeBuilder } from "@/components/RecipeBuilder";
import { PageTitle } from "@/components/ui";

export default function NewRecipePage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageTitle back="/log" title="New homemade recipe" sub="Break a dish into ingredients and servings. It stays private to you and appears in search." />
      <RecipeBuilder />
    </div>
  );
}
