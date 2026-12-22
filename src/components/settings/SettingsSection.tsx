import { LogOut } from "lucide-react";
import Link from "next/link";
import { logout } from "@/app/actions/auth";
import { FoodPrefsEditor, PasswordEditor, PersonalEditor, PrivacyEditor, RestrictionsEditor, WaterEditor } from "@/components/SettingsEditors";
import { DataControls, DeleteAccount, Reminders } from "@/components/SettingsForms";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getTargets } from "@/lib/data";
import { prisma } from "@/lib/db";
import { parseList } from "@/lib/json";

const SECTIONS = {
  personal: { title: "Personal info", sub: "How your name appears, and optional weight features." },
  food: { title: "Food preferences", sub: "Your dietary pattern and what your food ideas should focus on." },
  restrictions: { title: "Restrictions & allergies", sub: "Foods to avoid and declared allergies, shared with the Assistant so its ideas avoid them." },
  water: { title: "Water preferences", sub: "Your daily water goal. Logging stays on the Water tracker." },
  notifications: { title: "Notifications & reminders", sub: "Gentle meal and water reminders in this browser." },
  privacy: { title: "Privacy & data", sub: "Consent, export and deletion of your data." },
  security: { title: "Account security", sub: "Password and account access." },
} as const;

export type Section = keyof typeof SECTIONS;


/** Shared editor page for every /settings/<section> route (each section has its own route folder). */
export async function SettingsSection({ section: s }: { section: Section }) {
  const user = await requireUser();

  let body: React.ReactNode;
  switch (s) {
    case "personal":
      body = <PersonalEditor name={user.name ?? ""} email={user.email} weightFeatures={user.weightFeatures} weightKg={user.weightKg} />;
      break;
    case "food":
      body = <FoodPrefsEditor dietPattern={user.dietPattern} wellnessGoal={user.wellnessGoal} availableIngredients={parseList(user.availableIngredients).join(", ")} />;
      break;
    case "restrictions":
      body = <RestrictionsEditor dislikes={parseList(user.dislikes).join(", ")} allergies={parseList(user.allergies).join(", ")} />;
      break;
    case "water": {
      const t = await getTargets(user.id);
      body = (
        <div className="space-y-4">
          <WaterEditor waterMl={t.waterMl} />
          <div className="card flex flex-wrap items-center justify-between gap-3 p-4 text-small">
            <span className="text-muted">Water reminders live with your other reminders.</span>
            <Link href="/settings/notifications" className="font-semibold text-accent hover:underline">
              Set water reminders
            </Link>
          </div>
        </div>
      );
      break;
    }
    case "notifications": {
      const reminders = await prisma.reminder.findMany({ where: { userId: user.id }, orderBy: { time: "asc" } });
      body = (
        <section className="card p-5">
          <Reminders reminders={reminders} />
        </section>
      );
      break;
    }
    case "privacy":
      body = (
        <div className="space-y-4">
          <PrivacyEditor aiConsent={user.aiConsent} />
          <section className="card p-5">
            <DataControls />
          </section>
        </div>
      );
      break;
    case "security":
      body = (
        <div className="space-y-4">
          <PasswordEditor />
          <section className="card space-y-3 p-5">
            <h2 className="text-title font-semibold">Sign out</h2>
            <p className="text-small text-muted">Ends your session on this device.</p>
            <form action={logout}>
              <button className="btn-secondary">
                <LogOut size={18} strokeWidth={2.2} /> Log out
              </button>
            </form>
          </section>
          {user.role !== "admin" && (
            <section className="card space-y-3 border border-danger-soft p-5">
              <h2 className="text-title font-semibold text-danger">Delete account</h2>
              <DeleteAccount />
            </section>
          )}
        </div>
      );
      break;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={SECTIONS[s].title} sub={SECTIONS[s].sub} back="/settings" />
      {body}
    </div>
  );
}
