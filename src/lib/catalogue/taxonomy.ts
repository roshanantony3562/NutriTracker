/**
 * Food taxonomy shared by the catalogue importers, search and the Log Food browser.
 *
 * - `Food.category` is the FOOD GROUP (what it is): fruit, seafood, curry, …
 * - `Food.region`   is the CUISINE (where it is from): kerala, italian, …
 *
 * The 22 browse groups the user can pick from map onto one of those two columns.
 * Everything here is deterministic and unit-tested.
 */

export type BrowseKind = "cuisine" | "group";

export interface BrowseGroup {
  key: string;
  label: string;
  kind: BrowseKind;
  /** Values of `Food.region` (cuisine) or `Food.category` (group) this browse key covers. */
  values: string[];
}

export const BROWSE_GROUPS: BrowseGroup[] = [
  // Cuisines
  { key: "indian", label: "Indian", kind: "cuisine", values: ["indian", "kerala", "south_indian", "north_indian"] },
  { key: "kerala", label: "Kerala", kind: "cuisine", values: ["kerala"] },
  { key: "south_indian", label: "South Indian", kind: "cuisine", values: ["south_indian", "kerala"] },
  { key: "north_indian", label: "North Indian", kind: "cuisine", values: ["north_indian"] },
  { key: "chinese", label: "Chinese", kind: "cuisine", values: ["chinese"] },
  { key: "japanese", label: "Japanese", kind: "cuisine", values: ["japanese"] },
  { key: "korean", label: "Korean", kind: "cuisine", values: ["korean"] },
  { key: "italian", label: "Italian", kind: "cuisine", values: ["italian"] },
  { key: "mexican", label: "Mexican", kind: "cuisine", values: ["mexican"] },
  { key: "american", label: "American", kind: "cuisine", values: ["american"] },
  { key: "middle_eastern", label: "Middle Eastern", kind: "cuisine", values: ["middle_eastern"] },
  { key: "european", label: "European", kind: "cuisine", values: ["european"] },
  // Food groups
  { key: "fruits", label: "Fruits", kind: "group", values: ["fruit"] },
  { key: "vegetables", label: "Vegetables", kind: "group", values: ["vegetable", "side"] },
  { key: "meat_poultry", label: "Meat & poultry", kind: "group", values: ["meat_poultry"] },
  { key: "seafood", label: "Seafood", kind: "group", values: ["seafood"] },
  { key: "dairy", label: "Dairy & eggs", kind: "group", values: ["dairy_egg"] },
  { key: "grains", label: "Grains & cereals", kind: "group", values: ["grain_cereal", "rice_grain", "bread", "breakfast_dish"] },
  { key: "nuts_seeds", label: "Nuts & seeds", kind: "group", values: ["nuts_seeds"] },
  { key: "beverages", label: "Beverages", kind: "group", values: ["beverage"] },
  { key: "snacks_desserts", label: "Snacks & desserts", kind: "group", values: ["snack", "snack_dessert"] },
  { key: "fast_food", label: "Fast food", kind: "group", values: ["fast_food"] },
];

export const BROWSE_BY_KEY: Record<string, BrowseGroup> = Object.fromEntries(BROWSE_GROUPS.map((g) => [g.key, g]));

/** Human label for a `Food.category` value. */
export const CATEGORY_LABEL: Record<string, string> = {
  breakfast_dish: "Breakfast",
  rice_grain: "Rice & grains",
  grain_cereal: "Grains & cereals",
  bread: "Breads",
  curry: "Curries",
  side: "Sides",
  vegetable: "Vegetables",
  legume: "Beans & lentils",
  dairy_egg: "Dairy & eggs",
  meat_poultry: "Meat & poultry",
  seafood: "Seafood",
  beverage: "Drinks",
  fruit: "Fruits",
  nuts_seeds: "Nuts & seeds",
  snack: "Snacks",
  snack_dessert: "Snacks & desserts",
  fast_food: "Fast food",
  mixed_dish: "Mixed dishes",
  soup_sauce: "Soups & sauces",
  ingredient: "Ingredients",
  recipe: "Recipes",
  packaged: "Packaged",
};
export const categoryLabel = (c: string) => CATEGORY_LABEL[c] ?? c.replace(/_/g, " ");

