import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { AuthShell } from "@/components/AuthShell";
import { getSession } from "@/lib/auth";
import { SAFETY_NOTICE } from "@/lib/nutrition/reference";

export const metadata = { title: "Create account · NutriTrack AI" };

export default async function SignupPage() {
  if (await getSession()) redirect("/dashboard");
  return (
    <AuthShell title="Create your account" sub="Start tracking in under a minute">
      <AuthForm mode="signup" />
      <p className="mt-6 border-t border-line pt-4 text-caption leading-snug text-muted">{SAFETY_NOTICE}</p>
    </AuthShell>
  );
}
