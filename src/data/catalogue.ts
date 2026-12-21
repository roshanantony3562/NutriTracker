/**
 * Curated starter catalogue (FR-08) — Kerala / South-Indian / common Indian foods.
 *
 * DATA PROVENANCE: values are APPROXIMATE per-100 g (or per-100 ml) estimates compiled for this
 * academic prototype with reference to typical values published in the Indian Food Composition
 * Tables (IFCT 2017, ICMR-NIN) and USDA FoodData Central. Home-style dishes vary a lot with recipe
 * and portion. They are NOT lab-verified, are marked `verified: false`, and should be checked
 * against the primary sources before any academic claim. `null` means "not compiled / unknown".
 * Costs are rough illustrative Kerala household estimates (INR) for the default serving.
 */

import type { Diet, MealType } from "@/lib/nutrition/types";

export const CATALOGUE_SOURCE = "Approx. estimate (ref. IFCT 2017 / USDA FDC) — demo data, not lab-verified";

type N = [kcal: number, protein: number, carbs: number, fat: number, fibre: number | null, iron: number | null, calcium: number | null];

export interface SeedFood {
  key: string;
  name: string;
  local?: string[];
  category: string;
  kind?: "food" | "ingredient";
  diet: Diet;
  allergens: string[] | null;
  ingredients: string[];
  ingredientsComplete?: boolean;
  per100: N;
  unit?: "g" | "ml";
  servings: [label: string, grams: number][]; // first = default
  cost?: number | null;
  prep?: number | null;
  meals: MealType[];
  region?: string;
}

const B: MealType[] = ["breakfast"];
const BD: MealType[] = ["breakfast", "dinner"];
const LD: MealType[] = ["lunch", "dinner"];
const BLD: MealType[] = ["breakfast", "lunch", "dinner"];
const S: MealType[] = ["snack"];
const BS: MealType[] = ["breakfast", "snack"];

