"use server";

import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { sniffImage } from "@/lib/image";
import { MAX_PHOTO_BYTES, MAX_PHOTO_MB } from "@/lib/limits";

const SIZE = 256;

type Result = { ok: true; message?: string } | { ok: false; error: string };

/**
 * Save the signed-in user's profile photo. Whatever arrives is decoded and re-encoded here
 * (square crop, 256 px JPEG), so only a real image is stored and camera metadata such as
 * GPS location is dropped.
 */
export async function uploadAvatar(formData: FormData): Promise<Result> {
  const user = await requireUser();
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a photo first" };
  if (file.size > MAX_PHOTO_BYTES) return { ok: false, error: `That photo is too large. Choose one under ${MAX_PHOTO_MB} MB` };
  const input = Buffer.from(await file.arrayBuffer());
  // Checked by content: the browser's type can be faked, and SVG (which sharp would render) is a document, not a photo.
  if (!sniffImage(input)) return { ok: false, error: "Choose an image file (JPG, PNG or WebP)" };

  let data: Buffer;
  try {
    data = await sharp(input, { limitInputPixels: 50_000_000 })
      .rotate() // respect the camera's orientation before metadata is dropped
      .resize(SIZE, SIZE, { fit: "cover", position: "attention" })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 84, mozjpeg: true })
      .toBuffer();
  } catch {
    return { ok: false, error: "That file couldn't be read as a photo. Try a JPG, PNG or WebP image" };
  }

  // Bytes are copied into a fresh Uint8Array so Prisma gets a plain array buffer.
  const bytes = new Uint8Array(data);
  await prisma.userAvatar.upsert({ where: { userId: user.id }, update: { data: bytes }, create: { userId: user.id, data: bytes } });
  revalidatePath("/", "layout");
  return { ok: true, message: "Profile photo updated" };
}

export async function removeAvatar(): Promise<Result> {
  const user = await requireUser();
  await prisma.userAvatar.deleteMany({ where: { userId: user.id } });
  revalidatePath("/", "layout");
  return { ok: true, message: "Profile photo removed" };
}
