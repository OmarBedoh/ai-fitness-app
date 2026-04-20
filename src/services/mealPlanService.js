'use strict';

// Meal plan service — deterministic implementation.
// Ref: skills/meal-planner/SKILL.md  (generation rules, swap system, output format)
// Ref: rules/nutrition.md            (macros, meal structure, diet preferences)
// Ref: shared/api-surface.md         (tier behaviour: mid=3 days, premium=7 days)

const { getProfile }    = require('./profileStore');
const { computeMacros } = require('./nutritionUtils');

// ── Constants ─────────────────────────────────────────────────────────────────

const TIER_DAYS = { mid: 3, premium: 7 };
const ALL_DAYS  = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];

// Slot calorie allocation. Ref: rules/nutrition.md → Meal Structure
const SLOT_PCT  = { breakfast: 0.25, lunch: 0.35, dinner: 0.30, snack: 0.10 };

// In-memory plan cache for swap operations (key: `${user_id}:${week_start}`)
const PLAN_CACHE = new Map();

// ── Food database ─────────────────────────────────────────────────────────────
// base: macros at reference portion (calibrated per slot's share of a 2000 kcal diet)
//   breakfast ≈ 500 kcal, lunch ≈ 700 kcal, dinner ≈ 600 kcal, snack ≈ 200 kcal
// diet:  list of compatible diet types (standard is implied for all)
// keto:  true only when carbs < 15 g at base serving
// protein_source: tracked across days for variety
// ingredients: flat list used for shopping list aggregation

