/**
 * Curated catalogue extension: Kerala, South Indian and North Indian home dishes that the USDA
 * datasets do not cover. Loaded additively by `npm run import:catalogue` (never by the destructive seed).
 *
 * DATA PROVENANCE: same rules as `catalogue.ts`. Values are APPROXIMATE per-100 g estimates for typical
 * home recipes, compiled with reference to typical values in IFCT 2017 (ICMR-NIN) and USDA FoodData
 * Central. They are marked `verified: false` and shown as "Estimate" in the app. `null` = not compiled.
 * Ingredient lists describe a typical home recipe; allergens follow from those ingredients.
 */
import type { Diet, MealType } from "@/lib/nutrition/types";
import type { SeedFood } from "./catalogue";

type N = SeedFood["per100"];
const B: MealType[] = ["breakfast"];
const BD: MealType[] = ["breakfast", "dinner"];
const LD: MealType[] = ["lunch", "dinner"];
const BLD: MealType[] = ["breakfast", "lunch", "dinner"];
const S: MealType[] = ["snack"];
const BS: MealType[] = ["breakfast", "snack"];
const ALL: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

function f(
  key: string,
  name: string,
  local: string[],
  category: string,
  diet: Diet,
  allergens: string[],
  ingredients: string[],
  per100: N,
  servings: [string, number][],
  meals: MealType[],
  region: string,
  prep?: number,
): SeedFood {
  return { key, name, local, category, diet, allergens, ingredients, ingredientsComplete: true, per100, servings, meals, region, prep: prep ?? null };
}

const W = ["gluten", "wheat"];