export const CUISINE_LABEL: Record<string, string> = Object.fromEntries(
  BROWSE_GROUPS.filter((g) => g.kind === "cuisine" && g.values.length === 1).map((g) => [g.values[0], g.label]),
);

/* ------------------------------------------------------------------ */
/* Cuisine inference from a food name (used for imported dishes).       */
/* ------------------------------------------------------------------ */

const CUISINE_WORDS: [cuisine: string, words: string[]][] = [
  ["korean", ["kimchi", "bibimbap", "bulgogi", "korean", "japchae", "tteok", "gochujang"]],
  ["japanese", ["sushi", "teriyaki", "miso", "tempura", "udon", "soba", "sashimi", "edamame", "yakitori", "tonkatsu", "japanese", "wasabi", "nori", "onigiri", "gyoza"]],
  ["chinese", ["chow mein", "lo mein", "fried rice", "egg roll", "spring roll", "wonton", "kung pao", "sweet and sour", "general tso", "chop suey", "dim sum", "szechuan", "sichuan", "moo shu", "egg foo young", "orange chicken", "chinese", "hoisin", "bok choy", "mapo"]],
  ["indian", ["biryani", "biriyani", "dal ", "dhal", "naan", "samosa", "tikka", "masala", "paneer", "chapati", "roti", "pakora", "korma", "vindaloo", "tandoori", "raita", "lassi", "chutney", "idli", "dosa", "indian", "curry", "kheer", "halwa", "pulao", "khichdi", "upma", "vada", "rasam", "sambar"]],
  ["italian", ["pizza", "lasagna", "lasagne", "spaghetti", "ravioli", "risotto", "fettuccine", "alfredo", "gnocchi", "tortellini", "manicotti", "cannoli", "tiramisu", "pesto", "marinara", "parmigiana", "parmesan", "carbonara", "ziti", "minestrone", "focaccia", "calzone", "biscotti", "italian", "linguine", "penne", "prosciutto", "mozzarella", "stromboli", "bruschetta"]],
  ["mexican", ["taco", "burrito", "enchilada", "quesadilla", "tamale", "nachos", "fajita", "chimichanga", "tostada", "salsa", "guacamole", "refried", "tortilla", "menudo", "pozole", "churro", "mole ", "empanada", "mexican", "chile relleno", "carnitas", "taquito", "elote", "horchata"]],
  ["middle_eastern", ["hummus", "falafel", "tabbouleh", "baba ghanoush", "shawarma", "kebab", "kabob", "gyro", "pita", "baklava", "couscous", "tahini", "middle eastern", "lebanese", "dolma", "halva", "labneh", "kibbeh"]],
  ["european", ["croissant", "crepe", "quiche", "schnitzel", "goulash", "pierogi", "strudel", "paella", "gazpacho", "moussaka", "bratwurst", "sauerkraut", "fondue", "ratatouille", "borscht", "kielbasa", "french toast", "spanakopita", "greek", "german", "french", "spanish", "polish", "swedish", "scotch", "shepherd's pie", "fish and chips", "bangers"]],
  ["american", ["hamburger", "cheeseburger", "hot dog", "frankfurter", "macaroni and cheese", "mac and cheese", "pancake", "waffle", "biscuit", "cornbread", "barbecue", "bbq", "buffalo", "fried chicken", "meatloaf", "grits", "brownie", "doughnut", "donut", "bagel", "sloppy joe", "coleslaw", "clam chowder", "pot pie", "corn dog", "hush pupp", "s'more", "peanut butter and jelly", "chicken nugget", "chicken tender", "french fries", "tater tot", "american"]],
];

