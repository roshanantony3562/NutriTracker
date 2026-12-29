import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { MenuButton } from "@/components/NavMenu";

/** The assistant's face: a water drop with a visor, happy eyes and a curry-leaf sprout. */
export function DropBot({ size = 44, waving = false }: { size?: number; waving?: boolean }) {
  return (
    <svg width={size} height={size * (56 / 48)} viewBox="0 0 48 56" aria-hidden className="shrink-0 drop-shadow-[0_6px_8px_rgb(50_95_180/0.3)]">
      <defs>
        <linearGradient id="dropbot-body" x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#f4f9ff" />
          <stop offset="0.55" stopColor="#cfe1fb" />
          <stop offset="1" stopColor="#8fb5ee" />
        </linearGradient>
      </defs>
      {waving && (
        <g stroke="#3d7fe6" strokeWidth="2" strokeLinecap="round">
          <path d="M37 4.5l1.6 4" />
          <path d="M41.5 7l-.8 3.6" opacity="0.85" />
          <path d="M44.5 11.5l-3 1.6" opacity="0.7" />
        </g>
      )}
      {/* sprout */}
      <path d="M24 9.5c-.2-3.6 1.9-6.3 5.6-6.6.2 3.6-2 6.2-5.6 6.6z" fill="#37a356" />
      <path d="M24 9.5c-1.3-2.4-3.4-3.6-6-3.6.4 2.6 2.6 4 6 3.6z" fill="#5cc277" />
      {/* drop */}
      <path d="M24 9C24 9 7.5 26 7.5 37.5a16.5 16.5 0 0 0 33 0C40.5 26 24 9 24 9z" fill="url(#dropbot-body)" stroke="#fff" strokeWidth="1.4" />
      <ellipse cx="16.5" cy="25" rx="2.6" ry="4.4" fill="#fff" opacity="0.85" transform="rotate(28 16.5 25)" />
      {/* ear pods */}
      <rect x="5.4" y="33" width="3.6" height="8" rx="1.8" fill="#4f86e0" />
      <rect x="39" y="33" width="3.6" height="8" rx="1.8" fill="#4f86e0" />
      {/* visor + face */}
      <rect x="12" y="30" width="24" height="14" rx="7" fill="#10294f" />
      <g fill="none" stroke="#7fd8ff" strokeWidth="1.9" strokeLinecap="round">
        <path d="M16.6 36.4q2.1-2.6 4.2 0" />
        <path d="M27.2 36.4q2.1-2.6 4.2 0" />
        <path d="M21.4 39.3q2.6 1.8 5.2 0" />
      </g>
    </svg>
  );
}

/**
 * The assistant's full-height frame, in the look of the other pages: the same header as PageHeader (back, title, menu)
 * with the chat's own actions, over the app background. Full screen on phones (the tab bar is hidden on the
 * assistant, so the chat gets the whole height); on larger screens the chat sits in one glass card.
 */
export function AquaShell({ action, children }: { action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="aqua fixed inset-0 z-50 isolate flex h-dvh flex-col overflow-hidden pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] md:relative md:inset-auto md:z-auto md:-mb-22 md:h-[calc(100dvh-1.5rem)] md:min-h-[30rem] md:overflow-visible md:pt-0 md:pb-0">
      {/* Above the content (z-20 vs z-10): the quick-actions dropdown overlaps the chat and must receive taps. */}
      <header className="relative z-20 flex flex-wrap items-center gap-y-2 px-4 pb-1 pt-4 md:gap-3 md:px-0 md:pb-5 md:pt-8">
        <Link href="/dashboard" aria-label="Back to home" className="flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-accent-soft md:hidden">
          <ChevronLeft size={24} strokeWidth={2.2} />
        </Link>
        <h1 className="min-w-0 flex-1 text-center text-heading font-semibold leading-tight text-ink md:text-left md:text-h1 md:font-bold md:tracking-[-0.02em]">Vital Assistant</h1>
        <MenuButton className="text-ink hover:bg-accent-soft md:hidden" />
        {action && <div className="relative flex w-full justify-center md:w-auto">{action}</div>}
      </header>

      <div className="chat-panel relative z-10 flex min-h-0 flex-1 flex-col md:overflow-hidden md:rounded-[26px]">{children}</div>
    </div>
  );
}
