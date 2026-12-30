"use client";

import { Eye, EyeOff, Lock, Mail, User } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { type FormState, login, signup } from "@/app/actions/auth";
import { useNudge } from "@/components/saving";

function Field({
  id,
  label,
  icon: I,
  children,
}: {
  id: string;
  label: React.ReactNode;
  icon: typeof Mail;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="relative">
        <I size={19} strokeWidth={2} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
        {children}
      </div>
    </div>
  );
}

export function AuthForm({ mode, next }: { mode: "login" | "signup"; next?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(mode === "login" ? login : signup, undefined);
  useNudge(pending);
  const [show, setShow] = useState(false);
  // Kept in state: React empties a form after its action runs, also when the action returns an error.
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  return (
    <form action={action} className="space-y-4" noValidate>
      {mode === "signup" && (
        <Field id="name" icon={User} label={<>Name <span className="font-normal text-muted">(optional)</span></>}>
          <input id="name" name="name" value={name} onChange={(e) => setName(e.target.value)} className="input pl-11" autoComplete="nickname" maxLength={60} placeholder="What should we call you?" />
        </Field>
      )}
      <Field id="email" icon={Mail} label="Email address">
        <input id="email" name="email" value={email} onChange={(e) => setEmail(e.target.value)} type="email" required className="input pl-11" autoComplete="email" placeholder="you@example.com" />
      </Field>
      {mode === "signup" && <p className="hint">We&apos;ll email you a code to confirm this address.</p>}
      <div>
        <Field id="password" icon={Lock} label="Password">
          <input
            id="password"
            name="password"
            type={show ? "text" : "password"}
            required
            minLength={mode === "signup" ? 8 : undefined}
            className="own-eye input px-11"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:bg-accent-soft hover:text-accent"
            aria-label={show ? "Hide password" : "Show password"}
            aria-pressed={show}
          >
            {show ? <EyeOff size={18} strokeWidth={2} /> : <Eye size={18} strokeWidth={2} />}
          </button>
        </Field>
        {mode === "signup" && <p className="hint">At least 8 characters.</p>}
      </div>
      {next && <input type="hidden" name="next" value={next} />}
      {state?.error && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger">
          {state.error}
        </p>
      )}
      <button type="submit" className="btn-primary min-h-12 w-full text-lead" disabled={pending}>
        {pending ? "Please wait…" : mode === "login" ? "Login" : "Continue"}
      </button>
      <p className="pt-1 text-center text-sm text-muted">
        {mode === "login" ? (
          <>
            Don&apos;t have an account?{" "}
            <Link href="/signup" className="font-semibold text-accent hover:underline">
              Sign Up
            </Link>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-accent hover:underline">
              Sign In
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
