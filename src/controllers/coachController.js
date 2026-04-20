// Coach controller
// Ref: shared/api-surface.md → POST /coach/message

const coachService = require('../services/coachService');

const ok   = (res, data)            => res.json({ success: true,  data,  error: null });
const fail = (res, status, message) => res.status(status).json({ success: false, data: null, error: message });

// POST /api/coach/message — conversational chat via Claude API
const message = async (req, res, next) => {
  try {
    const { user_id, session_id, message: userMessage, role } = req.body;

    if (!user_id || !session_id || !userMessage || role !== 'user') {
      return fail(res, 400, 'user_id, session_id, message, and role: "user" are required.');
    }

    const result = await coachService.respond({ user_id, session_id, message: userMessage });

    if (result.error) {
      return fail(res, result.error === 'profile_not_found' ? 404 : 400, result.message || result.error);
    }

    return ok(res, result);
  } catch (err) {
    next(err);
  }
};

// POST /api/coach — rule-based coaching feedback from check-in + plan + meal data
const feedback = async (req, res, next) => {
  try {
    const { user_id, check_in, plan, meals } = req.body;

    const result = await coachService.generateCoachFeedback({ user_id, check_in, plan, meals });

    if (result.error) {
      return fail(res, 400, result.message || result.error);
    }

    return ok(res, result);
  } catch (err) {
    next(err);
  }
};

module.exports = { message, feedback };
