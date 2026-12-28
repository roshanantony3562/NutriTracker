import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { LogoMark } from "@/components/Wordmark";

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
 * The assistant's full-height water-themed frame: header (back, logo, title, an action slot),
 * decorative droplets, and the content area. Full screen on phones (the tab bar is hidden on the
 * assistant, so the chat gets the whole height); a rounded panel on desktop.
 */
export function AquaShell({ action, children }: { action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="aqua fixed inset-0 z-50 isolate flex h-dvh flex-col overflow-hidden pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] md:relative md:pt-0 md:inset-auto md:z-auto md:-mb-22 md:mt-6 md:h-[calc(100dvh-4.5rem)] md:min-h-[30rem] md:rounded-[28px] md:pb-0 md:shadow-[0_24px_50px_-30px_rgb(30_60_120/0.55)]">
      {/* Droplets: a large wet bubble breaking in at the top right, smaller beads elsewhere. */}
      <span className="droplet -right-16 -top-20 h-56 w-56 opacity-80" aria-hidden />
      <span className="droplet -right-6 top-24 h-12 w-12" aria-hidden />
      <span className="droplet right-[22%] top-20 h-5 w-5" aria-hidden />
      <span className="droplet -left-14 top-[42%] h-40 w-40 opacity-60" aria-hidden />
      <span className="droplet left-5 top-[30%] h-4 w-4" aria-hidden />
      <span className="droplet -bottom-16 -right-10 h-44 w-44 opacity-70" aria-hidden />
      <span className="droplet bottom-36 right-8 h-6 w-6" aria-hidden />
      <span className="droplet bottom-28 left-[12%] h-3.5 w-3.5" aria-hidden />

      {/* Above the content (z-20 vs z-10): the header's quick-actions dropdown overlaps the chat and must receive taps. */}
      <header className="relative z-20 flex items-center gap-3 px-4 pb-2 pt-4 sm:px-6 md:pt-5">
        <Link href="/dashboard" aria-label="Back to home" className="glass flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[var(--aqua-ink)] transition hover:bg-white/80 md:hidden">
          <ArrowLeft size={22} strokeWidth={2.2} />
        </Link>
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <LogoMark size={40} className="shrink-0 rounded-xl shadow-[0_6px_14px_-8px_rgb(30_60_120/0.6)]" />
          <div className="min-w-0 leading-tight">
            <h1 className="truncate text-heading font-bold tracking-[-0.02em] text-[var(--aqua-ink)]">Vital Assistant</h1>
            <p className="truncate text-ui font-medium text-[var(--aqua-blue)]">Your Nutrition Assistant</p>
          </div>
        </div>
        {action}
      </header>

      <div className="relative z-10 flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
