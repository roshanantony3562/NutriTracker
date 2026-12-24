"use client";

import { useState } from "react";
import { reportFood } from "@/app/actions/foods";
import { useSaving } from "@/components/saving";

export function ReportFood({ foodId }: { foodId: string }) {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useSaving();
  if (!open)
    return (
      <button type="button" className="btn-ghost text-xs" onClick={() => setOpen(true)}>
        Report incorrect information
      </button>
    );
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await reportFood({ foodId, message: msg });
          setResult(r.ok ? { ok: true, text: r.message ?? "Reported" } : { ok: false, text: r.error });
          if (r.ok) setMsg("");
        });
      }}
    >
      <label htmlFor="report" className="label">
        What looks wrong?
      </label>
      <textarea id="report" rows={3} className="input" value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={500} placeholder="e.g. protein per idli seems too high" />
      <div className="flex gap-2">
        <button className="btn-primary" disabled={pending || msg.trim().length < 5}>
          Send report
        </button>
        <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
      {result && <p className={`text-xs ${result.ok ? "text-accent" : "text-danger"}`}>{result.text}</p>}
    </form>
  );
}
