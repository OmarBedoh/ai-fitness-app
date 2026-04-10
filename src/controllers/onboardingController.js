// Onboarding controller
// Ref: shared/api-surface.md → POST /onboarding
// Ref: rules/onboarding.md → Question Tree

const { startSession, processAnswer } = require('../services/onboardingService');

/**
 * POST /api/onboarding/start
 * Initialise a new onboarding session and return the first question.
 * Body: (none required — user identity comes from req.user)
 */
const start = (req, res, next) => {
  try {
    const { user_id, tier } = req.user;
    const result = startSession(user_id, tier);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/onboarding
 * Submit one answer and receive the next question or the completed profile.
 *
 * Body:
 *   question_id    string   required — e.g. "Q1.1"
 *   answer         string   required — user's raw answer (or "skip")
 *   session_token  string   optional — omit only on the very first answer
 *                           (service creates a new session automatically)
 */
const submit = (req, res, next) => {
  try {
    const { question_id, answer, session_token } = req.body;
    const { user_id, tier } = req.user;

    if (!question_id || answer === undefined || answer === null) {
      return res.status(400).json({
        error: 'validation_failed',
        message: 'question_id and answer are required.',
      });
    }

    const result = processAnswer({
      userId:        user_id,
      questionId:    question_id,
      answer:        String(answer),
      sessionToken:  session_token || null,
      tier,
    });

    // Error states
    if (result.error === 'session_not_found') {
      return res.status(404).json(result);
    }
    if (result.error === 'auth_failed') {
      return res.status(403).json(result);
    }
    if (result.error) {
      return res.status(400).json(result);
    }

    // Validation failure — 422 so the client knows to re-prompt same question
    if (result.validation_error) {
      return res.status(422).json(result);
    }

    // In-progress or complete — both are 200
    res.json(result);
  } catch (err) {
    next(err);
  }
};

module.exports = { start, submit };