const FOOD_DB = {
  breakfast: [
    {
      name: 'Scrambled Eggs & Toast',
      diet: ['standard','vegetarian','halal'],
      keto: false,
      protein_source: 'eggs',
      prep_time_min: 10,
      base: { calories: 500, protein_g: 28, carbs_g: 40, fat_g: 16 },
      ingredients: ['3 whole eggs','2 slices wholegrain bread','cherry tomatoes','olive oil','salt & pepper'],
    },
    {
      name: 'Oats with Banana & Peanut Butter',
      diet: ['standard','vegetarian','vegan','halal'],
      keto: false,
      protein_source: 'oats',
      prep_time_min: 5,
      base: { calories: 500, protein_g: 16, carbs_g: 68, fat_g: 17 },
      ingredients: ['80g rolled oats','1 banana','2 tbsp peanut butter','300ml oat milk','1 tsp honey'],
    },
    {
      name: 'Greek Yogurt Bowl',
      diet: ['standard','vegetarian','halal','gluten_free'],
      keto: false,
      protein_source: 'yogurt',
      prep_time_min: 5,
      base: { calories: 500, protein_g: 34, carbs_g: 55, fat_g: 10 },
      ingredients: ['250g Greek yogurt','50g granola','100g mixed berries','1 tbsp honey'],
    },
    {
      name: 'Chicken & Rice Bowl',
      diet: ['standard','halal','gluten_free'],
      keto: false,
      protein_source: 'chicken',
      prep_time_min: 15,
      base: { calories: 500, protein_g: 48, carbs_g: 46, fat_g: 8 },
      ingredients: ['150g chicken breast','120g cooked brown rice','mixed vegetables','soy sauce','sesame oil'],
    },
    {
      name: 'Avocado & Eggs on Toast',
      diet: ['standard','vegetarian','halal'],
      keto: false,
      protein_source: 'eggs',
      prep_time_min: 10,
      base: { calories: 500, protein_g: 22, carbs_g: 36, fat_g: 27 },
      ingredients: ['2 poached eggs','1/2 avocado','2 slices sourdough','chilli flakes','lemon juice'],
    },
    {
      name: 'Cheese Omelette',
      diet: ['standard','vegetarian','halal','gluten_free','keto'],
      keto: true,
      protein_source: 'eggs',
      prep_time_min: 10,
      base: { calories: 500, protein_g: 36, carbs_g: 6, fat_g: 37 },
      ingredients: ['3 whole eggs','40g cheddar cheese','mixed peppers','mushrooms','olive oil'],
    },
    {
      name: 'Protein Shake & Banana',
      diet: ['standard','vegetarian','halal','gluten_free'],
      keto: false,
      protein_source: 'protein_powder',
      prep_time_min: 5,
      base: { calories: 500, protein_g: 52, carbs_g: 52, fat_g: 9 },
      ingredients: ['2 scoops whey protein','300ml semi-skimmed milk','1 banana','1 tbsp oats'],
    },
  ],

  lunch: [
    {
      name: 'Chicken Breast & Brown Rice',
      diet: ['standard','halal','gluten_free'],
      keto: false,
      protein_source: 'chicken',
      prep_time_min: 20,
      base: { calories: 700, protein_g: 62, carbs_g: 62, fat_g: 18 },
      ingredients: ['200g chicken breast','150g cooked brown rice','broccoli','olive oil','garlic','lemon'],
    },
    {
      name: 'Tuna & Avocado Wrap',
      diet: ['standard','halal'],
      keto: false,
      protein_source: 'tuna',
      prep_time_min: 10,
      base: { calories: 700, protein_g: 52, carbs_g: 58, fat_g: 28 },
      ingredients: ['200g tinned tuna','1 large wrap','1/2 avocado','mixed leaves','light mayo','lemon'],
    },
    {
      name: 'Lentil & Vegetable Soup',
      diet: ['standard','vegetarian','vegan','halal'],
      keto: false,
      protein_source: 'lentils',
      prep_time_min: 25,
      base: { calories: 700, protein_g: 30, carbs_g: 98, fat_g: 14 },
      ingredients: ['200g red lentils','mixed root vegetables','2 slices wholegrain bread','olive oil','cumin','paprika'],
    },
    {
      name: 'Quinoa & Roasted Vegetable Bowl',
      diet: ['standard','vegetarian','halal','gluten_free'],
      keto: false,
      protein_source: 'quinoa',
      prep_time_min: 25,
      base: { calories: 700, protein_g: 26, carbs_g: 82, fat_g: 30 },
      ingredients: ['180g cooked quinoa','courgette','peppers','red onion','50g feta cheese','2 tbsp tahini'],
    },
    {
      name: 'Salmon & Sweet Potato',
      diet: ['standard','halal','gluten_free'],
      keto: false,
      protein_source: 'salmon',
      prep_time_min: 30,
      base: { calories: 700, protein_g: 46, carbs_g: 60, fat_g: 26 },
      ingredients: ['180g salmon fillet','200g sweet potato','tenderstem broccoli','olive oil','lemon','dill'],
    },
    {
      name: 'Turkey Mince Stuffed Peppers',
      diet: ['standard','halal','gluten_free'],
      keto: false,
      protein_source: 'turkey',
      prep_time_min: 35,
      base: { calories: 700, protein_g: 58, carbs_g: 62, fat_g: 18 },
      ingredients: ['200g turkey mince','2 bell peppers','120g cooked rice','passata','30g mozzarella','mixed herbs'],
    },
    {
      name: 'Chicken Caesar Salad',
      diet: ['standard','halal','gluten_free','keto'],
      keto: true,
      protein_source: 'chicken',
      prep_time_min: 15,
      base: { calories: 700, protein_g: 68, carbs_g: 8, fat_g: 44 },
      ingredients: ['200g chicken breast','romaine lettuce','40g parmesan','caesar dressing','anchovy fillets'],
    },
  ],

  dinner: [
    {
      name: 'Grilled Chicken Thighs & Roasted Veg',
      diet: ['standard','halal','gluten_free','keto'],
      keto: true,
      protein_source: 'chicken',
      prep_time_min: 35,
      base: { calories: 600, protein_g: 44, carbs_g: 20, fat_g: 36 },
      ingredients: ['200g chicken thighs','courgette','cherry tomatoes','asparagus','olive oil','mixed herbs'],
    },
    {
      name: 'Beef Stir-Fry & Rice',
      diet: ['standard','halal'],
      keto: false,
      protein_source: 'beef',
      prep_time_min: 20,
      base: { calories: 600, protein_g: 46, carbs_g: 54, fat_g: 18 },
      ingredients: ['180g lean beef strips','120g cooked jasmine rice','mixed stir-fry veg','soy sauce','ginger','sesame oil'],
    },
    {
      name: 'Baked Salmon & Asparagus',
      diet: ['standard','halal','gluten_free','keto'],
      keto: true,
      protein_source: 'salmon',
      prep_time_min: 25,
      base: { calories: 600, protein_g: 46, carbs_g: 6, fat_g: 42 },
      ingredients: ['200g salmon fillet','200g asparagus','cherry tomatoes','olive oil','garlic','lemon'],
    },
    {
      name: 'Tofu & Vegetable Curry',
      diet: ['standard','vegetarian','vegan','halal','gluten_free'],
      keto: false,
      protein_source: 'tofu',
      prep_time_min: 25,
      base: { calories: 600, protein_g: 28, carbs_g: 72, fat_g: 22 },
      ingredients: ['200g firm tofu','spinach','mixed vegetables','100ml coconut milk','curry paste','100g basmati rice'],
    },
    {
      name: 'Turkey Mince & Pasta',
      diet: ['standard','halal'],
      keto: false,
      protein_source: 'turkey',
      prep_time_min: 25,
      base: { calories: 600, protein_g: 54, carbs_g: 64, fat_g: 10 },
      ingredients: ['200g turkey mince','80g dry penne pasta','passata','garlic','onion','mixed herbs','parmesan'],
    },
    {
      name: 'Prawn & Quinoa Bowl',
      diet: ['standard','halal','gluten_free'],
      keto: false,
      protein_source: 'prawns',
      prep_time_min: 20,
      base: { calories: 600, protein_g: 48, carbs_g: 52, fat_g: 18 },
      ingredients: ['200g king prawns','150g cooked quinoa','roasted peppers','spinach','garlic butter','lemon'],
    },
    {
      name: 'Lentil Dhal',
      diet: ['standard','vegetarian','vegan','halal','gluten_free'],
      keto: false,
      protein_source: 'lentils',
      prep_time_min: 30,
      base: { calories: 600, protein_g: 28, carbs_g: 88, fat_g: 12 },
      ingredients: ['200g red lentils','100g brown rice','coconut milk','spinach','turmeric','cumin','garam masala'],
    },
  ],

  snack: [
    {
      name: 'Greek Yogurt & Berries',
      diet: ['standard','vegetarian','halal','gluten_free'],
      keto: false,
      protein_source: 'yogurt',
      prep_time_min: 2,
      base: { calories: 200, protein_g: 20, carbs_g: 22, fat_g: 2 },
      ingredients: ['200g Greek yogurt','80g mixed berries','1 tsp honey'],
    },
    {
      name: 'Rice Cakes & Peanut Butter',
      diet: ['standard','vegetarian','vegan','halal','gluten_free'],
      keto: false,
      protein_source: 'nuts',
      prep_time_min: 2,
      base: { calories: 200, protein_g: 7, carbs_g: 22, fat_g: 9 },
      ingredients: ['3 rice cakes','2 tbsp peanut butter'],
    },
    {
      name: 'Cottage Cheese & Pineapple',
      diet: ['standard','vegetarian','halal','gluten_free'],
      keto: false,
      protein_source: 'cottage_cheese',
      prep_time_min: 2,
      base: { calories: 200, protein_g: 22, carbs_g: 18, fat_g: 4 },
      ingredients: ['150g cottage cheese','80g pineapple chunks'],
    },
    {
      name: 'Protein Bar',
      diet: ['standard','vegetarian','halal'],
      keto: false,
      protein_source: 'protein_bar',
      prep_time_min: 0,
      base: { calories: 200, protein_g: 20, carbs_g: 22, fat_g: 7 },
      ingredients: ['1 protein bar (20g protein)'],
    },
    {
      name: 'Hard-Boiled Eggs',
      diet: ['standard','vegetarian','halal','gluten_free','keto'],
      keto: true,
      protein_source: 'eggs',
      prep_time_min: 10,
      base: { calories: 200, protein_g: 14, carbs_g: 2, fat_g: 14 },
      ingredients: ['2 hard-boiled eggs','salt & pepper'],
    },
    {
      name: 'Cheese & Almonds',
      diet: ['standard','vegetarian','halal','gluten_free','keto'],
      keto: true,
      protein_source: 'dairy',
      prep_time_min: 2,
      base: { calories: 200, protein_g: 10, carbs_g: 4, fat_g: 16 },
      ingredients: ['35g cheddar cheese','20g almonds'],
    },
  ],
};

