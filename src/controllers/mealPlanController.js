// Meal plan controller
// Ref: shared/api-surface.md → POST /meal-plan/generate, POST /meal-plan/swap

const mealPlanService = require('../services/mealPlanService');

const ok   = (res, data)            => res.json({ success: true,  data,  error: null });
const fail = (res, status, message) => res.status(status).json({ success: false, data: null, error: message });

const VALID_DAYS  = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const VALID_SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'];

const generate = async (req, res, next) => {
  try {
    const { user_id, week_start } = req.body;

    if (!user_id || !week_start) {
      return fail(res, 400, 'user_id and week_start (ISO-8601 Monday date) are required.');
    }

    const result = await mealPlanService.generate({ user_id, week_start });

    if (result.error) {
      return fail(res, result.error === 'profile_not_found' ? 404 : 400, result.message || result.error);
    }

    return ok(res, result);
  } catch (err) {
    next(err);
  }
};

const swap = async (req, res, next) => {
  try {
    const { user_id, week_start, day, slot, reason } = req.body;

    if (!user_id || !week_start || !day || !slot) {
      return fail(res, 400, 'user_id, week_start, day, and slot are required.');
    }

    if (!VALID_DAYS.includes(day)) {
      return fail(res, 400, `day must be one of: ${VALID_DAYS.join(', ')}.`);
    }

    if (!VALID_SLOTS.includes(slot)) {
      return fail(res, 400, `slot must be one of: ${VALID_SLOTS.join(', ')}.`);
    }

    const result = await mealPlanService.swap({ user_id, week_start, day, slot, reason });

    if (result.error) {
      return fail(res, result.error === 'profile_not_found' ? 404 : 400, result.message || result.error);
    }

    return ok(res, result);
  } catch (err) {
    next(err);
  }
};

const generateFromTargets = (req, res, next) => {
  try {
    const { user_id, calories_target, protein_target, meals_per_day } = req.body;

    const result = mealPlanService.generateFromTargets({ user_id, calories_target, protein_target, meals_per_day });

    if (result.error) {
      return fail(res, 400, result.message || result.error);
    }

    return ok(res, result);
  } catch (err) {
    next(err);
  }
};

module.exports = { generate, swap, generateFromTargets };
