import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { VerifyEmailForm } from "@/components/VerifyEmailForm";
import { getSession } from "@/lib/auth";
import { mailConfigured } from "@/lib/mail";
import { openSignup, SIGNUP_COOKIE, SIGNUP_MINUTES } from "@/lib/signupToken";

export const metadata = { title: "Confirm your email · Vital" };

export default async function VerifyEmailPage() {
  if (await getSession()) redirect("/dashboard");
  const pending = await openSignup((await cookies()).get(SIGNUP_COOKIE)?.value);
  if (!pending) redirect("/signup");
  return (
    <AuthShell title="Check your email" sub={`Enter the 6-digit code we sent to ${pending.email}`} back="/signup">
      <VerifyEmailForm minutes={SIGNUP_MINUTES} />
      {process.env.NODE_ENV !== "production" && !mailConfigured() && (
        <p className="mt-6 rounded-xl bg-accent-soft p-3.5 text-small text-ink">Development only: email isn&apos;t set up, so the code is printed in the terminal running the app.</p>
      )}
    </AuthShell>
  );
}
