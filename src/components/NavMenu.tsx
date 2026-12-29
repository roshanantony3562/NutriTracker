"use client";

import { Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DRAWER_JUMP_MS, NAV_COOKIE } from "@/lib/nav";

const DRAWER_ID = "nav-drawer";

/** Hamburger that opens the side menu. The menu itself (NavDrawer) sits once in the (app) layout. */
export function MenuButton({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      aria-label="Open menu"
      aria-haspopup="dialog"
      aria-controls={DRAWER_ID}
      onClick={() => (document.getElementById(DRAWER_ID) as HTMLDialogElement | null)?.showModal()}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${className}`}
    >
      <Menu size={22} strokeWidth={2.2} />
    </button>
  );
}

/** Side menu below xl: from the right on phones (under the button), from the left beside the tablet rail. */
export function NavDrawer({ brand, children }: { brand: React.ReactNode; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const path = usePathname();
  const leap = useRef<ReturnType<typeof setTimeout> | null>(null);
  const close = () => ref.current?.close();

  // A new page closes the menu, unless the glass drop is still on its way to it (see onClick).
  useEffect(() => {
    if (!leap.current) ref.current?.close();
  }, [path]);
  useEffect(() => () => clearTimeout(leap.current ?? undefined), []);
  // The big-screen layout has the sidebar instead: don't leave the page blocked if the window grows.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 80rem)");
    const onChange = () => mq.matches && ref.current?.close();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return (
    <dialog
      ref={ref}
      id={DRAWER_ID}
      aria-label="Menu"
      // A tap on the backdrop, or on any link (also the page you are already on), closes it.
      // For another page in the list it first lets the glass drop land there (SideList in AppNav.tsx).
      onClick={(e) => {
        const link = (e.target as HTMLElement).closest("a");
        if (e.target !== ref.current && !link) return;
        const jumps = link?.closest("nav") && !link.hasAttribute("aria-current") && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);
        if (!jumps || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return close();
        clearTimeout(leap.current ?? undefined);
        leap.current = setTimeout(close, DRAWER_JUMP_MS + 90); // a moment to see it settled
      }}
      onClose={() => {
        clearTimeout(leap.current ?? undefined);
        leap.current = null;
      }}
      className="nav-drawer on-black fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-[min(19rem,86vw)] max-w-none bg-accent-night text-on-accent-muted md:left-0 md:right-auto"
    >
      <div className="flex min-h-full flex-col px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))]">
        <div className="mb-5 flex items-center justify-between gap-3">
          {brand}
          <button type="button" onClick={close} aria-label="Close menu" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/10">
            <X size={22} strokeWidth={2.2} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** From xl: shrinks the sidebar to the icon rail and back. */
export function SidebarToggle({ initialSlim }: { initialSlim: boolean }) {
  const [slim, setSlim] = useState(initialSlim);
  return (
    <button
      type="button"
      aria-label="Full sidebar"
      aria-expanded={!slim}
      title={slim ? "Expand sidebar" : "Collapse sidebar"}
      onClick={(e) => {
        const next = !slim;
        setSlim(next);
        e.currentTarget.closest<HTMLElement>("[data-nav]")!.dataset.nav = next ? "slim" : "full";
        document.cookie = `${NAV_COOKIE}=${next ? "slim" : "full"}; path=/; max-age=31536000; samesite=lax`;
      }}
      className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/10 xl:flex"
    >
      <Menu size={22} strokeWidth={2.2} />
    </button>
  );
}
