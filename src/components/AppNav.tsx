"use client";

import {
  ChartColumn,
  CirclePlus,
  Dumbbell,
  House,
  type LucideIcon,
  User,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BarsGlyph, BowlGlyph, DumbbellGlyph, type GlyphProps, PeakGlyph } from "@/components/LandingGlyphs";
import { DropBotGlyph, HouseGlyph, KeyGlyph, PersonGlyph, ScalesGlyph, WaterGlyph } from "@/components/NavGlyphs";
import { DRAWER_JUMP_MS, RAIL } from "@/lib/nav";

/** `tone`: the page's own colour. On the tab bar a dark one (white text on it); on the teal shell a light one, for the coloured part of the glyph. */
type Item<I = LucideIcon> = { href: string; label: string; icon: I; tone: string; match?: string[] };
/** `short` is the label on the slim tablet rail, where the full one would wrap. */
type SideItem = Item<(p: GlyphProps) => React.ReactNode> & { short?: string };

const BAR: Item[] = [
  { href: "/dashboard", label: "Home", icon: House, tone: "#c43d22" },
  { href: "/log", label: "Log", icon: CirclePlus, tone: "#1f7a3d", match: ["/log", "/recipes", "/food", "/foods"] },
  { href: "/workout", label: "Workout", icon: Dumbbell, tone: "#1b5a96" },
  { href: "/insights", label: "Analytics", icon: ChartColumn, tone: "#9a5b00" },
  { href: "/settings", label: "Profile", icon: User, tone: "#0f766e", match: ["/settings", "/goals", "/water", "/onboarding", "/admin", "/body", "/weight"] },
];

const SIDE: SideItem[] = [
  { href: "/dashboard", label: "Home", icon: HouseGlyph, tone: "#ffb59e" },
  { href: "/log", label: "Log food", icon: BowlGlyph, tone: "#a5e6b4", match: ["/log", "/recipes", "/food", "/foods"] },
  { href: "/workout", label: "Workout", icon: DumbbellGlyph, tone: "#a9d4ff" },
  { href: "/assistant", label: "Assistant", icon: DropBotGlyph, tone: "#9ee7f2" },
  { href: "/insights", label: "Analytics", icon: BarsGlyph, tone: "#ffd873" },
  { href: "/water", label: "Water tracker", short: "Water", icon: WaterGlyph, tone: "#8fcbff" },
  { href: "/body", label: "Body & weight", short: "Body", icon: ScalesGlyph, tone: "#ffc58a", match: ["/body", "/weight"] },
  { href: "/goals", label: "Goals", icon: PeakGlyph, tone: "#ffb3bf" },
  { href: "/settings", label: "Profile & settings", short: "Profile", icon: PersonGlyph, tone: "#c9ec8f", match: ["/settings", "/onboarding"] },
];

function useActive() {
  const path = usePathname();
  return (it: Pick<Item, "href" | "match">) => (it.match ?? [it.href]).some((h) => path === h || path.startsWith(h + "/"));
}

/** bar: bottom tabs on phones. sidebar: icon rail on tablets, full list from xl. drawer: the full list in the side menu. */
export function AppNav({ variant, isAdmin = false }: { variant: "bar" | "sidebar" | "drawer"; isAdmin?: boolean }) {
  const path = usePathname();

  // The assistant is a full-screen chat on phones: no tab bar there (it has its own back button).
  if (variant === "bar" && (path === "/assistant" || path.startsWith("/assistant/"))) return null;

  if (variant !== "bar") {
    const items: SideItem[] = isAdmin ? [...SIDE, { href: "/admin", label: "Admin", icon: KeyGlyph, tone: "#ffd873" }] : SIDE;
    return <SideList items={items} drawer={variant === "drawer"} />;
  }

  return <TabBar />;
}

/**
 * Page list in the sidebar and in the hamburger menu. A drop of amber glass marks the open page and leaps to the one you
 * pick, like the tab bar's. NavDrawer keeps the menu open for the length of the leap. Looks: .drawer-* in globals.css;
 * --drawer-row is the height of a row (taller on the icon rail, where the label sits under the icon).
 */
