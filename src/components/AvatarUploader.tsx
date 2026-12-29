"use client";

import { Camera, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { removeAvatar, uploadAvatar } from "@/app/actions/avatar";
import { PhotoCropper } from "@/components/PhotoCropper";
import { useSaving } from "@/components/saving";

/** Profile photo with one upload button. A picked photo is cropped first (PhotoCropper), then saved. */
export function AvatarUploader({ src, initials, name }: { src: string | null; initials: string; name: string }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [picked, setPicked] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useSaving();
  const shown = preview ?? src;

  // Free the memory of local photos once they are no longer shown.
  useEffect(() => () => void (picked && URL.revokeObjectURL(picked)), [picked]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const pick = (file: File | undefined) => {
    if (input.current) input.current.value = ""; // so the same file can be picked again
    if (!file) return;
    setMsg(null);
    if (!file.type.startsWith("image/")) {
      setMsg({ ok: false, text: "Choose an image file (JPG, PNG or WebP)" });
      return;
    }
    setPicked(URL.createObjectURL(file));
  };

  const save = (photo: Blob) =>
    start(async () => {
      setMsg(null);
      const fd = new FormData();
      fd.append("photo", photo, "photo.jpg");
      try {
        const r = await uploadAvatar(fd);
        if (!r.ok) {
          setMsg({ ok: false, text: r.error });
          return;
        }
        setPreview(URL.createObjectURL(photo));
        setPicked(null);
        setMsg({ ok: true, text: r.message ?? "Saved" });
        router.refresh();
      } catch {
        setMsg({ ok: false, text: "Couldn't save. Check your connection." });
      }
    });

  const remove = () =>
    start(async () => {
      setMsg(null);
      const r = await removeAvatar();
      setPreview(null);
      setMsg(r.ok ? { ok: true, text: r.message ?? "Removed" } : { ok: false, text: r.error });
      router.refresh();
    });

  return (
    <div className="flex flex-col items-center">
      <div className="h-24 w-24 overflow-hidden rounded-full bg-accent ring-4 ring-surface shadow-[0_12px_24px_-14px_rgb(28_28_31/0.6)]">
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element -- private, same-origin photo (or a local preview)
          <img src={shown} alt={`${name}'s profile photo`} className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-h1 font-semibold text-accent-ink" aria-hidden>
            {initials || "?"}
          </span>
        )}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => pick(e.target.files?.[0])} />

      <div className="mt-2 flex items-center gap-2">
        <button type="button" onClick={() => input.current?.click()} disabled={pending} className="btn-secondary min-h-10 cursor-pointer px-3.5 py-1.5 text-ui">
          <Camera size={16} strokeWidth={2.4} aria-hidden /> {shown ? "Change photo" : "Upload photo"}
        </button>
        {shown && (
          <button type="button" onClick={remove} disabled={pending} className="inline-flex min-h-10 cursor-pointer items-center gap-1 px-2 text-caption font-semibold text-danger hover:underline">
            <Trash2 size={13} strokeWidth={2.4} aria-hidden /> Remove
          </button>
        )}
      </div>
      <p role="status" aria-live="polite" className={`min-h-4 text-caption ${msg?.ok === false ? "text-danger" : "text-success"}`}>
        {picked ? null : msg?.text}
      </p>
      {picked && <PhotoCropper url={picked} saving={pending} error={msg?.ok === false ? msg.text : null} onCancel={() => { setPicked(null); setMsg(null); }} onSave={save} />}
    </div>
  );
}