export const EXTRA_FOODS: SeedFood[] = [
  // ---------- Kerala ----------
  f("x_idiyappam", "Idiyappam (string hoppers)", ["Noolappam", "Nool puttu"], "breakfast_dish", "vegan", [], ["rice flour", "water", "salt"], [150, 2.5, 33, 0.4, 0.8, 0.4, 5], [["3 pieces", 120], ["1 piece", 40], ["100 g", 100]], BD, "kerala", 30),
  f("x_neerdosa", "Neer dosa", ["Neer dose"], "breakfast_dish", "vegan", [], ["rice", "coconut", "salt"], [155, 2.6, 30, 2.6, 0.7, 0.4, 6], [["2 dosas", 120], ["1 dosa", 60], ["100 g", 100]], BD, "south_indian", 20),
  f("x_kozhukatta", "Kozhukatta (rice dumpling)", ["Kozhukkatta", "Modak"], "snack", "vegan", [], ["rice flour", "coconut", "jaggery"], [210, 2.8, 38, 5.5, 2.2, 0.8, 12], [["2 pieces", 100], ["100 g", 100]], BS, "kerala", 40),
  f("x_ela_ada", "Ela ada", ["Elayada", "Ada"], "snack", "vegan", [], ["rice flour", "coconut", "jaggery", "banana leaf"], [220, 2.5, 40, 6.0, 2.5, 1.0, 14], [["1 piece", 70], ["100 g", 100]], S, "kerala", 40),
  f("x_unniyappam", "Unniyappam", ["Unni appam"], "snack", "vegan", [], ["rice flour", "banana", "jaggery", "coconut", "oil"], [330, 3.5, 52, 12.0, 1.8, 1.5, 20], [["3 pieces", 75], ["1 piece", 25], ["100 g", 100]], S, "kerala", 30),
  f("x_achappam", "Achappam (rose cookie)", ["Achu murukku"], "snack", "eggetarian", ["egg"], ["rice flour", "egg", "coconut milk", "sugar", "oil"], [470, 5.5, 55, 25.0, null, null, null], [["3 pieces", 30], ["100 g", 100]], S, "kerala", 45),
  f("x_banana_chips", "Kerala banana chips", ["Nendran chips", "Upperi", "Kaya varuthathu"], "snack", "vegan", [], ["raw nendran banana", "coconut oil", "salt"], [520, 2.3, 58, 31.0, 4.5, 1.2, 15], [["1 small pack", 30], ["1 handful", 20], ["100 g", 100]], S, "kerala", 0),
  f("x_parippuvada", "Parippu vada", ["Masala vada", "Dal vada"], "snack", "vegan", [], ["chana dal", "onion", "chilli", "oil"], [300, 11.0, 30, 15.0, 6.0, 2.5, 40], [["2 vadas", 70], ["1 vada", 35], ["100 g", 100]], S, "kerala", 30),
  f("x_ullivada", "Ulli vada (onion fritter)", ["Ullivada"], "snack", "vegan", W, ["onion", "maida", "besan", "oil"], [320, 5.5, 35, 18.0, 2.5, null, null], [["2 pieces", 80], ["100 g", 100]], S, "kerala", 25),
  f("x_sukhiyan", "Sukhiyan", ["Sugiyan", "Suhiyan"], "snack", "vegan", [], ["green gram", "jaggery", "coconut", "maida", "oil"], [280, 6.5, 42, 9.5, 3.5, 1.8, 30], [["2 pieces", 80], ["100 g", 100]], S, "kerala", 45),
  f("x_payasam_semiya", "Semiya payasam", ["Vermicelli payasam", "Seviyan kheer"], "snack", "vegetarian", ["milk", "gluten", "wheat", "tree nut"], ["vermicelli", "milk", "sugar", "ghee", "cashew"], [170, 4.2, 26, 5.5, 0.4, 0.3, 120], [["1 cup", 150], ["100 g", 100]], S, "kerala", 25),
  f("x_payasam_palada", "Palada pradhaman", ["Ada pradhaman", "Palada payasam"], "snack", "vegetarian", ["milk"], ["rice ada", "milk", "sugar", "ghee"], [180, 4.0, 28, 5.8, 0.2, 0.2, 125], [["1 cup", 150], ["100 g", 100]], S, "kerala", 60),
  f("x_olan", "Olan", [], "side", "vegan", [], ["ash gourd", "cowpea", "coconut milk", "coconut oil"], [75, 2.4, 6, 4.8, 1.8, 0.7, 20], [["1 serving", 100], ["100 g", 100]], LD, "kerala", 30),
  f("x_kalan", "Kalan", [], "curry", "vegetarian", ["milk"], ["yam", "raw banana", "curd", "coconut", "chilli"], [95, 2.8, 9, 5.4, 1.8, 0.5, 70], [["1 bowl", 120], ["100 g", 100]], LD, "kerala", 35),
  f("x_pulissery", "Pulissery (moru curry)", ["Moru curry", "Mor kuzhambu"], "curry", "vegetarian", ["milk"], ["curd", "coconut", "cucumber", "turmeric"], [70, 2.6, 5, 4.2, 0.8, 0.3, 80], [["1 bowl", 150], ["100 g", 100]], LD, "kerala", 20),
  f("x_erissery", "Erissery", [], "curry", "vegan", [], ["pumpkin", "red cowpea", "coconut", "coconut oil"], [110, 4.0, 13, 5.0, 3.5, 1.2, 25], [["1 serving", 120], ["100 g", 100]], LD, "kerala", 35),
  f("x_kootucurry", "Koottu curry", ["Kootu curry"], "side", "vegan", [], ["black chickpeas", "raw banana", "yam", "coconut", "coconut oil"], [140, 5.0, 16, 6.5, 4.5, 1.5, 30], [["1 serving", 100], ["100 g", 100]], LD, "kerala", 40),
  f("x_beans_thoran", "Beans thoran", ["Payar thoran"], "side", "vegan", [], ["green beans", "coconut", "coconut oil", "mustard seeds"], [105, 2.6, 8, 7.0, 3.5, 1.0, 40], [["1 serving", 80], ["100 g", 100]], LD, "kerala", 20),
  f("x_beetroot_thoran", "Beetroot thoran", [], "side", "vegan", [], ["beetroot", "coconut", "coconut oil"], [100, 2.0, 11, 5.5, 3.0, 0.9, 25], [["1 serving", 80], ["100 g", 100]], LD, "kerala", 20),
  f("x_mezhukkupuratti", "Vegetable mezhukkupuratti", ["Mezhukkupuratti", "Mezhukupuratti"], "side", "vegan", [], ["raw banana", "beans", "shallots", "coconut oil"], [115, 1.8, 15, 5.8, 2.6, 0.6, 15], [["1 serving", 80], ["100 g", 100]], LD, "kerala", 20),
  f("x_cheera_thoran", "Cheera thoran (spinach)", ["Cheera", "Amaranth thoran"], "side", "vegan", [], ["amaranth leaves", "coconut", "coconut oil"], [95, 3.4, 7, 6.0, 3.2, 3.5, 250], [["1 serving", 80], ["100 g", 100]], LD, "kerala", 15),
  f("x_beef_fry", "Kerala beef fry", ["Beef ularthiyathu", "Beef olathiyathu"], "curry", "non_vegetarian", [], ["beef", "coconut slivers", "coconut oil", "spices"], [250, 22.0, 5, 16.0, 1.2, 3.0, 20], [["1 serving", 100], ["100 g", 100]], LD, "kerala", 60),
  f("x_chicken_fry", "Kerala chicken fry", ["Kozhi porichathu", "Chicken porichathu"], "curry", "non_vegetarian", [], ["chicken", "chilli", "coconut oil", "spices"], [250, 24.0, 4, 15.0, 0.6, 1.4, 20], [["2 pieces", 120], ["100 g", 100]], LD, "kerala", 40),
  f("x_duck_roast", "Duck roast (Kerala)", ["Tharavu roast"], "curry", "non_vegetarian", [], ["duck", "onion", "coconut oil", "spices"], [230, 17.0, 6, 15.0, 1.0, 2.5, 20], [["1 serving", 150], ["100 g", 100]], LD, "kerala", 60),
  f("x_prawn_roast", "Prawn roast (chemmeen)", ["Chemmeen roast", "Konju roast"], "curry", "non_vegetarian", ["crustacean"], ["prawns", "onion", "coconut oil", "spices"], [150, 17.0, 6, 6.5, 1.0, 1.8, 80], [["1 serving", 100], ["100 g", 100]], LD, "kerala", 30),
  f("x_meen_pollichathu", "Meen pollichathu", ["Karimeen pollichathu", "Fish in banana leaf"], "curry", "non_vegetarian", ["fish"], ["pearl spot fish", "onion", "coconut oil", "spices"], [175, 18.0, 4, 9.5, 0.8, 1.2, 60], [["1 fish", 150], ["100 g", 100]], LD, "kerala", 45),
  f("x_meen_moilee", "Fish moilee", ["Meen molee"], "curry", "non_vegetarian", ["fish"], ["fish", "coconut milk", "onion", "turmeric"], [135, 11.0, 4, 8.5, 0.8, 0.8, 40], [["1 bowl", 150], ["100 g", 100]], LD, "kerala", 30),
  f("x_mutton_stew", "Mutton stew (Kerala)", ["Aattirachi stew"], "curry", "non_vegetarian", [], ["mutton", "potato", "coconut milk", "onion"], [160, 10.5, 6, 10.5, 1.0, 1.6, 25], [["1 bowl", 180], ["100 g", 100]], BD, "kerala", 60),
  f("x_egg_curry", "Kerala egg curry", ["Mutta curry"], "curry", "eggetarian", ["egg"], ["egg", "onion", "tomato", "coconut milk", "spices"], [140, 7.5, 5, 10.0, 1.0, 1.2, 40], [["1 bowl (2 eggs)", 200], ["100 g", 100]], BLD, "kerala", 30),
  f("x_thalassery_biryani", "Thalassery chicken biryani", ["Malabar biryani"], "rice_grain", "non_vegetarian", ["milk", "tree nut"], ["kaima rice", "chicken", "ghee", "onion", "cashew"], [190, 8.5, 24, 6.8, 0.8, 0.8, 20], [["1 plate", 350], ["100 g", 100]], LD, "kerala", 75),
  f("x_ghee_rice", "Ghee rice (neychoru)", ["Neychoru"], "rice_grain", "vegetarian", ["milk", "tree nut"], ["kaima rice", "ghee", "onion", "cashew"], [200, 3.2, 30, 7.5, 0.5, 0.4, 8], [["1 plate", 250], ["100 g", 100]], LD, "kerala", 30),
  f("x_pathiri", "Pathiri (rice roti)", ["Ari pathiri"], "bread", "vegan", [], ["rice flour", "water", "salt"], [160, 2.6, 35, 0.6, 0.9, 0.4, 6], [["2 pathiri", 80], ["100 g", 100]], BD, "kerala", 30),
  f("x_kappa_meen", "Kappa and fish curry", ["Kappayum meenum"], "curry", "non_vegetarian", ["fish"], ["tapioca", "fish", "kudampuli", "coconut oil"], [140, 6.5, 20, 4.0, 1.4, 0.7, 30], [["1 plate", 300], ["100 g", 100]], LD, "kerala", 45),
  f("x_chaya_black", "Black tea (kattan chaya)", ["Kattan chaya", "Sulaimani"], "beverage", "vegan", [], ["tea", "sugar"], [20, 0.0, 5, 0.0, 0.0, null, null], [["1 glass", 150], ["100 ml", 100]], ALL, "kerala", 5),
  f("x_sambharam", "Sambharam (spiced buttermilk)", ["Moru", "Chaas", "Spiced buttermilk"], "beverage", "vegetarian", ["milk"], ["curd", "water", "ginger", "curry leaves", "salt"], [20, 1.2, 1.8, 0.9, 0.1, 0.0, 45], [["1 glass", 200], ["100 ml", 100]], ALL, "kerala", 5),
  f("x_tender_coconut", "Tender coconut water", ["Karikku", "Elaneer", "Nariyal pani"], "beverage", "vegan", [], ["tender coconut water"], [19, 0.7, 3.7, 0.2, 1.1, 0.3, 24], [["1 coconut", 250], ["1 glass", 200], ["100 ml", 100]], ALL, "kerala", 0),

  // ---------- South Indian ----------
  f("x_masala_dosa", "Masala dosa", ["Masale dose"], "breakfast_dish", "vegan", [], ["rice", "urad dal", "potato", "onion", "oil"], [170, 3.8, 26, 5.6, 2.0, 0.9, 20], [["1 dosa", 220], ["100 g", 100]], BD, "south_indian", 30),
  f("x_rava_dosa", "Rava dosa", ["Rava dose"], "breakfast_dish", "vegan", W, ["semolina", "rice flour", "maida", "oil"], [210, 4.0, 30, 8.0, 1.2, 0.8, 12], [["1 dosa", 120], ["100 g", 100]], BD, "south_indian", 20),
  f("x_onion_uttapam", "Onion uttapam", ["Uthappam", "Oothappam"], "breakfast_dish", "vegan", [], ["rice", "urad dal", "onion", "oil"], [165, 4.2, 27, 4.4, 1.6, 0.8, 18], [["1 uttapam", 150], ["100 g", 100]], BD, "south_indian", 25),
  f("x_medu_vada", "Medu vada", ["Uzhunnu vada", "Ulundu vadai"], "snack", "vegan", [], ["urad dal", "onion", "chilli", "oil"], [290, 9.5, 27, 16.0, 4.5, 1.8, 35], [["2 vadas", 80], ["1 vada", 40], ["100 g", 100]], BS, "south_indian", 30),
  f("x_pongal", "Ven pongal", ["Khara pongal"], "breakfast_dish", "vegetarian", ["milk", "tree nut"], ["rice", "moong dal", "ghee", "pepper", "cashew"], [150, 4.4, 22, 5.0, 1.4, 0.8, 15], [["1 bowl", 200], ["100 g", 100]], B, "south_indian", 30),
  f("x_lemon_rice", "Lemon rice", ["Chitranna", "Elumichai sadam"], "rice_grain", "vegan", ["peanut"], ["rice", "lemon", "peanut", "oil", "turmeric"], [175, 3.4, 29, 5.2, 1.0, 0.6, 10], [["1 plate", 200], ["100 g", 100]], LD, "south_indian", 15),
  f("x_curd_rice", "Curd rice", ["Thayir sadam", "Mosaranna"], "rice_grain", "vegetarian", ["milk"], ["rice", "curd", "mustard seeds", "curry leaves"], [120, 3.4, 18, 3.6, 0.4, 0.2, 75], [["1 bowl", 200], ["100 g", 100]], LD, "south_indian", 10),
  f("x_tamarind_rice", "Tamarind rice (puliyogare)", ["Puliyodharai", "Puli sadam"], "rice_grain", "vegan", ["peanut"], ["rice", "tamarind", "peanut", "sesame oil"], [185, 3.0, 30, 6.0, 1.4, 0.8, 15], [["1 plate", 200], ["100 g", 100]], LD, "south_indian", 20),
  f("x_bisibelebath", "Bisi bele bath", ["Bisibelebath"], "rice_grain", "vegetarian", ["milk"], ["rice", "toor dal", "vegetables", "ghee", "tamarind"], [140, 4.6, 21, 4.0, 2.4, 1.0, 20], [["1 bowl", 250], ["100 g", 100]], LD, "south_indian", 40),
  f("x_tomato_chutney", "Tomato chutney", ["Thakkali chutney"], "side", "vegan", [], ["tomato", "onion", "chilli", "oil"], [85, 1.4, 8, 5.4, 1.6, 0.5, 15], [["2 tbsp", 30], ["100 g", 100]], BD, "south_indian", 15),
  f("x_kesari", "Rava kesari", ["Kesari bath", "Sheera"], "snack", "vegetarian", ["milk", "gluten", "wheat", "tree nut"], ["semolina", "sugar", "ghee", "cashew"], [330, 3.5, 52, 12.5, 0.8, 0.6, 15], [["1 serving", 80], ["100 g", 100]], BS, "south_indian", 20),
  f("x_filter_coffee", "Filter coffee with milk", ["Kaapi", "Madras coffee"], "beverage", "vegetarian", ["milk"], ["coffee", "milk", "sugar"], [60, 2.0, 8, 2.0, 0.0, 0.0, 70], [["1 tumbler", 150], ["100 ml", 100]], ALL, "south_indian", 5),

  // ---------- North Indian ----------
  f("x_aloo_paratha", "Aloo paratha", ["Alu parantha"], "bread", "vegetarian", ["milk", "gluten", "wheat"], ["wheat flour", "potato", "ghee", "spices"], [250, 5.5, 35, 9.5, 3.5, 1.6, 25], [["1 paratha", 120], ["100 g", 100]], BLD, "north_indian", 30),
  f("x_poori", "Poori", ["Puri"], "bread", "vegan", W, ["wheat flour", "oil"], [330, 6.5, 40, 16.0, 3.0, 2.0, 25], [["2 pooris", 60], ["100 g", 100]], BD, "north_indian", 20),
  f("x_naan", "Butter naan", ["Naan"], "bread", "vegetarian", ["milk", "gluten", "wheat"], ["maida", "curd", "butter", "yeast"], [300, 8.5, 48, 8.0, 2.0, 1.8, 40], [["1 naan", 90], ["100 g", 100]], LD, "north_indian", 20),
  f("x_dal_tadka", "Dal tadka", ["Dal fry", "Yellow dal"], "curry", "vegetarian", ["milk"], ["toor dal", "onion", "tomato", "ghee", "spices"], [105, 5.5, 13, 3.6, 2.5, 1.4, 25], [["1 bowl", 150], ["100 g", 100]], LD, "north_indian", 30),
  f("x_dal_makhani", "Dal makhani", [], "curry", "vegetarian", ["milk"], ["whole urad dal", "rajma", "butter", "cream", "tomato"], [150, 5.5, 13, 8.5, 3.5, 1.6, 40], [["1 bowl", 150], ["100 g", 100]], LD, "north_indian", 60),
  f("x_chana_masala", "Chana masala", ["Chole", "Kadala masala"], "curry", "vegan", [], ["kabuli chana", "onion", "tomato", "oil", "spices"], [150, 6.5, 18, 5.8, 5.5, 1.9, 45], [["1 bowl", 150], ["100 g", 100]], LD, "north_indian", 40),
  f("x_palak_paneer", "Palak paneer", ["Saag paneer"], "curry", "vegetarian", ["milk"], ["spinach", "paneer", "onion", "cream", "spices"], [150, 7.5, 5, 11.0, 2.0, 2.4, 200], [["1 bowl", 150], ["100 g", 100]], LD, "north_indian", 35),
  f("x_paneer_butter_masala", "Paneer butter masala", ["Paneer makhani"], "curry", "vegetarian", ["milk", "tree nut"], ["paneer", "tomato", "butter", "cream", "cashew"], [220, 8.0, 8, 17.0, 1.2, 0.9, 190], [["1 bowl", 150], ["100 g", 100]], LD, "north_indian", 35),
  f("x_matar_paneer", "Matar paneer", [], "curry", "vegetarian", ["milk"], ["paneer", "green peas", "onion", "tomato", "oil"], [170, 8.0, 9, 11.5, 2.8, 1.2, 160], [["1 bowl", 150], ["100 g", 100]], LD, "north_indian", 35),
  f("x_aloo_gobi", "Aloo gobi", [], "side", "vegan", [], ["potato", "cauliflower", "onion", "oil", "spices"], [100, 2.4, 12, 5.0, 2.5, 0.8, 20], [["1 serving", 120], ["100 g", 100]], LD, "north_indian", 30),
  f("x_bhindi_masala", "Bhindi masala", ["Vendakka fry", "Okra masala"], "side", "vegan", [], ["okra", "onion", "oil", "spices"], [110, 2.4, 9, 7.4, 3.6, 0.8, 80], [["1 serving", 100], ["100 g", 100]], LD, "north_indian", 25),
  f("x_baingan_bharta", "Baingan bharta", ["Brinjal bharta", "Vazhuthananga"], "side", "vegan", [], ["brinjal", "onion", "tomato", "oil"], [90, 1.8, 8, 5.8, 3.0, 0.6, 15], [["1 serving", 120], ["100 g", 100]], LD, "north_indian", 35),
  f("x_butter_chicken", "Butter chicken", ["Murgh makhani"], "curry", "non_vegetarian", ["milk", "tree nut"], ["chicken", "tomato", "butter", "cream", "cashew"], [200, 13.5, 6, 13.5, 1.0, 1.0, 40], [["1 bowl", 150], ["100 g", 100]], LD, "north_indian", 45),
  f("x_chicken_tikka", "Chicken tikka", [], "curry", "non_vegetarian", ["milk"], ["chicken", "curd", "spices", "lemon"], [165, 24.0, 3, 6.5, 0.5, 1.2, 30], [["6 pieces", 150], ["100 g", 100]], LD, "north_indian", 40),
  f("x_mutton_rogan_josh", "Mutton rogan josh", ["Rogan gosht"], "curry", "non_vegetarian", ["milk"], ["mutton", "curd", "onion", "oil", "spices"], [190, 15.0, 4, 12.5, 0.8, 2.0, 30], [["1 bowl", 150], ["100 g", 100]], LD, "north_indian", 70),
  f("x_veg_pulao", "Vegetable pulao", ["Pulav"], "rice_grain", "vegetarian", ["milk"], ["basmati rice", "vegetables", "ghee", "spices"], [160, 3.2, 26, 4.8, 1.4, 0.6, 15], [["1 plate", 250], ["100 g", 100]], LD, "north_indian", 30),
  f("x_jeera_rice", "Jeera rice", ["Cumin rice"], "rice_grain", "vegetarian", ["milk"], ["basmati rice", "ghee", "cumin"], [165, 3.0, 29, 4.0, 0.6, 0.6, 10], [["1 plate", 200], ["100 g", 100]], LD, "north_indian", 20),
  f("x_khichdi", "Moong dal khichdi", ["Kichdi"], "rice_grain", "vegetarian", ["milk"], ["rice", "moong dal", "ghee", "turmeric"], [120, 4.5, 20, 2.6, 1.8, 0.9, 15], [["1 bowl", 250], ["100 g", 100]], LD, "north_indian", 25),
  f("x_poha", "Poha", ["Aval upma", "Avalakki"], "breakfast_dish", "vegan", ["peanut"], ["flattened rice", "onion", "peanut", "oil"], [180, 3.6, 30, 5.2, 1.4, 2.5, 15], [["1 plate", 180], ["100 g", 100]], B, "north_indian", 15),
  f("x_besan_chilla", "Besan chilla", ["Besan cheela", "Gram flour pancake"], "breakfast_dish", "vegan", [], ["gram flour", "onion", "tomato", "oil"], [200, 9.5, 22, 8.0, 4.5, 2.5, 40], [["2 chillas", 140], ["100 g", 100]], B, "north_indian", 20),
  f("x_samosa", "Samosa", [], "snack", "vegan", W, ["maida", "potato", "peas", "oil"], [300, 5.0, 32, 17.0, 3.0, 1.2, 20], [["1 samosa", 70], ["100 g", 100]], S, "north_indian", 45),
  f("x_pav_bhaji", "Pav bhaji", [], "fast_food", "vegetarian", ["milk", "gluten", "wheat"], ["pav", "mixed vegetables", "butter", "spices"], [190, 4.5, 26, 7.5, 3.0, 1.4, 35], [["1 plate (2 pav)", 300], ["100 g", 100]], ["lunch", "dinner", "snack"], "north_indian", 40),
  f("x_pani_puri", "Pani puri", ["Golgappa", "Puchka"], "snack", "vegan", W, ["semolina puri", "potato", "chickpeas", "tamarind water"], [170, 3.5, 28, 5.0, 2.5, 1.0, 20], [["6 pieces", 120], ["100 g", 100]], S, "north_indian", 15),
  f("x_dhokla", "Khaman dhokla", ["Dhokla"], "snack", "vegan", [], ["gram flour", "lemon", "mustard seeds", "oil"], [160, 6.5, 22, 5.0, 2.8, 1.6, 30], [["4 pieces", 100], ["100 g", 100]], BS, "north_indian", 30),
  f("x_rajma_chawal", "Rajma chawal", ["Rajma rice"], "rice_grain", "vegan", [], ["rice", "kidney beans", "onion", "tomato", "oil"], [135, 4.8, 22, 2.8, 3.2, 1.4, 25], [["1 plate", 350], ["100 g", 100]], LD, "north_indian", 45),
  f("x_gulab_jamun", "Gulab jamun", [], "snack", "vegetarian", ["milk", "gluten", "wheat"], ["khoa", "maida", "sugar syrup", "ghee"], [330, 4.5, 50, 12.5, 0.4, 0.8, 90], [["2 pieces", 80], ["1 piece", 40], ["100 g", 100]], S, "north_indian", 45),
  f("x_rasgulla", "Rasgulla", ["Rosogolla"], "snack", "vegetarian", ["milk"], ["chhena", "sugar syrup"], [185, 4.5, 38, 1.8, 0.0, 0.2, 60], [["2 pieces", 100], ["100 g", 100]], S, "indian", 40),
  f("x_kheer", "Rice kheer", ["Payasam (rice)", "Paal payasam"], "snack", "vegetarian", ["milk"], ["rice", "milk", "sugar", "cardamom"], [150, 4.0, 22, 4.8, 0.2, 0.2, 130], [["1 cup", 150], ["100 g", 100]], S, "indian", 45),
  f("x_masala_chai", "Masala chai", ["Chai", "Spiced tea"], "beverage", "vegetarian", ["milk"], ["tea", "milk", "sugar", "ginger", "cardamom"], [55, 1.8, 8, 1.8, 0.0, 0.1, 65], [["1 cup", 150], ["100 ml", 100]], ALL, "indian", 5),
  f("x_mango_lassi", "Mango lassi", [], "beverage", "vegetarian", ["milk"], ["curd", "mango", "sugar"], [100, 2.8, 17, 2.4, 0.5, 0.1, 90], [["1 glass", 250], ["100 ml", 100]], ["snack", "lunch"], "indian", 5),
  f("x_sweet_lassi", "Sweet lassi", ["Lassi"], "beverage", "vegetarian", ["milk"], ["curd", "sugar", "water"], [90, 3.0, 13, 3.0, 0.0, 0.1, 110], [["1 glass", 250], ["100 ml", 100]], ["snack", "lunch"], "indian", 5),
  f("x_sprouts_chaat", "Sprouts chaat", ["Moong sprouts chaat"], "snack", "vegan", [], ["moong sprouts", "onion", "tomato", "lemon"], [90, 6.0, 14, 1.0, 3.5, 1.4, 25], [["1 bowl", 150], ["100 g", 100]], BS, "indian", 10),
  f("x_egg_bhurji", "Egg bhurji", ["Anda bhurji", "Mutta podimas"], "breakfast_dish", "eggetarian", ["egg"], ["egg", "onion", "tomato", "oil"], [175, 11.0, 4, 13.0, 0.8, 1.6, 55], [["2 eggs' worth", 130], ["100 g", 100]], BD, "indian", 15),
  f("x_masala_omelette", "Masala omelette", ["Mutta omelette"], "breakfast_dish", "eggetarian", ["egg"], ["egg", "onion", "chilli", "oil"], [190, 11.5, 3, 15.0, 0.6, 1.7, 55], [["2-egg omelette", 120], ["100 g", 100]], BD, "indian", 10),
  f("x_paneer_tikka", "Paneer tikka", [], "snack", "vegetarian", ["milk"], ["paneer", "curd", "capsicum", "onion", "spices"], [240, 14.0, 6, 17.5, 1.2, 0.8, 380], [["6 pieces", 150], ["100 g", 100]], ["lunch", "dinner", "snack"], "north_indian", 30),
  f("x_soya_pulao", "Soya chunks pulao", [], "rice_grain", "vegan", ["soy"], ["rice", "soya chunks", "vegetables", "oil"], [160, 7.5, 24, 3.8, 1.8, 1.6, 40], [["1 plate", 250], ["100 g", 100]], LD, "indian", 30),
];
