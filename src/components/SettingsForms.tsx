"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { FormState } from "@/app/actions/auth";
import { deleteMyAccount, deleteMyLogs, deleteReminder, saveReminder } from "@/app/actions/profile";
import { useNudge, useSaving } from "@/components/saving";

interface Reminder {
  id: string;
  type: string;
  time: string;
  label: string | null;
  enabled: boolean;
  paused: boolean;
  quietStart: string | null;
  quietEnd: string | null;
}

function ReminderForm({ r }: { r?: Reminder }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveReminder, undefined);
  useNudge(pending);
  const [deleting, startDelete] = useSaving();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  return (
    <form action={action} className="space-y-2 rounded-lg border border-line p-3">
      {r && <input type="hidden" name="id" value={r.id} />}
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <label className="text-xs">
          Type
          <select name="type" defaultValue={r?.type ?? "water"} className="input mt-1 py-1.5">
            <option value="water">Water</option>
            <option value="meal">Meal</option>
          </select>
        </label>
        <label className="text-xs">
          Time
          <input name="time" type="time" required defaultValue={r?.time ?? "11:00"} className="input mt-1 py-1.5" />
        </label>
        <label className="col-span-2 text-xs">
          Label
          <input name="label" defaultValue={r?.label ?? ""} maxLength={60} className="input mt-1 py-1.5" placeholder="e.g. Water check" />
        </label>
        <label className="text-xs">
          Quiet from
          <input name="quietStart" type="time" defaultValue={r?.quietStart ?? "22:00"} className="input mt-1 py-1.5" />
        </label>
        <label className="text-xs">
          Quiet until
          <input name="quietEnd" type="time" defaultValue={r?.quietEnd ?? "07:00"} className="input mt-1 py-1.5" />
        </label>
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-1.5">
          <input type="checkbox" name="enabled" defaultChecked={r?.enabled ?? true} /> Enabled
        </label>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" name="paused" defaultChecked={r?.paused ?? false} /> Paused
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-primary py-1.5" disabled={pending}>
          {r ? "Save" : "Add reminder"}
        </button>
        {r && (
          <button
            type="button"
            className="btn-ghost text-xs text-danger"
            disabled={deleting}
            onClick={() =>
              startDelete(async () => {
                setDeleteError(null);
                try {
                  await deleteReminder(r.id);
                } catch {
                  setDeleteError("Couldn't delete. Check your connection.");
                }
              })
            }
          >
            {deleting ? "Deleting…" : "Delete"}
          </button>
        )}
        {deleteError && <span className="text-xs text-danger">{deleteError}</span>}
        {state?.error && <span className="text-xs text-danger">{state.error}</span>}
        {state?.ok && <span className="ok text-xs font-semibold text-accent">{state.ok}</span>}
      </div>
    </form>
  );
}

export function Reminders({ reminders }: { reminders: Reminder[] }) {
  const [perm, setPerm] = useState<string>("checking");
  useEffect(() => {
    setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
  }, []);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        Reminders are local browser notifications and only fire while Vital is open in a tab. They respect pause and quiet periods.
      </p>
      {perm === "default" && (
        <button type="button" className="btn-secondary" onClick={async () => setPerm(await Notification.requestPermission())}>
          Allow notifications in this browser
        </button>
      )}
      {perm === "denied" && <p className="note">Notifications are blocked in this browser&apos;s settings.</p>}
      {perm === "unsupported" && <p className="note">This browser doesn&apos;t support notifications.</p>}
      {reminders.map((r) => (
        <ReminderForm key={r.id} r={r} />
      ))}
      <details>
        <summary className="cursor-pointer text-sm text-accent">+ New reminder</summary>
        <div className="mt-2">
          <ReminderForm />
        </div>
      </details>
    </div>
  );
}

