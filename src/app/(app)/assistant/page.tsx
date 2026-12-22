import { KeyRound, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { enableAiConsent } from "@/app/actions/assistant";
import { ActionButton } from "@/components/ActionButton";
import { AssistantChat } from "@/components/AssistantChat";
import { AquaShell, DropBot } from "@/components/assistant/AquaShell";
import { isAssistantConfigured } from "@/lib/ai/gemini";
import { requireUser } from "@/lib/auth";
import { SAFETY_NOTICE } from "@/lib/nutrition/reference";

export const metadata = { title: "Assistant · Vital" };

/** A glass card centred in the water shell, for the set-up and consent screens. */
function Notice({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="no-scrollbar flex min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-4 sm:px-6">
      <section aria-labelledby="notice-h" className="glass m-auto w-full max-w-xl space-y-4 rounded-[28px] p-6">
        <div className="flex items-center gap-3">
          <span className="glass flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--aqua-blue)]" aria-hidden>
            {icon}
          </span>
          <h2 id="notice-h" className="text-title font-bold">
            {title}
          </h2>
        </div>
        {children}
      </section>
    </div>
  );
}

export default async function AssistantPage() {
  const user = await requireUser();
  const firstName = user.name?.trim().split(/\s+/)[0] ?? null;

  if (!isAssistantConfigured()) {
    return (
      <AquaShell>
        <Notice icon={<KeyRound size={21} strokeWidth={2.2} />} title="The assistant isn't set up yet">
          <p className="text-body leading-snug">
            This server has no Gemini API key. Add <code className="rounded bg-white/70 px-1.5 py-0.5 text-small">GEMINI_API_KEY</code> to the{" "}
            <code className="rounded bg-white/70 px-1.5 py-0.5 text-small">.env</code> file and restart the app. Everything else in Vital works without it.
          </p>
        </Notice>
      </AquaShell>
    );
  }

  if (!user.aiConsent) {
    return (
      <AquaShell>
        <Notice icon={<ShieldCheck size={21} strokeWidth={2.2} />} title="Turn on AI processing?">
          <div className="flex items-start gap-3">
            <DropBot size={40} waving />
            <p className="text-body leading-snug">
              The assistant uses Google Gemini, a third-party AI service. When you use it, Vital sends Google your messages and a summary of the day:
            </p>
          </div>
          <ul className="list-disc space-y-1 pl-5 text-body leading-snug marker:text-[var(--aqua-blue)]">
            <li>the foods you logged today and their nutrient totals</li>
            <li>your nutrient and water targets</li>
            <li>your diet pattern, allergies, dislikes and wellness goal</li>
            <li>whether you marked special needs (for example pregnancy or a medical condition)</li>
            <li>any food photo you choose to send with the camera or gallery button (only the photo, to estimate its nutrients)</li>
          </ul>
          <p className="text-small leading-snug text-[var(--aqua-muted)]">
            Your name, email, weight and body measurements are not sent. Nothing is sent until you turn this on, and logging, workouts and analytics keep
            working locally either way. You can switch it off any time in{" "}
            <Link href="/settings/privacy" className="font-semibold text-[var(--aqua-blue)] hover:underline">
              Privacy &amp; data
            </Link>
            .
          </p>
          <ActionButton
            action={enableAiConsent}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--aqua-navy)] px-6 text-body font-semibold text-white shadow-[0_14px_24px_-14px_rgb(16_41_79/0.9)] transition hover:bg-[var(--aqua-navy-hover)] disabled:opacity-60"
            pendingLabel="Saving…"
          >
            Turn on and open the assistant
          </ActionButton>
          <p className="text-caption leading-snug text-[var(--aqua-muted)]">AI answers can be wrong or incomplete. {SAFETY_NOTICE}</p>
        </Notice>
      </AquaShell>
    );
  }

  return <AssistantChat storageKey={`nt-assistant:${user.id}`} firstName={firstName} />;
}
