"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { leaveProgram, startProgram } from "@/app/actions/workout";
import { useSaving } from "@/components/saving";

/** Start, switch to or leave a program. Switching and leaving ask first: the week count starts again. */
export function ProgramButton({ slug, name, state }: { slug: string; name: string; state: "start" | "switch" | "current" }) {
  const router = useRouter();
  const [pending, start] = useSaving();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = () =>
    start(async () => {
      setError(null);
      try {
        const r = state === "current" ? await leaveProgram() : await startProgram(slug);
        if (!r.ok) return setError(r.error ?? "Something went wrong. Please try again.");
        setAsking(false);
        if (state !== "current") router.push("/workout");
      } catch {
        setError("Couldn't reach the server. Check your connection.");
      }
    });

  return (
    <div>
      {asking ? (
        <div role="group" aria-label={state === "current" ? `Leave ${name}?` : `Switch to ${name}?`}>
          <p className="mb-2 text-small leading-snug text-ink">
            {state === "current" ? "Leave this program and go back to your automatic plan?" : `Switch to ${name}? It starts at week 1 and replaces your current program.`} Days you&apos;ve started are kept.
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={run} disabled={pending} className="btn-primary min-h-11 flex-1">
              {pending ? "Saving…" : state === "current" ? "Leave" : "Switch"}
            </button>
            <button type="button" onClick={() => setAsking(false)} disabled={pending} className="btn-secondary min-h-11 flex-1">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={state === "start" ? run : () => setAsking(true)} disabled={pending} aria-label={state === "current" ? `Leave ${name}` : `Start ${name}`} className={`${state === "current" ? "btn-secondary" : "btn-primary"} min-h-11 w-full`}>
          {pending ? "Building your plan…" : state === "current" ? "Leave program" : "Start program"}
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-small text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
