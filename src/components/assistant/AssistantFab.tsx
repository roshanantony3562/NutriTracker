"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { DropBot } from "@/components/assistant/AquaShell";

/** First nudge this long after a page opens, then again every NUDGE_EVERY; each stays up for NUDGE_FOR. */
const FIRST_NUDGE_MS = 4_000;
const NUDGE_EVERY_MS = 45_000;
const NUDGE_FOR_MS = 6_000;

/**
 * Floating assistant button, bottom right on every app page except the assistant itself.
 * Phones: sits above the bottom tab bar. Desktop: the page corner.
 * Just the water-drop bot from the chat screen, floating on its own (no backing circle).
 * Every so often it waves and pops a speech bubble: "Need help? Ask anything!"
 */
export function AssistantFab() {
  const path = usePathname();
  const hidden = path === "/assistant" || path.startsWith("/assistant/");
  const [nudge, setNudge] = useState(false);

  useEffect(() => {
    if (hidden) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const pop = () => {
      setNudge(true);
      timers.push(setTimeout(() => setNudge(false), NUDGE_FOR_MS));
    };
    timers.push(setTimeout(pop, FIRST_NUDGE_MS));
    const every = setInterval(pop, FIRST_NUDGE_MS + NUDGE_EVERY_MS);
    return () => {
      timers.forEach(clearTimeout);
      clearInterval(every);
      setNudge(false);
    };
  }, [hidden, path]);

  if (hidden) return null;

  return (
    <Link
      href="/assistant"
      aria-label="Ask the Vital Assistant"
      title="Ask the assistant"
      className="assistant-fab fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 flex h-16 w-16 items-center justify-center rounded-full transition duration-200 hover:-translate-y-0.5 active:scale-95 md:right-8 md:bottom-8"
    >
      {/* Speech bubble to the left of the drop, tail pointing at it. Decorative: the link label says the same. */}
      <span
        aria-hidden
        className={`assistant-fab-bubble absolute right-full top-1 mr-1.5 whitespace-nowrap rounded-2xl rounded-br-md px-3.5 py-2 text-ui font-semibold text-[#0f2547] ${
          nudge ? "is-shown" : ""
        }`}
      >
        Need help? Ask anything!
      </span>
      <span className="assistant-fab-bob flex items-center justify-center">
        <DropBot size={52} waving={nudge} />
      </span>
    </Link>
  );
}
