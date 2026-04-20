// Check-in controller
// Ref: shared/api-surface.md → POST /check-in

const checkInService = require('../services/checkInService');
const { saveCheckIn, getPreviousCheckIn } = require('../services/checkInStore');
const { evaluate } = require('../services/checkInEngine');

const ok   = (res, data)            => res.json({ success: true,  data,  error: null });
const fail = (res, status, message) => res.status(status).json({ success: false, data: null, error: message });

const ERROR_STATUS = {
  auth_failed:           401,
  session_not_found:     404,
  profile_not_found:     404,
  invalid_question:      400,
  question_out_of_order: 400,
};

// POST /api/check-in — conversational Q&A flow (session-based)
const submit = async (req, res, next) => {
  try {
    const { user_id, question_id, answer, session_token } = req.body;

    if (!user_id || !question_id || !answer) {
      return fail(res, 400, 'user_id, question_id, and answer are required.');
    }

    const result = await checkInService.processAnswer({ user_id, question_id, answer, session_token });

    if (result.error) {
      return fail(res, ERROR_STATUS[result.error] || 400, result.message || result.error);
    }

    return ok(res, result);
  } catch (err) {
    next(err);
  }
};

// POST /api/check-in/log — direct single-shot check-in
const log = (req, res) => {
  const { user_id, weight, calories, steps, sleep, notes } = req.body;

  const missing = ['user_id', 'weight', 'calories', 'steps', 'sleep']
    .filter(f => req.body[f] == null || req.body[f] === '');

  if (missing.length > 0) {
    return fail(res, 400, `Missing required fields: ${missing.join(', ')}.`);
  }

  const current = {
    user_id,
    weight:   parseFloat(weight),
    calories: parseInt(calories, 10),
    steps:    parseInt(steps, 10),
    sleep:    parseFloat(sleep),
    notes:    notes ?? '',
  };

  if (isNaN(current.weight)   || current.weight < 30    || current.weight > 300)   return fail(res, 400, 'weight must be between 30–300 kg.');
  if (isNaN(current.calories) || current.calories < 0   || current.calories > 10000) return fail(res, 400, 'calories must be between 0–10000.');
  if (isNaN(current.steps)    || current.steps < 0      || current.steps > 100000)  return fail(res, 400, 'steps must be between 0–100000.');
  if (isNaN(current.sleep)    || current.sleep < 0      || current.sleep > 24)      return fail(res, 400, 'sleep must be between 0–24 hours.');

  const previous = getPreviousCheckIn(user_id);
  saveCheckIn(user_id, current);
  const { progress_score, adherence_score, recommendation } = evaluate(current, previous);

  return ok(res, { progress_score, adherence_score, recommendation });
};

module.exports = { submit, log };
