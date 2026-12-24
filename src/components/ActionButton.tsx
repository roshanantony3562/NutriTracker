"use client";

import { useState } from "react";
import { useSaving } from "@/components/saving";

type Result = { ok: boolean; error?: string; message?: string } | void;

/** Button that runs a (pre-bound) server action and reports pending / error state. */
export function ActionButton({
  action,
  children,
  className = "btn-secondary",
  confirm,
  pendingLabel,
  ariaLabel,
}: {
  action: () => Promise<Result>;
  children: React.ReactNode;
  className?: string;
  confirm?: string;
  pendingLabel?: string;
  ariaLabel?: string;
}) {
  const [pending, start] = useSaving();
  const [msg, setMsg] = useState<{ error: boolean; text: string } | null>(null);
  return (
    <span className={`${className.includes("w-full") ? "flex w-full" : "inline-flex"} flex-col`}>
      <button
        type="button"
        className={className}
        disabled={pending}
        aria-label={ariaLabel}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          setMsg(null);
          start(async () => {
            try {
              const r = await action();
              if (r && !r.ok) setMsg({ error: true, text: r.error ?? "Something went wrong" });
              else if (r && r.message) setMsg({ error: false, text: r.message });
            } catch {
              setMsg({ error: true, text: "Couldn't reach the server. Check your connection." });
            }
          });
        }}
      >
        {pending ? (pendingLabel ?? "Working…") : children}
      </button>
      {msg && (
        <span role={msg.error ? "alert" : "status"} className={`mt-1 text-xs ${msg.error ? "text-danger" : "text-accent"}`}>
          {msg.text}
        </span>
      )}
    </span>
  );
}