function ConfirmDelete({ action, label, description }: { action: (s: FormState, f: FormData) => Promise<FormState>; label: string; description: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, undefined);
  useNudge(pending);
  const inputId = `confirm-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <form action={formAction} className="space-y-2">
      <p className="text-sm text-muted">{description}</p>
      <div className="flex flex-wrap gap-2">
        <label className="sr-only" htmlFor={inputId}>
          Type DELETE to confirm
        </label>
        <input id={inputId} name="confirm" placeholder="Type DELETE" className="input w-40 flex-1 xs:flex-none" autoComplete="off" />
        <button className="btn-danger" disabled={pending}>
          {label}
        </button>
      </div>
      {state?.error && <p className="text-xs text-danger">{state.error}</p>}
      {state?.ok && <p className="ok text-xs font-semibold text-accent">{state.ok}</p>}
    </form>
  );
}

export function DataControls() {
  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-sm text-muted">Download everything stored about you (profile, goals, logs, workouts, past suggestions, custom foods) as JSON.</p>
        <a href="/api/export" className="btn-secondary">
          Export my data
        </a>
      </div>
      <ConfirmDelete action={deleteMyLogs} label="Delete all logs" description="Deletes all your meal, water and workout logs (and any saved meal suggestions). Your account and preferences stay." />
    </div>
  );
}

const HOLD_SECONDS = 3;

/** Deletes the account only after the button is held (mouse, touch, or Space/Enter) for the full time; letting go cancels. */
export function DeleteAccount() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(deleteMyAccount, undefined);
  useNudge(pending);
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [left, setLeft] = useState<number | null>(null); // seconds to go while held
  const [early, setEarly] = useState(false);
  useEffect(() => () => window.clearInterval(timer.current), []);

  const press = () => {
    if (pending || timer.current !== undefined) return;
    const end = Date.now() + HOLD_SECONDS * 1000;
    setEarly(false);
    setLeft(HOLD_SECONDS);
    timer.current = window.setInterval(() => {
      const ms = end - Date.now();
      if (ms > 0) return setLeft(Math.ceil(ms / 1000));
      window.clearInterval(timer.current);
      timer.current = undefined;
      setLeft(null);
      form.current?.requestSubmit();
    }, 100);
  };
  const release = () => {
    if (timer.current === undefined) return;
    window.clearInterval(timer.current);
    timer.current = undefined;
    setLeft(null);
    setEarly(true);
  };
  const holding = left !== null;

  return (
    <form ref={form} action={formAction} className="space-y-2">
      <input type="hidden" name="confirm" value="DELETE" />
      <p className="text-sm text-muted">Permanently deletes your account and all personal data. This cannot be undone.</p>
      <button
        type="button"
        disabled={pending}
        aria-describedby="hold-hint"
        onPointerDown={(e) => {
          if (e.button === 0 && e.isPrimary) press();
        }}
        onPointerUp={release}
        onPointerLeave={release}
        onPointerCancel={release}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.key !== " " && e.key !== "Enter") return;
          e.preventDefault();
          if (!e.repeat) press();
        }}
        onKeyUp={release}
        onBlur={release}
        className="btn-danger relative min-h-12 w-full touch-none select-none overflow-hidden [-webkit-touch-callout:none] sm:w-72"
      >
        <span
          aria-hidden
          className="absolute inset-0 origin-left bg-danger/25"
          style={{ transform: `scaleX(${holding || pending ? 1 : 0})`, transition: `transform ${holding ? HOLD_SECONDS : 0.2}s linear` }}
        />
        <span className="relative">{pending ? "Deleting…" : holding ? `Keep holding… ${left}` : "Hold to delete account"}</span>
      </button>
      <p id="hold-hint" className="text-small text-muted">
        Press and hold for {HOLD_SECONDS} seconds. Let go to cancel.
      </p>
      <p role="status" className="text-small font-medium text-ink empty:hidden">
        {early && !pending ? "You let go early, so nothing was deleted." : ""}
      </p>
      {state?.error && (
        <p role="alert" className="text-small text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}
