/** The square cut out of a photo: its centre in photo pixels, and how far in it is zoomed (1 = the largest square that fits). */
export type Crop = { x: number; y: number; zoom: number };
export type Size = { w: number; h: number };

export const MAX_ZOOM = 4;

/** Side of the square, in photo pixels. */
export const cropSide = (photo: Size, zoom: number) => Math.min(photo.w, photo.h) / zoom;

/** Keeps the zoom in range and the square inside the photo. */
export function clampCrop(photo: Size, c: Crop): Crop {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, c.zoom));
  const half = cropSide(photo, zoom) / 2;
  return { zoom, x: Math.min(photo.w - half, Math.max(half, c.x)), y: Math.min(photo.h - half, Math.max(half, c.y)) };
}