function SideList({ items, drawer }: { items: SideItem[]; drawer: boolean }) {
  const isActive = useActive();
  const path = usePathname();
  const current = items.findIndex(isActive);
  const [tapped, setTapped] = useState<number | null>(null);
  const shown = tapped ?? current;
  const from = useRef(shown);
  const bead = useRef<HTMLSpanElement>(null);
  const list = useRef<HTMLUListElement>(null);

  // The page has changed (or never did, e.g. offline): follow the real address again.
  useEffect(() => setTapped(null), [path]);
  useEffect(() => {
    if (tapped === null) return;
    const t = setTimeout(() => setTapped(null), 5000);
    return () => clearTimeout(t);
  }, [tapped]);

  useEffect(() => {
    const steps = shown - from.current;
    const jump = steps !== 0 && shown >= 0 && from.current >= 0;
    from.current = shown;
    if (!jump || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const way = Math.sign(steps);
    const long = 1.15 + Math.min(Math.abs(steps), 5) * 0.07; // a longer leap stretches more
    bead.current?.animate(
      [
        { transform: "translateY(0) scale(1, 1)", easing: "ease-out" },
        { transform: `translateY(${-3 * way}px) scale(1.03, 0.78)`, offset: 0.14, easing: "cubic-bezier(0.2, 0.7, 0.4, 1)" },
        { transform: `translateY(0) scale(0.74, ${long})`, offset: 0.44, easing: "cubic-bezier(0.6, 0, 0.8, 0.5)" },
        { transform: `translateY(${5 * way}px) scale(1.04, 0.78)`, offset: 0.7, easing: "ease-out" },
        { transform: `translateY(${-3 * way}px) scale(0.97, 1.08)`, offset: 0.85, easing: "ease-in-out" },
        { transform: "translateY(0) scale(1, 1)" },
      ],
      { duration: DRAWER_JUMP_MS },
    );
    list.current?.querySelectorAll("svg")[shown]?.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(1)", offset: 0.4, easing: "ease-out" },
        { transform: "scale(1.22) rotate(-6deg)", offset: 0.68, easing: "ease-in-out" },
        { transform: "scale(0.95)", offset: 0.86, easing: "ease-out" },
        { transform: "scale(1)" },
      ],
      { duration: DRAWER_JUMP_MS },
    );
  }, [shown]);

  const place = { transform: `translateY(calc(${Math.max(shown, 0)} * (var(--drawer-row) + 0.25rem)))` };
  const goo = drawer ? "drawer-goo" : "sidebar-goo"; // both lists are on the page at once
  return (
    <nav aria-label={drawer ? "All pages" : "Main"} className={`relative ${drawer ? "[--drawer-row:2.75rem]" : "[--drawer-row:3.875rem] navfull:[--drawer-row:2.75rem]"}`}>
      <svg aria-hidden width="0" height="0" className="absolute">
        <filter id={goo} x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur" />
          <feColorMatrix in="blur" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9" result="goo" />
          <feComposite in="SourceGraphic" in2="goo" operator="atop" />
        </filter>
      </svg>
      <div className="drawer-liquid" style={{ filter: `url(#${goo})` }} aria-hidden hidden={shown < 0}>
        <span className="drawer-slot drawer-slot-tail" style={place}>
          <span className="drawer-tail" />
        </span>
        <span className="drawer-slot drawer-slot-mid" style={place}>
          <span className="drawer-tail" />
        </span>
        <span className="drawer-slot" style={place}>
          <span ref={bead} className="drawer-bead" />
        </span>
      </div>
      <ul ref={list} className="relative space-y-1">
        {items.map((it, i) => {
          const on = i === shown;
          const I = it.icon;
          return (
            <li key={it.href}>
              <Link
                href={it.href}
                aria-current={i === current ? "page" : undefined}
                onClick={(e) => {
                  if (!(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) && path !== it.href) setTapped(i);
                }}
                className={`flex h-[var(--drawer-row)] items-center rounded-xl transition-colors duration-200 ${drawer ? "gap-3 px-3.5 text-ui" : RAIL} ${
                  on ? "font-semibold text-spice-ink delay-[240ms]" : "font-medium text-on-accent-muted hover:bg-white/10 hover:text-white"
                }`}
              >
                {/* On the yellow drop the light colours would vanish: chilli there. */}
                <I className="h-6 w-6" detail={on ? "var(--cta-deep)" : it.tone} />
                {drawer ? (
                  it.label
                ) : (
                  <>
                    <span className="navfull:hidden">{it.short ?? it.label}</span>
                    <span className="hidden navfull:inline">{it.label}</span>
                  </>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * Phone tab bar. One drop of tinted glass marks the open tab: on a change it squashes, leaps to the new tab and
 * settles, with two smaller drops trailing behind; the #tab-goo filter melts them into one liquid shape.
 * It moves on tap, without waiting for the page. Resting layout and looks: .tab-* in globals.css.
 */
function TabBar() {
  const isActive = useActive();
  const path = usePathname();
  const current = BAR.findIndex(isActive);
  const [tapped, setTapped] = useState<number | null>(null);
  const shown = tapped ?? current;
  const from = useRef(shown);
  const bead = useRef<HTMLSpanElement>(null);
  const list = useRef<HTMLUListElement>(null);

  // The page has changed (or never did, e.g. offline): follow the real address again.
  useEffect(() => setTapped(null), [path]);
  useEffect(() => {
    if (tapped === null) return;
    const t = setTimeout(() => setTapped(null), 5000);
    return () => clearTimeout(t);
  }, [tapped]);

  useEffect(() => {
    const steps = Math.abs(shown - from.current);
    const jump = steps > 0 && shown >= 0 && from.current >= 0;
    from.current = shown;
    if (!jump || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const long = 1.12 + steps * 0.07; // a longer leap stretches more
    bead.current?.animate(
      [
        { transform: "translateY(0) scale(1, 1)", easing: "ease-out" },
        { transform: "translateY(3px) scale(1.1, 0.84)", offset: 0.14, easing: "cubic-bezier(0.2, 0.7, 0.4, 1)" },
        { transform: `translateY(-30px) scale(${long}, 0.78)`, offset: 0.44, easing: "cubic-bezier(0.6, 0, 0.8, 0.5)" },
        { transform: "translateY(3px) scale(1.14, 0.8)", offset: 0.7, easing: "ease-out" },
        { transform: "translateY(-3px) scale(0.95, 1.07)", offset: 0.85, easing: "ease-in-out" },
        { transform: "translateY(0) scale(1, 1)" },
      ],
      { duration: 620 },
    );
    list.current?.querySelectorAll("svg")[shown]?.animate(
      [
        { transform: "translateY(0) scale(1)" },
        { transform: "translateY(-9px) scale(1.14)", offset: 0.48, easing: "cubic-bezier(0.6, 0, 0.8, 0.5)" },
        { transform: "translateY(2px) scale(0.94)", offset: 0.74, easing: "ease-out" },
        { transform: "translateY(0) scale(1)" },
      ],
      { duration: 620 },
    );
  }, [shown]);

  const place = { transform: `translateX(${Math.max(shown, 0) * 100}%)` };
  const tone = { background: BAR[shown]?.tone };
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 aqua-bar pb-[env(safe-area-inset-bottom)]">
      <div className="relative mx-auto max-w-lg">
        <svg aria-hidden width="0" height="0" className="absolute">
          <filter id="tab-goo" x="-10%" y="-60%" width="120%" height="220%" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation="5" result="blur" />
            <feColorMatrix in="blur" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9" result="goo" />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </svg>
        <div className="tab-liquid" aria-hidden hidden={shown < 0}>
          <span className="tab-slot tab-slot-tail" style={place}>
            <span className="tab-tail" style={tone} />
          </span>
          <span className="tab-slot tab-slot-mid" style={place}>
            <span className="tab-tail" style={tone} />
          </span>
          <span className="tab-slot" style={place}>
            <span ref={bead} className="tab-bead" style={tone} />
          </span>
        </div>
        <ul ref={list} className="relative grid grid-cols-5">
          {BAR.map((it, i) => {
            const I = it.icon;
            return (
              <li key={it.href} className="flex justify-center px-0.5 py-1.5">
                <Link
                  href={it.href}
                  aria-current={i === current ? "page" : undefined}
                  onClick={(e) => {
                    if (!(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) && path !== it.href) setTapped(i);
                  }}
                  className={`flex min-h-14 w-full max-w-[5.5rem] flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-[22px] text-[clamp(0.625rem,3.1vw,0.71875rem)] tracking-[-0.01em] transition-colors duration-200 ${
                    i === shown ? "font-semibold text-white delay-[240ms]" : "font-medium text-[var(--aqua-muted)] hover:text-[var(--aqua-ink)]"
                  }`}
                >
                  <I size={22} strokeWidth={i === shown ? 2.4 : 1.9} />
                  {it.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
