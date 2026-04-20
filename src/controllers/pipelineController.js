// Pipeline controller
// Ref: POST /api/pipeline

const pipelineService = require('../services/pipelineService');

const ok   = (res, data)            => res.json({ success: true,  data,  error: null });
const fail = (res, status, message) => res.status(status).json({ success: false, data: null, error: message });

const run = async (req, res, next) => {
  try {
    const { user_id, check_in_input, goal, experience, days_per_week, meals_per_day } = req.body;

    const result = await pipelineService.run({
      user_id,
      check_in_input,
      goal,
      experience,
      days_per_week,
      meals_per_day,
    });

    if (result.error) {
      return fail(res, 400, result.message || result.error);
    }

    return ok(res, result);
  } catch (err) {
    next(err);
  }
};

module.exports = { run };
