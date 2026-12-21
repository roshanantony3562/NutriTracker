"use client";

import { CircleAlert } from "lucide-react";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="card mx-auto mt-10 max-w-md p-8 text-center">
      <span className="well h-14 w-14 bg-danger-soft text-danger">
        <CircleAlert size={28} strokeWidth={2} />
      </span>
      <h1 className="mt-4 text-heading font-semibold">This page didn&apos;t load</h1>
      <p className="mt-1 text-sm text-muted">Your saved data is safe. If you&apos;re offline, reconnect and try again.</p>
      <button type="button" className="btn-primary mt-5" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
