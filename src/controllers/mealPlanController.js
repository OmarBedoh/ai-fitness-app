// Meal plan controller
// Ref: shared/api-surface.md → POST /meal-plan/generate, POST /meal-plan/swap
// Ref: skills/meal-planner/SKILL.md

const mealPlanService = require('../services/mealPlanService');

const VALID_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const VALID_SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'];

const generate = async (req, res, next) => {
  try {
    const { user_id, week_start } = req.body;

    if (!user_id || !week_start) {
      return res.status(400).json({
        error: 'validation_failed',
        message: 'user_id and week_start (ISO-8601 Monday date) are required.'
      });
    }

    const result = await mealPlanService.generate({ user_id, week_start });
    res.json(result);
  } catch (err) {
    next(err);
  }
};

const swap = async (req, res, next) => {
  try {
    const { user_id, week_start, day, slot, reason } = req.body;

    if (!user_id || !week_start || !day || !slot) {
      return res.status(400).json({
        error: 'validation_failed',
        message: 'user_id, week_start, day, and slot are required.'
      });
    }

    if (!VALID_DAYS.includes(day)) {
      return res.status(400).json({
        error: 'validation_failed',
        message: `day must be one of: ${VALID_DAYS.join(', ')}.`
      });
    }

    if (!VALID_SLOTS.includes(slot)) {
      return res.status(400).json({
        error: 'validation_failed',
        message: `slot must be one of: ${VALID_SLOTS.join(', ')}.`
      });
    }

    const result = await mealPlanService.swap({ user_id, week_start, day, slot, reason });
    res.json(result);
  } catch (err) {
    next(err);
  }
};

module.exports = { generate, swap };