// Flat registry for swap lookups (name → meal)
const MEAL_REGISTRY = new Map();
for (const slot of Object.keys(FOOD_DB)) {
  for (const meal of FOOD_DB[slot]) {
    MEAL_REGISTRY.set(meal.name, { ...meal, slot });
  }
}

// ── Diet filtering ────────────────────────────────────────────────────────────
function isCompatible(meal, dietType) {
  if (!dietType || dietType === 'standard') return true;
  if (dietType === 'keto') return meal.keto === true;
  return meal.diet.includes(dietType);
}

// ── Macro scaling ─────────────────────────────────────────────────────────────
// Scale base macros proportionally so calories hit the slot target exactly.
function scaleMeal(meal, slot, targetCalories) {
  const scale = targetCalories / meal.base.calories;
  return {
    slot,
    name:          meal.name,
    calories:      targetCalories,
    protein_g:     Math.round(meal.base.protein_g * scale),
    carbs_g:       Math.round(meal.base.carbs_g   * scale),
    fat_g:         Math.round(meal.base.fat_g     * scale),
    prep_time_min: meal.prep_time_min,
    ingredients:   meal.ingredients,
  };
}

// ── Meal selection ────────────────────────────────────────────────────────────
// Deterministic: uses dayIndex as rotation offset so each day gets a different meal.
function selectMeal(slot, dayIndex, dietType, dislikes, excludeName) {
  const pool = FOOD_DB[slot] || [];

  let filtered = pool.filter(m => isCompatible(m, dietType));

  if (dislikes?.length) {
    const dl = dislikes.map(d => d.toLowerCase());
    filtered = filtered.filter(m => !dl.some(d => m.name.toLowerCase().includes(d)));
  }

  if (filtered.length === 0) filtered = pool; // fallback: ignore diet filter

  // Exclude the meal being swapped out
  const swapPool = excludeName
    ? filtered.filter(m => m.name !== excludeName)
    : filtered;
  const source = swapPool.length > 0 ? swapPool : filtered;

  return source[dayIndex % source.length];
}

