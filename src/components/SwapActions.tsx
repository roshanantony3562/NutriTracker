"use client";

import { CalendarPlus, Check, ThumbsDown } from "lucide-react";
import { useState, useTransition } from "react";
import { acceptSuggestion, logSuggestionNow, rejectSuggestion } from "@/app/actions/suggestions";

const REASONS = ["Don't feel like it", "Takes too long", "Not available", "Don't like it", "Had it recently"];

/**
 * Actions for one suggested option:
 *  - Log This Meal     → adds it to the meal log now (logSuggestionNow)
 *  - Add to Meal Plan  → keeps it as planned; log it later from Home (acceptSuggestion)
 *  - Not for me        → records the reason and re-ranks (rejectSuggestion)
 */
export function SwapActions({ id, name, compact = false }: { id: string; name: string; compact?: boolean }) {
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<"log" | "plan" | "reject" | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState(REASONS[0]);
  const [error, setError] = useState<string | null>(null);

  const run = (which: "log" | "plan" | "reject", fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      setBusy(which);
      try {
        const r = await fn();
        if (!r.ok) setError(r.error ?? "Something went wrong");
      } catch {
        setError("Couldn't reach the server. Check your connection.");
      } finally {
        setBusy(null);
      }
    });

  return (
    <div className="space-y-2">
      {!rejecting ? (
        <div className={`grid gap-2 ${compact ? "grid-cols-[1fr_1fr_auto]" : "grid-cols-2 sm:grid-cols-[1fr_1fr_auto]"}`}>
          <button type="button" className="btn-primary min-h-11 px-3" disabled={pending} onClick={() => run("log", () => logSuggestionNow(id))}>
            <Check size={17} strokeWidth={2.6} />
            {busy === "log" ? "Logging…" : "Log This Meal"}
          </button>
          <button type="button" className="btn-secondary min-h-11 px-3" disabled={pending} onClick={() => run("plan", () => acceptSuggestion(id))}>
            <CalendarPlus size={17} strokeWidth={2.2} />
            {busy === "plan" ? "Saving…" : "Add to Meal Plan"}
          </button>
          <button
            type="button"
            className={`btn-ghost min-h-11 px-3 text-muted ${compact ? "" : "col-span-2 sm:col-span-1"}`}
            disabled={pending}
            onClick={() => setRejecting(true)}
            aria-label={`Not for me: ${name}`}
          >
            <ThumbsDown size={16} strokeWidth={2.2} /> {compact ? <span className="sr-only">Not for me</span> : "Not for me"}
          </button>
        </div>
      ) : (
        <div className="aside space-y-2">
          <label htmlFor={`reason-${id}`} className="label text-xs">
            Why not? (optional, helps future ranking)
          </label>
          <select id={`reason-${id}`} className="input py-1.5" value={reason} onChange={(e) => setReason(e.target.value)}>
            {REASONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <div className="flex gap-2">
            <button type="button" className="btn-primary flex-1" disabled={pending} onClick={() => run("reject", () => rejectSuggestion({ id, reason }))}>
              {busy === "reject" ? "Re-ranking…" : "Skip & re-rank"}
            </button>
            <button type="button" className="btn-secondary" onClick={() => setRejecting(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
