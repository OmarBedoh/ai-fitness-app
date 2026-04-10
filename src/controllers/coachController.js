// Coach controller
// Ref: shared/api-surface.md → POST /coach/message
// Ref: skills/coaching-ai/SKILL.md

const coachService = require('../services/coachService');

const message = async (req, res, next) => {
  try {
    const { user_id, session_id, message: userMessage, role } = req.body;

    if (!user_id || !session_id || !userMessage || role !== 'user') {
      return res.status(400).json({
        error: 'validation_failed',
        message: 'user_id, session_id, message, and role: "user" are required.'
      });
    }

    const result = await coachService.respond({ user_id, session_id, message: userMessage });
    res.json(result);
  } catch (err) {
    next(err);
  }
};

module.exports = { message };
