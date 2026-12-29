import { describe, expect, it } from "vitest";
import { MAX_ZOOM, clampCrop, cropSide } from "./crop";

const photo = { w: 1200, h: 800 };

describe("photo crop", () => {
  it("starts from the largest square that fits", () => {
    expect(cropSide(photo, 1)).toBe(800);
    expect(cropSide(photo, 2)).toBe(400);
  });
  it("keeps the square inside the photo", () => {
    expect(clampCrop(photo, { x: -500, y: 9999, zoom: 1 })).toEqual({ x: 400, y: 400, zoom: 1 });
    expect(clampCrop(photo, { x: 9999, y: 0, zoom: 2 })).toEqual({ x: 1000, y: 200, zoom: 2 });
  });
  it("keeps the zoom in range", () => {
    expect(clampCrop(photo, { x: 600, y: 400, zoom: 0.2 }).zoom).toBe(1);
    expect(clampCrop(photo, { x: 600, y: 400, zoom: 50 }).zoom).toBe(MAX_ZOOM);
  });
});