// ── Shopping list ─────────────────────────────────────────────────────────────
const INGREDIENT_CATEGORIES = {
  proteins:   /chicken|beef|turkey|salmon|tuna|prawns|eggs?|tofu|lentils|protein|cottage cheese|yogurt|whey/i,
  carbs:      /oats?|rice|pasta|bread|quinoa|wrap|potato|granola|rice cake|penne|basmati|jasmine|sourdough/i,
  vegetables: /broccoli|asparagus|spinach|tomato|pepper|mixed veg|salad|lettuce|mushroom|onion|garlic|courgette|pineapple|berries|banana|avocado/i,
  fats:       /olive oil|peanut butter|almond|tahini|butter|cheese|cheddar|feta|mayo|coconut milk|parmesan|mozzarella|dressing/i,
};

function categorise(ingredient) {
  for (const [cat, re] of Object.entries(INGREDIENT_CATEGORIES)) {
    if (re.test(ingredient)) return cat;
  }
  return 'other';
}

function buildShoppingList(dayMeals) {
  const lists = { proteins: new Set(), carbs: new Set(), vegetables: new Set(), fats: new Set(), other: new Set() };

  for (const dayData of dayMeals) {
    for (const meal of dayData.meals) {
      const original = MEAL_REGISTRY.get(meal.name);
      if (!original) continue;
      for (const ing of original.ingredients) {
        lists[categorise(ing)].add(ing);
      }
    }
  }

  return {
    proteins:   [...lists.proteins],
    carbs:      [...lists.carbs],
    vegetables: [...lists.vegetables],
    fats:       [...lists.fats],
    other:      [...lists.other],
  };
}

// ── Day builder ───────────────────────────────────────────────────────────────
function buildDay(dayName, dayIndex, targetCalories, profile) {
  const { diet_type, food_dislikes } = profile;
  const slots = ['breakfast','lunch','dinner','snack'];
  const meals = [];

  for (const slot of slots) {
    const slotCalories = Math.round(targetCalories * SLOT_PCT[slot]);
    const meal         = selectMeal(slot, dayIndex, diet_type, food_dislikes, null);
    meals.push(scaleMeal(meal, slot, slotCalories));
  }

  const daily_totals = {
    calories:  meals.reduce((s, m) => s + m.calories,  0),
    protein_g: meals.reduce((s, m) => s + m.protein_g, 0),
    carbs_g:   meals.reduce((s, m) => s + m.carbs_g,   0),
    fat_g:     meals.reduce((s, m) => s + m.fat_g,     0),
  };

  return { day: dayName, meals, daily_totals };
}

// ── Target-driven meal generator ─────────────────────────────────────────────
// POST /api/meals — self-contained, no profile required.
// Input: { user_id, calories_target, protein_target, meals_per_day }
// Output: { meals: [{ name, calories, protein, example_foods }] }
// Deterministic. No AI. No external APIs.

const MEAL_TEMPLATES = {
  3: ['Breakfast', 'Lunch', 'Dinner'],
  4: ['Breakfast', 'Lunch', 'Dinner', 'Snack'],
  5: ['Breakfast', 'Lunch', 'Afternoon Snack', 'Dinner', 'Evening Snack'],
};

