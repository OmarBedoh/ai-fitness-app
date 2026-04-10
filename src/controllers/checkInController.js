// Check-in controller
// Ref: shared/api-surface.md → POST /check-in
// Ref: skills/check-in/SKILL.md

const checkInService = require('../services/checkInService');

const ERROR_STATUS = {
  auth_failed:           401,
  session_not_found:     404,
  profile_not_found:     404,
  invalid_question:      400,
  question_out_of_order: 400,
};

const submit = async (req, res, next) => {
  try {
    const { user_id, question_id, answer, session_token } = req.body;

    // session_token is required only for calls after the first
    if (!user_id || !question_id || !answer) {
      return res.status(400).json({
        error:   'validation_failed',
        message: 'user_id, question_id, and answer are required.',
      });
    }

    const result = await checkInService.processAnswer({ user_id, question_id, answer, session_token });

    if (result.error) {
      return res.status(ERROR_STATUS[result.error] || 400).json(result);
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
};

module.exports = { submit };
