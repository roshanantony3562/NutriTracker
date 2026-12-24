"use client";

import { type TransitionStartFunction, useEffect, useState, useTransition } from "react";

/*
  Keeps saves from getting stuck on screen.

  After a server action, React sometimes suspends the page update and misses the signal that its data has
  arrived (seen with the React built into Next 15.5): the save is stored, but the button stays disabled until
  something else on the page redraws. While a save is pending, <SaveNudge> redraws itself (it shows nothing),
  which makes React look again. Use `useSaving` in place of `useTransition` for server actions, and
  `useNudge(pending)` next to `useActionState`.
*/
const EVERY_MS = 250;
let redraw: (() => void) | null = null;

/** Mounted once, in the root layout. */
export function SaveNudge() {
  const [, set] = useState(0);
  useEffect(() => {
    const mine = () => set((n) => n + 1);
    redraw = mine;
    return () => {
      if (redraw === mine) redraw = null;
    };
  }, []);
  return null;
}

export function useNudge(pending: boolean) {
  useEffect(() => {
    if (!pending) return;
    const id = window.setInterval(() => redraw?.(), EVERY_MS);
    return () => window.clearInterval(id);
  }, [pending]);
}

/** `useTransition` for server actions. */
export function useSaving(): [boolean, TransitionStartFunction] {
  const [pending, start] = useTransition();
  useNudge(pending);
  return [pending, start];
}
