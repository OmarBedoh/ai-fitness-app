'use strict';

// Shared nutrition math.
// Ref: rules/nutrition.md → Macro Split by Goal + Protein Floor
// Used by: planService (nutrition plan), mealPlanService (daily targets)

const MACRO_SPLITS = {
  fat_loss:        { protein: 0.35, carbs: 0.35, fat: 0.30 },
  muscle_gain:     { protein: 0.30, carbs: 0.45, fat: 0.25 },
  strength:        { protein: 0.30, carbs: 0.40, fat: 0.30 },
  general_fitness: { protein: 0.25, carbs: 0.45, fat: 0.30 },
};

/**
 * Compute macro targets from calorie goal, adjusting for the protein floor.
 * Ref: rules/nutrition.md → Protein Floor (non-negotiable): 2.2g/kg
 *
 * @param {number} targetCalories - daily calorie target (kcal)
 * @param {string} goal           - fat_loss | muscle_gain | strength | general_fitness
 * @param {number} weightKg       - bodyweight in kg
 * @returns {{ protein_g: number, carbs_g: number, fat_g: number }}
 */
function computeMacros(targetCalories, goal, weightKg) {
  const split = MACRO_SPLITS[goal] || MACRO_SPLITS.general_fitness;

  let protein_g = Math.round((targetCalories * split.protein) / 4);
  let carbs_g   = Math.round((targetCalories * split.carbs)   / 4);
  let fat_g     = Math.round((targetCalories * split.fat)     / 9);

  // Protein floor: 2.2g/kg — override and reduce fat to compensate
  const floor = Math.round(weightKg * 2.2);
  if (protein_g < floor) {
    const extraKcal = (floor - protein_g) * 4;
    protein_g = floor;
    fat_g = Math.max(0, fat_g - Math.round(extraKcal / 9));
  }

  return { protein_g, carbs_g, fat_g };
}

module.exports = { computeMacros };
