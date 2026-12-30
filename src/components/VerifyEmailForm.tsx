"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { type FormState, resendSignupCode, verifySignup } from "@/app/actions/auth";
import { useNudge } from "@/components/saving";

export function VerifyEmailForm({ minutes }: { minutes: number }) {
  const [state, verify, verifying] = useActionState<FormState, FormData>(verifySignup, undefined);
  const [sent, resend, sending] = useActionState<FormState, FormData>(resendSignupCode, undefined);
  useNudge(verifying || sending);
  const [code, setCode] = useState("");
  return (
    <div className="space-y-4">
      <form action={verify} className="space-y-4" noValidate>
        <div>
          <label htmlFor="code" className="label">
            Code
          </label>
          <input
            id="code"
            name="code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="input text-center text-title font-semibold tracking-[0.4em]"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            required
          />
          <p className="hint">The code works for {minutes} minutes. If it doesn&apos;t arrive, check your spam folder.</p>
        </div>
        {state?.error && (
          <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger">
            {state.error}
          </p>
        )}
        <button type="submit" className="btn-primary min-h-12 w-full text-lead" disabled={verifying || code.length !== 6}>
          {verifying ? "Please wait…" : "Confirm email"}
        </button>
      </form>
      <form action={resend} className="text-center text-sm text-muted">
        {(sent?.error || sent?.ok) && (
          <p role="status" className={`mb-2 font-medium ${sent.error ? "text-danger" : "text-ink"}`}>
            {sent.error ?? sent.ok}
          </p>
        )}
        <button type="submit" disabled={sending} className="cursor-pointer font-semibold text-accent hover:underline disabled:opacity-50">
          {sending ? "Sending…" : "Send a new code"}
        </button>
        <span aria-hidden> · </span>
        <Link href="/signup" className="font-semibold text-accent hover:underline">
          Use another email
        </Link>
      </form>
    </div>
  );
}