// Simple example foods per meal slot — portable, no API needed
const EXAMPLE_FOODS = {
  'Breakfast':        ['eggs', 'oats', 'fruit'],
  'Lunch':            ['chicken', 'rice', 'vegetables'],
  'Dinner':           ['salmon', 'sweet potato', 'greens'],
  'Snack':            ['protein shake', 'almonds', 'berries'],
  'Afternoon Snack':  ['cottage cheese', 'rice cakes', 'berries'],
  'Evening Snack':    ['Greek yogurt', 'almonds'],
};

const generateFromTargets = ({ user_id, calories_target, protein_target, meals_per_day }) => {
  // ── Validation ────────────────────────────────────────────────────────────
  const errors = [];
  if (!user_id)          errors.push('user_id');
  if (!calories_target)  errors.push('calories_target');
  if (!protein_target)   errors.push('protein_target');
  if (!meals_per_day)    errors.push('meals_per_day');
  if (errors.length) {
    return { error: 'validation_failed', missing_fields: errors, message: 'Required fields missing.' };
  }

  const count = Math.min(5, Math.max(3, parseInt(meals_per_day, 10)));
  const cals  = Math.round(Number(calories_target));
  const prot  = Math.round(Number(protein_target));

  if (cals <= 0)  return { error: 'validation_failed', message: 'calories_target must be greater than 0.' };
  if (prot <= 0)  return { error: 'validation_failed', message: 'protein_target must be greater than 0.' };

  const names = MEAL_TEMPLATES[count];

  // ── Even split — last meal absorbs rounding remainder ─────────────────────
  const perMealCals = Math.floor(cals / count);
  const perMealProt = Math.floor(prot / count);
  const calRemainder  = cals - perMealCals  * count;
  const protRemainder = prot - perMealProt * count;

  const meals = names.map((name, i) => ({
    name,
    calories:      perMealCals  + (i === count - 1 ? calRemainder  : 0),
    protein:       perMealProt  + (i === count - 1 ? protRemainder : 0),
    example_foods: EXAMPLE_FOODS[name] || ['protein source', 'carb source', 'vegetables'],
  }));

  return { meals };
};

// ── Public API ────────────────────────────────────────────────────────────────

const generate = async ({ user_id, week_start }) => {
  const profile = getProfile(user_id);
  if (!profile) {
    return { error: 'profile_not_found', message: 'No profile found. Complete onboarding before generating a meal plan.' };
  }

  const days          = TIER_DAYS[profile.tier] ?? TIER_DAYS.mid;
  const macros        = computeMacros(profile.target_calories, profile.goal, profile.weight_kg);
  const daily_targets = {
    calories:  profile.target_calories,
    protein_g: macros.protein_g,
    carbs_g:   macros.carbs_g,
    fat_g:     macros.fat_g,
  };

  const dayEntries = ALL_DAYS
    .slice(0, days)
    .map((name, i) => buildDay(name, i, profile.target_calories, profile));

  const meal_plan = {
    week_start,
    daily_targets,
    days:          dayEntries,
    shopping_list: buildShoppingList(dayEntries),
  };

  PLAN_CACHE.set(`${user_id}:${week_start}`, meal_plan);
  return { meal_plan };
};

const swap = async ({ user_id, week_start, day, slot, reason }) => {
  const profile = getProfile(user_id);
  if (!profile) {
    return { error: 'profile_not_found', message: 'No profile found.' };
  }

  // Find current meal name from cache to exclude it from swap pool
  const cachedPlan   = PLAN_CACHE.get(`${user_id}:${week_start}`);
  const dayIndex     = ALL_DAYS.findIndex(d => d.toLowerCase() === day.toLowerCase());
  let   currentName  = null;

  if (cachedPlan) {
    const dayData = cachedPlan.days?.find(d => d.day.toLowerCase() === day.toLowerCase());
    currentName   = dayData?.meals?.find(m => m.slot === slot)?.name || null;
  }

  const swapIndex    = dayIndex >= 0 ? dayIndex + 10 : 10; // offset to get a different meal
  const newMeal      = selectMeal(slot, swapIndex, profile.diet_type, profile.food_dislikes, currentName);
  const slotCalories = Math.round(profile.target_calories * (SLOT_PCT[slot] || 0.25));
  const scaled       = scaleMeal(newMeal, slot, slotCalories);

  // Update cache so future swaps are aware
  if (cachedPlan) {
    const dayData = cachedPlan.days?.find(d => d.day.toLowerCase() === day.toLowerCase());
    if (dayData) {
      const idx = dayData.meals?.findIndex(m => m.slot === slot);
      if (idx !== -1) dayData.meals[idx] = scaled;
    }
  }

  return { swapped_slot: { day, slot, meal: scaled } };
};

module.exports = { generate, swap, generateFromTargets };
