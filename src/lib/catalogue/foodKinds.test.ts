import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { config } from "@/middleware";
import { foodKind, foodKindPhoto, PHOTO_KINDS } from "./foodKinds";

const DIR = path.join(process.cwd(), "public", "food", "kinds");
const file = (url: string) => path.join(process.cwd(), "public", url);

describe("food photos", () => {
  it("every kind of food has a photo file", () => {
    const missing = PHOTO_KINDS.filter((k) => !existsSync(file(k.photo))).map((k) => k.kind);
    expect(missing).toEqual([]);
    expect(PHOTO_KINDS.length).toBeGreaterThan(400);
  });

  it("the sign-in guard lets the photo files through, and only those", () => {
    const guarded = new RegExp(`^${config.matcher[0]}$`);
    expect(PHOTO_KINDS.filter((k) => guarded.test(k.photo))).toEqual([]);
    for (const url of ["/food/kinds", "/food/abc123", "/food/abc.webp", "/food/kinds/a/b.webp", "/food/kinds/sources.json", "/dashboard"]) expect(guarded.test(url), url).toBe(true);
  });

  it("every photo has a recorded source that needs no credit", () => {
    const sources = JSON.parse(readFileSync(path.join(DIR, "sources.json"), "utf8")) as Record<string, { licence: string; page: string }>;
    const files = readdirSync(DIR).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5)).sort();
    expect(Object.keys(sources).sort()).toEqual(files);
    for (const s of Object.values(sources)) {
      expect(s.licence).toMatch(/^(cc0|public domain|pd|pdm|no restrictions)/i);
      expect(s.page).toMatch(/^https?:\/\//);
    }
  });

  it.each([
    ["Idli", "breakfast_dish", "idli"],
    ["Beef, chuck, arm pot roast, raw", "meat_poultry", "beef-raw"],
    ["Chicken, broilers or fryers, meat and skin and giblets and neck, raw", "meat_poultry", "chicken-raw"],
    ["Oatmeal, made with milk", "grain_cereal", "cereal-hot"],
    ["Peanut butter and jelly sandwich", "mixed_dish", "sandwich-pbj"],
    ["Beans, kidney, red, raw", "legume", "beans"],
    ["Jellyfish, dried, salted", "seafood", "seaweed"],
  ])("%s", (name, category, kind) => expect(foodKind(name, category)).toBe(kind));

  it("ignores case, spacing and accents in the name", () => {
    expect(foodKind("  MASALA   Dosa ", null)).toBe(foodKind("Masala dosa", null));
  });

  it("gives no photo when neither the name nor the food group says what it is", () => {
    expect(foodKindPhoto("Zzyzx", undefined)).toBeUndefined();
    expect(foodKindPhoto("Zzyzx", "constructor")).toBeUndefined();
  });
});
