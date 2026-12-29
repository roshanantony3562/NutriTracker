import { cookies } from "next/headers";
import Link from "next/link";
import { logout } from "@/app/actions/auth";
import { AppNav } from "@/components/AppNav";
import { AssistantFab } from "@/components/assistant/AssistantFab";
import { MenuButton, NavDrawer, SidebarToggle } from "@/components/NavMenu";
import { ExitGlyph } from "@/components/NavGlyphs";
import { ReminderRunner } from "@/components/ReminderRunner";
import { LogoMark, Wordmark } from "@/components/Wordmark";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { NAV_COOKIE, RAIL } from "@/lib/nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const reminders = await prisma.reminder.findMany({
    where: { userId: user.id, enabled: true, paused: false },
    select: { id: true, type: true, time: true, label: true, quietStart: true, quietEnd: true },
  });
  const slim = (await cookies()).get(NAV_COOKIE)?.value === "slim";
  const isAdmin = user.role === "admin";
  return (
    <div data-nav={slim ? "slim" : "full"} className="min-h-dvh overflow-x-clip md:flex">
      {/* Tablets and small laptops: a slim icon rail. From xl: the full sidebar, which its hamburger shrinks to the rail. */}
      <aside className="on-black sticky top-0 no-scrollbar hidden h-dvh w-24 shrink-0 flex-col overflow-y-auto bg-accent-night px-2 py-5 text-on-accent-muted md:flex navfull:w-64 navfull:px-4 navfull:py-6">
        <div className="mb-5 flex flex-col items-center gap-2 navfull:mb-8 navfull:flex-row-reverse navfull:justify-between">
          <MenuButton className="text-white hover:bg-white/10 xl:hidden" />
          <SidebarToggle initialSlim={slim} />
          <Link href="/dashboard" aria-label="Vital, home">
            <span className="navfull:hidden">
              <LogoMark size={40} />
            </span>
            <span className="hidden navfull:inline">
              <Wordmark tone="on-accent" />
            </span>
          </Link>
        </div>
        <AppNav variant="sidebar" isAdmin={isAdmin} />
        <form action={logout} className="mt-auto pt-4">
          <button className={`cursor-pointer flex w-full items-center rounded-xl font-medium text-on-accent-muted hover:bg-white/10 hover:text-white ${RAIL}`}>
            <ExitGlyph className="h-6 w-6" />
            Log out
          </button>
        </form>
      </aside>
      <NavDrawer brand={<Wordmark tone="on-accent" />}>
        <AppNav variant="drawer" isAdmin={isAdmin} />
        <form action={logout} className="mt-auto pt-4">
          <button className="cursor-pointer flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-ui font-medium text-on-accent-muted hover:bg-white/10 hover:text-white">
            <ExitGlyph className="h-6 w-6" />
            Log out
          </button>
        </form>
      </NavDrawer>

      {/* Phones: clear the fixed bottom bar (64px) plus the device safe area, with breathing room. */}
      <div className="min-w-0 flex-1 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-28">
        <main className="mx-auto max-w-[96rem] px-4 md:px-8 2xl:px-10">{children}</main>
      </div>

      <div className="md:hidden">
        <AppNav variant="bar" />
      </div>
      <AssistantFab />
      <ReminderRunner reminders={reminders} />
    </div>
  );
}
