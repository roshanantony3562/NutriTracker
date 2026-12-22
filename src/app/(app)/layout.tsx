import { LogOut } from "lucide-react";
import Link from "next/link";
import { logout } from "@/app/actions/auth";
import { AppNav } from "@/components/AppNav";
import { AssistantFab } from "@/components/assistant/AssistantFab";
import { ReminderRunner } from "@/components/ReminderRunner";
import { Wordmark } from "@/components/Wordmark";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const reminders = await prisma.reminder.findMany({
    where: { userId: user.id, enabled: true, paused: false },
    select: { id: true, type: true, time: true, label: true, quietStart: true, quietEnd: true },
  });
  return (
    <div className="min-h-dvh overflow-x-clip md:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-accent-night px-4 py-6 text-on-accent-muted md:flex">
        <Link href="/dashboard" aria-label="Vital, home" className="mb-8 px-2">
          <Wordmark tone="on-accent" />
        </Link>
        <AppNav variant="sidebar" isAdmin={user.role === "admin"} />
        <form action={logout} className="mt-auto">
          <button className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-ui font-medium text-on-accent-muted hover:bg-white/10 hover:text-white">
            <LogOut size={20} strokeWidth={2} />
            Log out
          </button>
        </form>
      </aside>

      {/* Phones: clear the fixed bottom bar (64px) plus the device safe area, with breathing room. */}
      <div className="min-w-0 flex-1 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-12">
        <main className="mx-auto max-w-5xl px-4 md:px-8">{children}</main>
      </div>

      <div className="md:hidden">
        <AppNav variant="bar" />
      </div>
      <AssistantFab />
      <ReminderRunner reminders={reminders} />
    </div>
  );
}
