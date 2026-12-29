"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MAX_ZOOM, type Crop, type Size, clampCrop, cropSide } from "@/lib/crop";

/**
 * Pop-up for choosing which part of a photo to use: drag to move, slider, pinch or mouse wheel to zoom, arrow keys too.
 * Hands back a square JPEG of at most 512 px. The server still decodes and re-encodes it.
 */
export function PhotoCropper({ url, saving, error, onCancel, onSave }: { url: string; saving: boolean; error: string | null; onCancel: () => void; onSave: (photo: Blob) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const [photo, setPhoto] = useState<Size | null>(null);
  const [crop, setCrop] = useState<Crop>({ x: 0, y: 0, zoom: 1 });
  const [bad, setBad] = useState<string | null>(null);

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  /** Moves the photo by screen pixels and multiplies the zoom. */
  const change = (dx: number, dy: number, by = 1) => {
    if (!photo || saving) return;
    const box = frame.current?.clientWidth || 1;
    setCrop((c) => {
      const perPx = cropSide(photo, c.zoom) / box;
      return clampCrop(photo, { x: c.x - dx * perPx, y: c.y - dy * perPx, zoom: c.zoom * by });
    });
  };

  // Added by hand: React's own wheel listener can't stop the page from scrolling.
  const wheel = useRef(change);
  useEffect(() => {
    wheel.current = change;
  });
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      wheel.current(0, 0, Math.exp(-e.deltaY * 0.0015));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const move = (e: React.PointerEvent) => {
    const all = fingers.current;
    const was = all.get(e.pointerId);
    if (!was) return;
    const now = { x: e.clientX, y: e.clientY };
    const other = [...all].find(([id]) => id !== e.pointerId)?.[1];
    all.set(e.pointerId, now);
    if (other) {
      const before = Math.hypot(was.x - other.x, was.y - other.y);
      const after = Math.hypot(now.x - other.x, now.y - other.y);
      change((now.x - was.x) / 2, (now.y - was.y) / 2, before > 0 ? after / before : 1);
    } else change(now.x - was.x, now.y - was.y);
  };
  const lift = (e: React.PointerEvent) => fingers.current.delete(e.pointerId);

  const keys = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: [12, 0], ArrowRight: [-12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] }[e.key];
    if (!step) return;
    e.preventDefault();
    change(step[0], step[1]);
  };

  const save = async () => {
    if (!photo || !img.current) return;
    const side = cropSide(photo, crop.zoom);
    const out = Math.max(1, Math.min(512, Math.round(side)));
    const canvas = document.createElement("canvas");
    canvas.width = out;
    canvas.height = out;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, out, out);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img.current, crop.x - side / 2, crop.y - side / 2, side, side, 0, 0, out, out);
    }
    const blob = ctx && (await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.92)));
    if (blob) onSave(blob);
    else setBad("The photo couldn't be cropped. Try another one.");
  };

  const side = photo ? cropSide(photo, crop.zoom) : 1;
  const problem = bad ?? error;
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) onCancel();
      }}
      aria-labelledby="crop-title"
      className="m-0 mt-auto max-h-[96dvh] w-full max-w-none overflow-y-auto rounded-t-[28px] bg-[#fbf8f4] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-left text-ink shadow-2xl backdrop:bg-[#121214]/55 backdrop:backdrop-blur-[2px] sm:m-auto sm:max-w-sm sm:rounded-[28px] sm:pb-5"
    >
      <h2 id="crop-title" className="text-heading font-bold leading-tight">
        Crop photo
      </h2>
      <p id="crop-help" className="mt-1 text-small text-muted">
        Drag the photo to move it. The part inside the circle is used.
      </p>

      <div
        ref={frame}
        tabIndex={0}
        role="group"
        aria-label="Photo position. Use the arrow keys to move it."
        aria-describedby="crop-help"
        onKeyDown={keys}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }}
        onPointerMove={move}
        onPointerUp={lift}
        onPointerCancel={lift}
        className="relative mx-auto mt-4 aspect-square w-full max-w-[min(20rem,50dvh)] cursor-grab touch-none select-none overflow-hidden rounded-2xl bg-line active:cursor-grabbing"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a file on this device, not yet uploaded */}
        <img
          ref={img}
          src={url}
          alt=""
          draggable={false}
          onLoad={(e) => {
            const p = { w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight };
            setPhoto(p);
            setCrop({ x: p.w / 2, y: p.h / 2, zoom: 1 });
          }}
          onError={() => setBad("That file couldn't be read as a photo. Try a JPG, PNG or WebP image.")}
          className="pointer-events-none absolute max-w-none"
          style={
            photo
              ? { width: `${(photo.w / side) * 100}%`, height: `${(photo.h / side) * 100}%`, left: `${(0.5 - crop.x / side) * 100}%`, top: `${(0.5 - crop.y / side) * 100}%` }
              : { opacity: 0 }
          }
        />
        <span className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_rgb(18_18_20/0.5)] ring-2 ring-inset ring-white" aria-hidden />
      </div>

      <label className="mt-4 flex items-center gap-3 text-ui font-semibold">
        Zoom
        <input type="range" min={1} max={MAX_ZOOM} step={0.01} value={crop.zoom} disabled={!photo || saving} onChange={(e) => change(0, 0, Number(e.target.value) / crop.zoom)} className="h-11 min-w-0 flex-1 cursor-pointer accent-[var(--accent)]" />
      </label>

      {problem && (
        <p role="alert" className="mt-1 text-small text-danger">
          {problem}
        </p>
      )}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <button type="button" onClick={onCancel} disabled={saving} className="btn-secondary cursor-pointer">
          Cancel
        </button>
        <button type="button" onClick={save} disabled={!photo || saving} className="btn-primary cursor-pointer">
          {saving && <LoaderCircle size={18} className="animate-spin" aria-hidden />}
          {saving ? "Saving" : "Save photo"}
        </button>
      </div>
    </dialog>
  );
}
