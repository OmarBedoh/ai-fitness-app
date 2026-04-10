const { Router } = require('express');
const mealPlanController = require('../controllers/mealPlanController');
const authenticate = require('../middleware/authenticate');
const tierGate = require('../middleware/tierGate');
const rateLimiter = require('../middleware/rateLimiter');

const router = Router();

// POST /api/meal-plan/generate
// Feature: meal_plan_basic (mid) | meal_plan_full (premium)
// Ref: shared/api-surface.md → POST /meal-plan/generate
router.post(
  '/generate',
  authenticate,
  tierGate('meal_plan_basic'),
  rateLimiter,
  mealPlanController.generate
);

// POST /api/meal-plan/swap
// Feature: meal_plan_full — premium only
// Ref: shared/api-surface.md → POST /meal-plan/swap
router.post(
  '/swap',
  authenticate,
  tierGate('meal_plan_full'),
  rateLimiter,
  mealPlanController.swap
);

module.exports = router;
