"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteOwnFood } from "@/app/actions/foods";
import { useSaving } from "@/components/saving";

/** Edit and delete, on the page of a food or recipe the user added. `diary` = the day and meal being logged. */
export function OwnFoodActions({ id, name, diary }: { id: string; name: string; diary: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useSaving();
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <Link href={`/food/${id}/edit${diary}`} className="btn-secondary">
          Edit
        </Link>
        <button
          type="button"
          className="btn-secondary text-danger"
          disabled={pending}
          onClick={() => {
            if (!window.confirm(`Delete ${name}? Meals you already logged with it stay in your diary.`)) return;
            setError(null);
            start(async () => {
              const r = await deleteOwnFood(id).catch(() => ({ ok: false as const, error: "Couldn't reach the server. Try again." }));
              if (r.ok) router.replace(`/log${diary}`);
              else setError(r.error);
            });
          }}
        >
          {pending ? "Deleting…" : "Delete"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-small text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
