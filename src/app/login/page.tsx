import { Info } from "lucide-react";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { AuthShell } from "@/components/AuthShell";
import { getSession } from "@/lib/auth";
import { demoLoginsAllowed } from "@/lib/password";

export const metadata = { title: "Sign in · Vital" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getSession()) redirect("/dashboard");
  return (
    <AuthShell title="Welcome Back!" sub="Sign in to continue">
      <AuthForm mode="login" next={typeof next === "string" ? next : undefined} />
      {demoLoginsAllowed() && (
        <div className="mt-6 flex gap-2.5 rounded-xl bg-accent-soft p-3.5 text-small">
          <Info size={17} strokeWidth={2.2} className="mt-0.5 shrink-0 text-accent" aria-hidden />
          <div>
            <p className="font-semibold text-ink">Demo accounts (local seed data)</p>
            <p className="text-muted">User: demo@nutritrack.local / demo1234</p>
            <p className="text-muted">Admin: admin@nutritrack.local / admin1234</p>
          </div>
        </div>
      )}
    </AuthShell>
  );
}
