"use client";

import { Camera, LoaderCircle, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { removeAvatar, uploadAvatar } from "@/app/actions/avatar";
import { MAX_PHOTO_BYTES, MAX_PHOTO_MB } from "@/lib/limits";
import { useSaving } from "@/components/saving";

/**
 * Shrink a picked photo in the browser before upload (big phone photos are several MB).
 * The server still decodes and re-encodes whatever arrives. Falls back to the original file
 * when the browser can't decode it.
 */
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const side = Math.min(bmp.width, bmp.height);
    const out = Math.min(512, side);
    const canvas = document.createElement("canvas");
    canvas.width = out;
    canvas.height = out;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, out, out);
    ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, out, out);
    bmp.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9));
    return blob ?? file;
  } catch {
    return file;
  }
}

export function AvatarUploader({ src, initials, name }: { src: string | null; initials: string; name: string }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [preview, setPreview] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useSaving();
  const shown = preview ?? src;

  const pick = (file: File | undefined) => {
    if (!file) return;
    setMsg(null);
    if (!file.type.startsWith("image/")) {
      setMsg({ ok: false, text: "Choose an image file (JPG, PNG or WebP)" });
      return;
    }
    start(async () => {
      const blob = await shrink(file);
      if (blob.size > MAX_PHOTO_BYTES) {
        setMsg({ ok: false, text: `That photo is too large. Choose one under ${MAX_PHOTO_MB} MB` });
        return;
      }
      const local = URL.createObjectURL(blob);
      setPreview(local);
      const fd = new FormData();
      fd.append("photo", blob, "photo.jpg");
      const r = await uploadAvatar(fd);
      if (r.ok) {
        setMsg({ ok: true, text: r.message ?? "Saved" });
        router.refresh();
      } else {
        setPreview(null);
        setMsg({ ok: false, text: r.error });
      }
      if (input.current) input.current.value = "";
    });
  };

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
      <div className="relative">
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={pending}
          className="group relative block h-24 w-24 overflow-hidden rounded-full bg-accent ring-4 ring-surface shadow-[0_12px_24px_-14px_rgb(41_35_49/0.6)] focus-visible:outline-none focus-visible:ring-accent"
          aria-label={shown ? "Change profile photo" : "Add a profile photo"}
        >
          {shown ? (
            // eslint-disable-next-line @next/next/no-img-element -- private, same-origin photo (or a local preview)
            <img src={shown} alt={`${name}'s profile photo`} className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-h1 font-semibold text-accent-ink">{initials || "?"}</span>
          )}
          <span className="absolute inset-0 flex items-center justify-center bg-[#1d1424]/45 text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden>
            <Camera size={24} strokeWidth={2.2} />
          </span>
          {pending && (
            <span className="absolute inset-0 flex items-center justify-center bg-[#1d1424]/55 text-white" aria-hidden>
              <LoaderCircle size={26} className="animate-spin" />
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={pending}
          className="absolute -bottom-0.5 -right-0.5 flex h-9 w-9 items-center justify-center rounded-full bg-cta text-white ring-4 ring-surface transition hover:brightness-110 active:scale-95"
          aria-label={shown ? "Upload a new profile photo" : "Upload a profile photo"}
        >
          <Camera size={16} strokeWidth={2.4} aria-hidden />
        </button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => pick(e.target.files?.[0])} />
      </div>

      <div className="mt-2 flex items-center gap-3 text-caption font-semibold">
        <button type="button" onClick={() => input.current?.click()} disabled={pending} className="text-accent hover:underline">
          {shown ? "Change photo" : "Upload photo"}
        </button>
        {shown && (
          <button type="button" onClick={remove} disabled={pending} className="inline-flex items-center gap-1 text-danger hover:underline">
            <Trash2 size={13} strokeWidth={2.4} aria-hidden /> Remove
          </button>
        )}
      </div>
      <p role="status" aria-live="polite" className={`min-h-4 text-caption ${msg?.ok === false ? "text-danger" : "text-success"}`}>
        {msg?.text}
      </p>
    </div>
  );
}
