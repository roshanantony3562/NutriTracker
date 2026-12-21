"use client";

import { useEffect } from "react";

interface R {
  id: string;
  type: string;
  time: string;
  label: string | null;
  quietStart: string | null;
  quietEnd: string | null;
}

function inQuiet(now: string, start: string | null, end: string | null): boolean {
  if (!start || !end) return false;
  return start <= end ? now >= start && now < end : now >= start || now < end; // handles overnight windows
}

/**
 * Local reminders (FR-10/FR-12, MVP): fire a browser notification while the app is open.
 * Respects enabled/paused state (filtered server-side) and quiet periods.
 */
export function ReminderRunner({ reminders }: { reminders: R[] }) {
  useEffect(() => {
    if (!reminders.length || typeof Notification === "undefined" || Notification.permission !== "granted") return;
    const tick = () => {
      const d = new Date();
      const now = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
      const today = d.toDateString();
      for (const r of reminders) {
        const key = `nt-reminder-${r.id}`;
        if (r.time === now && localStorage.getItem(key) !== today && !inQuiet(now, r.quietStart, r.quietEnd)) {
          localStorage.setItem(key, today);
          const body = r.label || (r.type === "water" ? "A gentle water check-in" : "Time to log your meal?");
          try {
            new Notification("NutriTrack", { body });
          } catch {
            // Android Chrome forbids `new Notification()` outside a service worker; use one if registered.
            navigator.serviceWorker?.getRegistration().then((reg) => reg?.showNotification("NutriTrack", { body })).catch(() => {});
          }
        }
      }
    };
    tick();
    const t = setInterval(tick, 30_000);
    return () => clearInterval(t);
  }, [reminders]);
  return null;
}