export const SEED_FOODS: SeedFood[] = [
  // ---------- Breakfast dishes ----------
  { key: "idli", name: "Idli", local: ["Iddali", "Idly"], category: "breakfast_dish", diet: "vegan", allergens: [], ingredients: ["rice", "urad dal"], ingredientsComplete: true, per100: [132, 4.5, 26, 0.6, 1.5, 0.9, 15], servings: [["2 idlis", 80], ["1 idli", 40], ["100 g", 100]], cost: 20, prep: 10, meals: BD, region: "kerala" },
  { key: "dosa", name: "Plain Dosa", local: ["Dosha", "Dosai"], category: "breakfast_dish", diet: "vegan", allergens: [], ingredients: ["rice", "urad dal", "oil"], ingredientsComplete: true, per100: [168, 3.9, 29, 3.7, 1.3, 0.8, null], servings: [["1 dosa", 80], ["100 g", 100]], cost: 30, prep: 15, meals: BD, region: "south_indian" },
  { key: "puttu", name: "Puttu (rice)", local: ["Puttu", "Pittu", "Arisi puttu"], category: "breakfast_dish", diet: "vegan", allergens: [], ingredients: ["rice flour", "grated coconut"], ingredientsComplete: true, per100: [175, 3.2, 33, 3.0, 2.0, null, null], servings: [["1 piece (cylinder)", 100], ["100 g", 100]], cost: 20, prep: 20, meals: BD, region: "kerala" },
  { key: "appam", name: "Appam (palappam)", local: ["Palappam", "Vellayappam"], category: "breakfast_dish", diet: "vegan", allergens: [], ingredients: ["rice", "coconut", "yeast", "sugar"], ingredientsComplete: true, per100: [180, 3.0, 33, 3.5, 1.0, null, null], servings: [["1 appam", 60], ["100 g", 100]], cost: 12, prep: 15, meals: BD, region: "kerala" },
  { key: "upma", name: "Rava Upma", local: ["Uppumavu", "Upuma"], category: "breakfast_dish", diet: "vegan", allergens: ["gluten", "wheat"], ingredients: ["semolina", "onion", "oil", "mustard seeds"], ingredientsComplete: true, per100: [130, 3.0, 19, 5.0, 1.5, 0.7, null], servings: [["1 plate", 200], ["100 g", 100]], cost: 25, prep: 15, meals: B, region: "south_indian" },
  { key: "ragi", name: "Ragi porridge", local: ["Ragi kurukku", "Panji pullu", "Finger millet porridge"], category: "breakfast_dish", diet: "vegan", allergens: [], ingredients: ["finger millet", "jaggery", "water"], ingredientsComplete: true, per100: [70, 1.5, 14, 0.6, 2.0, 0.8, 70], servings: [["1 bowl", 200], ["100 g", 100]], cost: 15, prep: 10, meals: BS, region: "kerala" },
  { key: "oats", name: "Oats porridge with milk", local: ["Oats kanji"], category: "breakfast_dish", diet: "vegetarian", allergens: ["milk"], ingredients: ["oats", "milk"], ingredientsComplete: true, per100: [85, 3.5, 12, 2.5, 1.4, 0.7, 80], servings: [["1 bowl", 250], ["100 g", 100]], cost: 25, prep: 8, meals: B, region: "general" },
  { key: "kanji", name: "Rice kanji (gruel)", local: ["Kanji", "Kanji vellam", "Rice porridge"], category: "rice_grain", diet: "vegan", allergens: [], ingredients: ["rice", "water", "salt"], ingredientsComplete: true, per100: [45, 0.9, 10, 0.1, 0.3, null, null], servings: [["1 bowl", 300], ["100 g", 100]], cost: 10, prep: 20, meals: ["breakfast", "dinner"], region: "kerala" },
  { key: "chapati", name: "Chapati", local: ["Roti", "Phulka", "Chappathi"], category: "bread", diet: "vegan", allergens: ["gluten", "wheat"], ingredients: ["wheat flour", "water", "oil"], ingredientsComplete: true, per100: [297, 9.0, 50, 7.0, 6.0, 2.7, 30], servings: [["1 chapati", 40], ["100 g", 100]], cost: 8, prep: 15, meals: BLD, region: "general" },
  { key: "parotta", name: "Kerala Parotta", local: ["Porotta", "Barotta", "Malabar parotta"], category: "bread", diet: "vegan", allergens: ["gluten", "wheat"], ingredients: ["refined wheat flour", "oil"], ingredientsComplete: true, per100: [330, 7.0, 45, 13.5, 1.5, null, null], servings: [["1 parotta", 80], ["100 g", 100]], cost: 15, prep: 25, meals: LD, region: "kerala" },

  // ---------- Curries & sides ----------
  { key: "kadala", name: "Kadala curry (black chickpea)", local: ["Kadala curry", "Kala chana curry"], category: "curry", diet: "vegan", allergens: [], ingredients: ["black chickpeas", "onion", "tomato", "coconut", "spices"], ingredientsComplete: true, per100: [140, 6.5, 15, 6.0, 5.5, 2.2, 50], servings: [["1 bowl", 150], ["1 ladle", 75], ["100 g", 100]], cost: 35, prep: 35, meals: BLD, region: "kerala" },
  { key: "stew", name: "Vegetable stew (coconut milk)", local: ["Ishtu", "Veg ishtu"], category: "curry", diet: "vegan", allergens: [], ingredients: ["potato", "carrot", "coconut milk", "onion"], ingredientsComplete: true, per100: [105, 2.0, 8, 7.5, 2.0, null, null], servings: [["1 bowl", 150], ["100 g", 100]], cost: 40, prep: 30, meals: BD, region: "kerala" },
  { key: "eggroast", name: "Egg roast", local: ["Mutta roast", "Egg curry"], category: "curry", diet: "eggetarian", allergens: ["egg"], ingredients: ["egg", "onion", "tomato", "oil", "spices"], ingredientsComplete: true, per100: [150, 8.0, 6, 10.5, 1.2, 1.3, 40], servings: [["1 egg with gravy", 120], ["100 g", 100]], cost: 35, prep: 25, meals: BLD, region: "kerala" },
  { key: "fishcurry", name: "Kerala fish curry", local: ["Meen curry", "Meen mulakittathu"], category: "curry", diet: "non_vegetarian", allergens: ["fish"], ingredients: ["fish", "kudampuli", "coconut oil", "chilli"], ingredientsComplete: true, per100: [120, 12.0, 4, 6.5, 0.8, 0.9, 60], servings: [["1 bowl", 150], ["100 g", 100]], cost: 70, prep: 30, meals: LD, region: "kerala" },
  { key: "fishfry", name: "Fish fry (mackerel)", local: ["Meen varuthathu", "Ayala fry", "Mathi fry"], category: "curry", diet: "non_vegetarian", allergens: ["fish"], ingredients: ["mackerel", "chilli", "coconut oil"], ingredientsComplete: true, per100: [220, 20.0, 4, 13.5, 0.4, 1.5, null], servings: [["1 piece", 80], ["100 g", 100]], cost: 60, prep: 20, meals: LD, region: "kerala" },
  { key: "chickencurry", name: "Chicken curry", local: ["Kozhi curry"], category: "curry", diet: "non_vegetarian", allergens: [], ingredients: ["chicken", "onion", "tomato", "oil", "spices"], ingredientsComplete: true, per100: [160, 14.0, 4, 10.0, 0.8, null, null], servings: [["1 bowl", 150], ["100 g", 100]], cost: 90, prep: 40, meals: LD, region: "kerala" },
  { key: "sambar", name: "Sambar", local: ["Sambhar"], category: "curry", diet: "vegan", allergens: [], ingredients: ["toor dal", "vegetables", "tamarind", "spices"], ingredientsComplete: true, per100: [70, 3.2, 10, 1.8, 2.5, 1.0, 30], servings: [["1 bowl", 150], ["1 ladle", 75], ["100 g", 100]], cost: 15, prep: 30, meals: BLD, region: "south_indian" },
  { key: "rasam", name: "Rasam", local: ["Saaru"], category: "curry", diet: "vegan", allergens: [], ingredients: ["tomato", "tamarind", "pepper", "spices"], ingredientsComplete: true, per100: [35, 1.0, 5, 1.2, 0.8, null, null], servings: [["1 bowl", 150], ["100 g", 100]], cost: 8, prep: 15, meals: LD, region: "south_indian" },
  { key: "avial", name: "Avial", local: ["Aviyal"], category: "curry", diet: "vegetarian", allergens: ["milk"], ingredients: ["mixed vegetables", "coconut", "curd", "coconut oil"], ingredientsComplete: true, per100: [120, 2.5, 8, 9.0, 3.0, null, null], servings: [["1 bowl", 120], ["100 g", 100]], cost: 25, prep: 30, meals: LD, region: "kerala" },
  { key: "thoran", name: "Cabbage thoran", local: ["Thoran", "Cabbage upperi", "Poriyal"], category: "curry", diet: "vegan", allergens: [], ingredients: ["cabbage", "grated coconut", "coconut oil"], ingredientsComplete: true, per100: [95, 2.0, 7, 6.5, 2.8, 0.6, 45], servings: [["1 bowl", 100], ["100 g", 100]], cost: 15, prep: 20, meals: LD, region: "kerala" },
  { key: "cherupayar", name: "Cherupayar curry (green gram)", local: ["Cherupayar", "Moong dal curry", "Green gram curry"], category: "curry", diet: "vegan", allergens: [], ingredients: ["green gram", "coconut", "onion", "spices"], ingredientsComplete: true, per100: [110, 7.0, 16, 2.0, 5.0, 1.5, 30], servings: [["1 bowl", 150], ["100 g", 100]], cost: 20, prep: 30, meals: BLD, region: "kerala" },
  { key: "dal", name: "Toor dal (cooked)", local: ["Parippu", "Parippu curry", "Arhar dal"], category: "curry", diet: "vegan", allergens: [], ingredients: ["toor dal", "turmeric", "ghee optional"], ingredientsComplete: false, per100: [115, 6.8, 17, 2.4, 4.0, 1.4, 25], servings: [["1 bowl", 150], ["100 g", 100]], cost: 20, prep: 25, meals: LD, region: "general" },
  { key: "rajma", name: "Rajma curry", local: ["Kidney bean curry"], category: "curry", diet: "vegan", allergens: [], ingredients: ["kidney beans", "onion", "tomato", "oil"], ingredientsComplete: true, per100: [130, 6.5, 17, 4.0, 5.5, 1.8, null], servings: [["1 bowl", 150], ["100 g", 100]], cost: 30, prep: 40, meals: LD, region: "north_indian" },
  { key: "soya", name: "Soya chunks curry", local: ["Meal maker curry", "Soya curry"], category: "curry", diet: "vegan", allergens: ["soy"], ingredients: ["soya chunks", "onion", "tomato", "oil"], ingredientsComplete: true, per100: [120, 10.0, 9, 5.0, 4.0, 2.5, 80], servings: [["1 bowl", 150], ["100 g", 100]], cost: 30, prep: 25, meals: LD, region: "general" },
  { key: "paneer", name: "Paneer bhurji", local: ["Paneer scramble"], category: "curry", diet: "vegetarian", allergens: ["milk"], ingredients: ["paneer", "onion", "tomato", "oil"], ingredientsComplete: true, per100: [260, 15.0, 6, 20.0, 1.0, null, 300], servings: [["1 serving", 100], ["100 g", 100]], cost: 50, prep: 15, meals: BLD, region: "north_indian" },
  { key: "chutney", name: "Coconut chutney", local: ["Thenga chammanthi", "Chammanthi"], category: "side", diet: "vegan", allergens: [], ingredients: ["grated coconut", "green chilli", "ginger"], ingredientsComplete: true, per100: [230, 2.5, 8, 21.0, 5.0, null, null], servings: [["2 tbsp", 30], ["100 g", 100]], cost: 5, prep: 5, meals: [], region: "kerala" },

  // ---------- Rice & grains ----------
  { key: "mattarice", name: "Kerala matta rice (cooked)", local: ["Choru", "Red rice", "Rosematta rice", "Kuthari"], category: "rice_grain", diet: "vegan", allergens: [], ingredients: ["parboiled red rice"], ingredientsComplete: true, per100: [120, 2.6, 26, 0.5, 1.8, 0.5, null], servings: [["1 cup", 160], ["1 plate", 250], ["100 g", 100]], cost: 10, prep: 30, meals: LD, region: "kerala" },
  { key: "whiterice", name: "White rice (cooked)", local: ["Chawal", "Steamed rice"], category: "rice_grain", diet: "vegan", allergens: [], ingredients: ["white rice"], ingredientsComplete: true, per100: [130, 2.7, 28, 0.3, 0.4, 0.2, 10], servings: [["1 cup", 160], ["1 plate", 250], ["100 g", 100]], cost: 8, prep: 20, meals: LD, region: "general" },
  { key: "kappa", name: "Kappa (tapioca), boiled", local: ["Kappa", "Tapioca", "Maracheeni", "Cassava"], category: "rice_grain", diet: "vegan", allergens: [], ingredients: ["tapioca", "salt"], ingredientsComplete: true, per100: [160, 1.4, 38, 0.3, 1.8, null, null], servings: [["1 cup", 150], ["100 g", 100]], cost: 15, prep: 30, meals: ["breakfast", "lunch", "dinner", "snack"], region: "kerala" },
  { key: "vegbiryani", name: "Vegetable biryani", local: ["Veg biriyani"], category: "rice_grain", diet: "vegetarian", allergens: null, ingredients: ["rice", "vegetables", "spices"], ingredientsComplete: false, per100: [150, 3.5, 23, 5.0, 2.0, null, null], servings: [["1 plate", 300], ["100 g", 100]], cost: 100, prep: 45, meals: LD, region: "general" },
  { key: "chickenbiryani", name: "Chicken biryani", local: ["Kozhi biriyani", "Thalassery biriyani"], category: "rice_grain", diet: "non_vegetarian", allergens: null, ingredients: ["rice", "chicken", "ghee", "spices"], ingredientsComplete: false, per100: [165, 8.0, 20, 6.0, 1.0, null, null], servings: [["1 plate", 300], ["100 g", 100]], cost: 150, prep: 60, meals: LD, region: "kerala" },

  // ---------- Eggs & dairy ----------
  { key: "egg", name: "Boiled egg", local: ["Mutta", "Puzhungiya mutta"], category: "dairy_egg", diet: "eggetarian", allergens: ["egg"], ingredients: ["egg"], ingredientsComplete: true, per100: [155, 12.6, 1.1, 10.6, 0, 1.2, 50], servings: [["1 egg", 50], ["2 eggs", 100]], cost: 7, prep: 10, meals: ["breakfast", "snack", "lunch", "dinner"], region: "general" },
  { key: "curd", name: "Curd (plain)", local: ["Thairu", "Dahi", "Yogurt"], category: "dairy_egg", diet: "vegetarian", allergens: ["milk"], ingredients: ["milk", "culture"], ingredientsComplete: true, per100: [60, 3.1, 4.5, 3.1, 0, null, 120], servings: [["1 cup", 150], ["1 small bowl", 100]], cost: 15, prep: 0, meals: ["lunch", "dinner", "snack"], region: "general" },
  { key: "milk", name: "Milk (toned)", local: ["Paal", "Doodh"], category: "beverage", diet: "vegetarian", allergens: ["milk"], ingredients: ["milk"], ingredientsComplete: true, per100: [58, 3.1, 4.7, 3.0, 0, null, 120], unit: "ml", servings: [["1 glass", 200], ["1 cup", 150]], cost: 12, prep: 0, meals: ["breakfast", "snack"], region: "general" },
  { key: "tea", name: "Tea with milk & sugar", local: ["Chaya", "Chai"], category: "beverage", diet: "vegetarian", allergens: ["milk"], ingredients: ["tea", "milk", "sugar"], ingredientsComplete: true, per100: [45, 1.2, 7, 1.2, 0, null, null], unit: "ml", servings: [["1 cup", 150]], cost: 12, prep: 5, meals: [], region: "kerala" },

  // ---------- Snacks & fruit ----------
  { key: "nendran", name: "Banana (Nendran)", local: ["Ethapazham", "Nendran pazham", "Kerala banana"], category: "fruit", diet: "vegan", allergens: [], ingredients: ["banana"], ingredientsComplete: true, per100: [116, 1.2, 30, 0.3, 2.0, null, null], servings: [["1 medium", 120]], cost: 15, prep: 0, meals: BS, region: "kerala" },
  { key: "pazhampori", name: "Pazham pori (banana fritter)", local: ["Ethakka appam", "Banana fritter"], category: "snack", diet: "vegan", allergens: ["gluten", "wheat"], ingredients: ["banana", "refined wheat flour", "oil", "sugar"], ingredientsComplete: true, per100: [280, 3.0, 40, 12.0, 2.0, null, null], servings: [["1 piece", 70]], cost: 15, prep: 20, meals: S, region: "kerala" },
  { key: "chana", name: "Roasted chana", local: ["Varutha kadala", "Bhuna chana", "Roasted Bengal gram"], category: "snack", diet: "vegan", allergens: [], ingredients: ["bengal gram"], ingredientsComplete: true, per100: [365, 21.0, 58, 5.5, 16.0, 4.6, 58], servings: [["1 handful", 30], ["100 g", 100]], cost: 8, prep: 0, meals: S, region: "general" },
  { key: "sprouts", name: "Sprouted moong salad", local: ["Mulappicha cherupayar", "Sprouts salad"], category: "snack", diet: "vegan", allergens: [], ingredients: ["green gram sprouts", "onion", "tomato", "lemon"], ingredientsComplete: true, per100: [40, 3.0, 7, 0.3, 2.0, 0.9, null], servings: [["1 bowl", 150], ["100 g", 100]], cost: 15, prep: 10, meals: ["breakfast", "snack", "dinner"], region: "general" },
  { key: "chikki", name: "Peanut chikki", local: ["Kappalandi mittai", "Groundnut bar"], category: "snack", diet: "vegan", allergens: ["peanut"], ingredients: ["peanut", "jaggery"], ingredientsComplete: true, per100: [500, 14.0, 55, 25.0, 4.0, null, null], servings: [["1 piece", 25]], cost: 10, prep: 0, meals: S, region: "kerala" },
  { key: "guava", name: "Guava", local: ["Pera", "Perakka", "Amrood"], category: "fruit", diet: "vegan", allergens: [], ingredients: ["guava"], ingredientsComplete: true, per100: [68, 2.6, 14, 1.0, 5.4, 0.3, 18], servings: [["1 medium", 100]], cost: 10, prep: 0, meals: S, region: "general" },
  { key: "papaya", name: "Papaya", local: ["Kappalanga", "Omakka", "Papita"], category: "fruit", diet: "vegan", allergens: [], ingredients: ["papaya"], ingredientsComplete: true, per100: [43, 0.5, 11, 0.3, 1.7, null, null], servings: [["1 cup pieces", 140]], cost: 15, prep: 2, meals: BS, region: "kerala" },
  { key: "apple", name: "Apple", local: ["Seb"], category: "fruit", diet: "vegan", allergens: [], ingredients: ["apple"], ingredientsComplete: true, per100: [52, 0.3, 14, 0.2, 2.4, 0.1, 6], servings: [["1 medium", 150]], cost: 30, prep: 0, meals: S, region: "general" },
  { key: "dates", name: "Dates", local: ["Eenthapazham", "Khajur"], category: "fruit", diet: "vegan", allergens: [], ingredients: ["dates"], ingredientsComplete: true, per100: [280, 2.5, 75, 0.4, 8.0, 1.0, null], servings: [["3 dates", 24]], cost: 10, prep: 0, meals: S, region: "general" },

  // ---------- Raw ingredients (for recipes; not suggested as meals) ----------
  { key: "i_rice", name: "Rice, raw (white)", category: "ingredient", kind: "ingredient", diet: "vegan", allergens: [], ingredients: ["rice"], ingredientsComplete: true, per100: [345, 6.8, 78, 0.5, 0.2, 0.7, 10], servings: [["100 g", 100], ["1 cup raw", 185]], meals: [] },
  { key: "i_urad", name: "Urad dal, raw", local: ["Uzhunnu"], category: "ingredient", kind: "ingredient", diet: "vegan", allergens: [], ingredients: ["urad dal"], ingredientsComplete: true, per100: [341, 24.0, 59, 1.6, 11.0, 3.8, 154], servings: [["100 g", 100]], meals: [] },
  { key: "i_toor", name: "Toor dal, raw", local: ["Thuvara parippu"], category: "ingredient", kind: "ingredient", diet: "vegan", allergens: [], ingredients: ["toor dal"], ingredientsComplete: true, per100: [335, 22.0, 58, 1.5, 9.0, 2.7, 73], servings: [["100 g", 100]], meals: [] },
  { key: "i_kadala", name: "Black chickpeas, raw", local: ["Kadala", "Kala chana"], category: "ingredient", kind: "ingredient", diet: "vegan", allergens: [], ingredients: ["black chickpeas"], ingredientsComplete: true, per100: [360, 19.0, 61, 6.0, 12.0, 4.3, 100], servings: [["100 g", 100]], meals: [] },
  { key: "i_coconut", name: "Coconut, fresh grated", local: ["Thenga"], category: "ingredient", kind: "ingredient", diet: "vegan", allergens: [], ingredients: ["coconut"], ingredientsComplete: true, per100: [354, 3.3, 15, 33.0, 9.0, 2.4, 14], servings: [["100 g", 100], ["1/2 cup", 40]], meals: [] },
  { key: "i_coconutoil", name: "Coconut oil", local: ["Velichenna"], category: "ingredient", kind: "ingredient", diet: "vegan", allergens: [], ingredients: ["coconut oil"], ingredientsComplete: true, per100: [884, 0, 0, 100, 0, 0, 0], servings: [["1 tbsp", 14], ["1 tsp", 5]], meals: [] },
  { key: "i_onion", name: "Onion", local: ["Savala", "Ulli", "Pyaaz"], category: "ingredient", kind: "ingredient", diet: "vegan", allergens: [], ingredients: ["onion"], ingredientsComplete: true, per100: [40, 1.1, 9, 0.1, 1.7, 0.2, 23], servings: [["1 medium", 110], ["100 g", 100]], meals: [] },
  { key: "i_tomato", name: "Tomato", local: ["Thakkali", "Tamatar"], category: "ingredient", kind: "ingredient", diet: "vegan", allergens: [], ingredients: ["tomato"], ingredientsComplete: true, per100: [18, 0.9, 3.9, 0.2, 1.2, 0.3, 10], servings: [["1 medium", 120], ["100 g", 100]], meals: [] },
  { key: "i_spinach", name: "Spinach", local: ["Cheera", "Palak"], category: "ingredient", kind: "ingredient", diet: "vegan", allergens: [], ingredients: ["spinach"], ingredientsComplete: true, per100: [23, 2.9, 3.6, 0.4, 2.2, 2.7, 99], servings: [["1 cup", 30], ["100 g", 100]], meals: [] },
  { key: "i_potato", name: "Potato", local: ["Urulakizhangu", "Aloo"], category: "ingredient", kind: "ingredient", diet: "vegan", allergens: [], ingredients: ["potato"], ingredientsComplete: true, per100: [77, 2.0, 17, 0.1, 2.2, 0.8, 12], servings: [["1 medium", 150], ["100 g", 100]], meals: [] },
  { key: "i_carrot", name: "Carrot", local: ["Gajar"], category: "ingredient", kind: "ingredient", diet: "vegan", allergens: [], ingredients: ["carrot"], ingredientsComplete: true, per100: [41, 0.9, 10, 0.2, 2.8, 0.3, 33], servings: [["1 medium", 60], ["100 g", 100]], meals: [] },
  { key: "i_atta", name: "Wheat flour (atta)", local: ["Gothambu podi"], category: "ingredient", kind: "ingredient", diet: "vegan", allergens: ["gluten", "wheat"], ingredients: ["wheat flour"], ingredientsComplete: true, per100: [340, 12.0, 72, 1.7, 11.0, 3.9, 34], servings: [["100 g", 100], ["1 cup", 120]], meals: [] },
];

/** Demo recipe broken into ingredients (FR-08 "recipes into ingredients and serving counts"). */
export const SEED_RECIPE = {
  name: "Homemade kadala curry (recipe)",
  local: ["Kadala curry veedu"],
  servings: 4,
  yieldGrams: 800,
  ingredients: [
    ["i_kadala", 200],
    ["i_onion", 110],
    ["i_tomato", 120],
    ["i_coconut", 60],
    ["i_coconutoil", 14],
  ] as [string, number][],
  meals: ["breakfast", "lunch", "dinner"] as MealType[],
  cost: 25,
  prep: 40,
};
