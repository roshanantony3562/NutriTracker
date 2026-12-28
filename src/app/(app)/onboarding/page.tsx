import { PreferencesForm } from "@/components/PreferencesForm";
import { PageTitle } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { SAFETY_NOTICE } from "@/lib/nutrition/reference";
import { prefValues } from "@/lib/prefs";

export default async function OnboardingPage() {
  const user = await requireUser();
  return (
    <div className="mx-auto max-w-2xl space-y-6 lg:mx-0 lg:max-w-6xl">
      <PageTitle back={null} title="Set up your preferences" sub="Only what's needed to personalise the app. Everything here is optional to change later in Settings." />
      <p className="note">{SAFETY_NOTICE}</p>
      <div className="card p-5">
        <PreferencesForm values={prefValues(user)} onboarding />
      </div>
    </div>
  );
}
