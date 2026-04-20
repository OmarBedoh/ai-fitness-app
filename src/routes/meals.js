const { Router } = require('express');
const mealPlanController = require('../controllers/mealPlanController');
const mockAuth = require('../middleware/mockAuth');
const tierGate = require('../middleware/tierGate');
const rateLimiter = require('../middleware/rateLimiter');

const router = Router();

// POST /api/meals
// Target-driven meal plan — converts calories + protein targets into structured meals.
// Feature: meal_plan_basic (mid + premium)
// Input: { user_id, calories_target, protein_target, meals_per_day }
router.post(
  '/',
  mockAuth,
  tierGate('meal_plan_basic'),
  rateLimiter,
  mealPlanController.generateFromTargets
);

module.exports = router;
