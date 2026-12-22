"use client";

import {
  Bot,
  ChartColumn,
  CirclePlus,
  Droplets,
  Dumbbell,
  House,
  type LucideIcon,
  Scale,
  Shield,
  Target,
  User,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

type Item = { href: string; label: string; icon: LucideIcon; match?: string[] };

const BAR: Item[] = [
  { href: "/dashboard", label: "Home", icon: House },
  { href: "/log", label: "Log", icon: CirclePlus, match: ["/log", "/recipes", "/food", "/foods"] },
  { href: "/workout", label: "Workout", icon: Dumbbell },
  { href: "/insights", label: "Analytics", icon: ChartColumn },
  { href: "/settings", label: "Profile", icon: User, match: ["/settings", "/goals", "/water", "/onboarding", "/admin", "/body", "/weight"] },
];

const SIDE: Item[] = [
  { href: "/dashboard", label: "Home", icon: House },
  { href: "/log", label: "Log food", icon: CirclePlus, match: ["/log", "/recipes", "/food", "/foods"] },
  { href: "/workout", label: "Workout", icon: Dumbbell },
  { href: "/assistant", label: "Assistant", icon: Bot },
  { href: "/insights", label: "Analytics", icon: ChartColumn },
  { href: "/water", label: "Water tracker", icon: Droplets },
  { href: "/body", label: "Body & weight", icon: Scale, match: ["/body", "/weight"] },
  { href: "/goals", label: "Goals", icon: Target },
  { href: "/settings", label: "Profile & settings", icon: User, match: ["/settings", "/onboarding"] },
];

function useActive() {
  const path = usePathname();
  return (it: Item) => (it.match ?? [it.href]).some((h) => path === h || path.startsWith(h + "/"));
}

/** Bottom tab bar on phones; a sidebar list on wider screens. */
export function AppNav({ variant, isAdmin = false }: { variant: "bar" | "sidebar" | "header"; isAdmin?: boolean }) {
  const isActive = useActive();
  const path = usePathname();

  // The assistant is a full-screen chat on phones: no tab bar there (it has its own back button).
  if (variant === "bar" && (path === "/assistant" || path.startsWith("/assistant/"))) return null;

  if (variant !== "bar") {
    const items = isAdmin ? [...SIDE, { href: "/admin", label: "Admin", icon: Shield } as Item] : SIDE;
    return (
      <nav aria-label="Main">
        <ul className="space-y-1">
          {items.map((it) => {
            const active = isActive(it);
            const I = it.icon;
            return (
              <li key={it.href}>
                <Link
                  href={it.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-ui font-medium transition ${
                    active ? "bg-spice font-semibold text-spice-ink" : "text-on-accent-muted hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <I size={20} strokeWidth={active ? 2.3 : 2} />
                  {it.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 aqua-bar pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {BAR.map((it) => {
          const active = isActive(it);
          const I = it.icon;
          return (
            <li key={it.href} className="flex justify-center px-0.5 py-1.5">
              <Link
                href={it.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 w-full max-w-[5.5rem] flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-[22px] text-[clamp(0.625rem,3.1vw,0.71875rem)] tracking-[-0.01em] transition-colors duration-200 ${
                  active
                    ? "bg-[var(--aqua-navy)] font-semibold text-white shadow-[0_8px_18px_-8px_rgb(16_41_79/0.7)]"
                    : "font-medium text-[var(--aqua-muted)] hover:bg-white/50 hover:text-[var(--aqua-ink)]"
                }`}
              >
                {/* Active: a navy pill holding icon and label, as in the assistant. */}
                <I size={22} strokeWidth={active ? 2.4 : 1.9} />
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