/** Infer a cuisine from a dish name. Returns null when nothing matches (shown as "general"). */
export function inferCuisine(name: string): string | null {
  const n = ` ${name.toLowerCase()} `;
  // "Restaurant, Chinese, …" style names carry the cuisine explicitly.
  const rest = /restaurant, (chinese|italian|mexican|japanese|korean|greek|indian|thai|vietnamese|family style|latino)/.exec(n);
  if (rest) {
    const m: Record<string, string> = { chinese: "chinese", italian: "italian", mexican: "mexican", japanese: "japanese", korean: "korean", greek: "european", indian: "indian", latino: "mexican", "family style": "american" };
    if (m[rest[1]]) return m[rest[1]];
  }
  for (const [cuisine, words] of CUISINE_WORDS) {
    // Whole words (plural allowed): "taco" hits "tacos" but "roti" does not hit "rotini".
    if (words.some((w) => new RegExp(`(^|[^a-z])${esc(w.trim())}(s|es)?([^a-z]|$)`).test(n))) return cuisine;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Diet inference (conservative).                                       */
/* ------------------------------------------------------------------ */

/** "unknown" is stored when the name alone can't settle it; the engine treats it as non-vegetarian. */
export type InferredDiet = "vegan" | "vegetarian" | "eggetarian" | "non_vegetarian" | "unknown";

const MEAT_WORDS = [
  "beef", "pork", "chicken", "turkey", "lamb", "mutton", "goat", "veal", "venison", "duck", "goose", "ham", "bacon", "sausage", "salami",
  "pepperoni", "bologna", "frankfurter", "hot dog", "meat", "fish", "tuna", "salmon", "cod", "shrimp", "prawn", "crab", "lobster",
  "clam", "oyster", "mussel", "scallop", "squid", "octopus", "anchov", "sardine", "mackerel", "tilapia", "catfish", "trout", "liver",
  "gelatin", "lard", "tallow", "broth, beef", "broth, chicken", "bison", "rabbit", "quail", "pheasant", "game", "gravy", "jerky",
  "chorizo", "prosciutto", "pastrami", "corned", "meatball", "burger", "nugget", "anchovy", "caviar", "roe", "eel", "herring", "pollock",
  "haddock", "halibut", "sushi", "oxtail", "tripe", "kidney", "heart", "tongue", "giblet", "carnitas", "kebab", "kabob", "gyro", "shawarma",
];
const EGG_WORDS = ["egg", "omelet", "omelette", "mayonnaise", "meringue", "custard", "quiche", "frittata"];
const DAIRY_WORDS = ["milk", "cheese", "butter", "cream", "yogurt", "yoghurt", "whey", "ghee", "paneer", "curd", "lassi", "ice cream", "casein", "buttermilk", "kefir", "latte", "cappuccino", "pudding", "custard"];
const PLANT_ONLY_PHRASES = ["butternut", "bean curd", "hearts of palm", "artichoke heart", "meatless", "veggie burger", "veggie", "peanut butter", "almond butter", "cashew butter", "nut butter", "cocoa butter", "apple butter", "soy milk", "soymilk", "almond milk", "oat milk", "rice milk", "coconut milk", "coconut cream", "cream of tartar", "eggplant", "non-dairy", "nondairy", "dairy-free", "vegan"];
/** Food groups whose plain items are plant-based. */
const PLANT_GROUPS = new Set(["fruit", "vegetable", "legume", "nuts_seeds", "grain_cereal", "ingredient"]);

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Match at the start of a word, so "ham" hits "hamburger" but not "graham", and "egg" not "veggie". */
function hasWord(text: string, words: string[]): boolean {
  return words.some((w) => new RegExp(`(^|[^a-z])${esc(w)}`).test(text));
}

/**
 * Infer a diet class from a food name and its food group. Ambiguous prepared foods (baked goods,
 * sweets, fast food, mixed dishes…) that mention no animal ingredient stay "unknown": they may
 * contain hidden egg, dairy, lard or gelatin, and we will not guess.
 */
export function inferDiet(name: string, group: string): InferredDiet {
  let t = ` ${name.toLowerCase()} `;
  for (const p of PLANT_ONLY_PHRASES) t = t.split(p).join(" ");
  if (hasWord(t, MEAT_WORDS) || group === "meat_poultry" || group === "seafood") return "non_vegetarian";
  if (hasWord(t, EGG_WORDS)) return "eggetarian";
  if (hasWord(t, DAIRY_WORDS) || group === "dairy_egg") return "vegetarian";
  if (PLANT_GROUPS.has(group)) return "vegan";
  if (group === "beverage" && /\b(water|coffee|tea|juice|soda|cola|soft drink)\b/.test(t) && !/\b(with|made with)\b/.test(t)) return "vegan";
  return "unknown";
}
