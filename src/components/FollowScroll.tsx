"use client";

import { useEffect, useRef } from "react";

const EDGE = 24;

/**
 * The shorter column of a two-column page, on laptops and up: it stays in view while the longer one scrolls, so there
 * is no blank side. A column taller than the screen scrolls until its end shows, then stays, whatever the screen height.
 * Below lg it is a plain block. (No parent may clip its overflow, or sticky stops working.)
 */
export function FollowScroll({ className = "", children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const place = () => el.style.setProperty("--follow-top", `${Math.min(EDGE, window.innerHeight - el.offsetHeight - EDGE)}px`);
    const seen = new ResizeObserver(place);
    seen.observe(el);
    window.addEventListener("resize", place);
    return () => {
      seen.disconnect();
      window.removeEventListener("resize", place);
    };
  }, []);
  return (
    <div ref={ref} className={`lg:sticky lg:top-[var(--follow-top,1.5rem)] lg:self-start ${className}`}>
      {children}
    </div>
  );
}
