import { describe, expect, it } from "vitest";
import { indianNamesFor } from "./indian-names";

describe("Indian search names", () => {
  it.each([
    ["Wheat flour, white, all-purpose, enriched, bleached", "Maida"],
    ["Gourd, white-flowered (calabash), raw", "Lauki"],
    ["Lentils, pink or red, raw", "Masoor dal"],
    ["Okra, raw", "Vendakka"],
    ["Fish, mackerel, king, raw", "Neymeen"],
    ["Fish, mackerel, Atlantic, raw", "Ayala"],
    ["Game meat, goat, raw", "Mutton"],
    ["Biryani with chicken", "Biriyani"],
  ])("%s is also called %s", (food, name) => expect(indianNamesFor(food)).toContain(name));

  it.each([
    "Gooseberries, raw", // not amla
    "Millet, raw", // not bajra or ragi
    "Fish, carp, raw", // not rohu
    "Sugar, brown", // not jaggery
    "Eggplant parmesan casserole, regular",
    "Potato chips, plain",
    "Mango nectar",
    "Horseradish, prepared",
    "Crustaceans, shrimp, mixed species, imitation, made from surimi",
    "Pumpkin, flowers, raw",
  ])("%s gets no Indian name", (food) => expect(indianNamesFor(food)).toEqual([]));

  it("keeps the two mackerels apart", () => {
    expect(indianNamesFor("Fish, mackerel, king, raw")).not.toContain("Ayala");
    expect(indianNamesFor("Fish, mackerel, Atlantic, raw")).not.toContain("Neymeen");
  });

  it("doesn't repeat a name the food already has, or list one twice", () => {
    expect(indianNamesFor("Chickpea flour (besan)")).not.toContain("Besan");
    const names = indianNamesFor("Spinach, raw");
    expect(new Set(names).size).toBe(names.length);
  });
});
