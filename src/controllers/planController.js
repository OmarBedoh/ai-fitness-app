// Plan controller
// Ref: shared/api-surface.md → POST /plan/generate

const planService = require('../services/planService');

const ok   = (res, data)            => res.json({ success: true,  data,  error: null });
const fail = (res, status, message) => res.status(status).json({ success: false, data: null, error: message });

const STATUS_MAP = {
  profile_not_found: 404,
  validation_failed: 400,
  generation_failed: 500,
};

const generate = async (req, res, next) => {
  try {
    const { user_id } = req.body;

    if (!user_id) {
      return fail(res, 400, 'user_id is required.');
    }

    const result = await planService.generate({ user_id });

    if (result.error) {
      return fail(res, STATUS_MAP[result.error] || 400, result.message || result.error);
    }

    return ok(res, result);
  } catch (err) {
    next(err);
  }
};

const generateFromCheckIn = (req, res, next) => {
  try {
    const { user_id, goal, experience, days_per_week, check_in } = req.body;

    const result = planService.generateFromCheckIn({ user_id, goal, experience, days_per_week, check_in });

    if (result.error) {
      return fail(res, STATUS_MAP[result.error] || 400, result.message || result.error);
    }

    return ok(res, result);
  } catch (err) {
    next(err);
  }
};

module.exports = { generate, generateFromCheckIn };
