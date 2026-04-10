// Form analysis controller
// Ref: shared/api-surface.md → POST /form/analyze
// Ref: skills/form-analysis/SKILL.md

const formService = require('../services/formService');

// Form analysis is text-based only. media_url is accepted but ignored by the service.
const analyze = async (req, res, next) => {
  try {
    const { user_id, exercise, description } = req.body;

    if (!user_id || !exercise) {
      return res.status(400).json({
        error: 'validation_failed',
        message: 'user_id and exercise are required.',
      });
    }

    const result = formService.analyze({ user_id, exercise, description });
    res.json(result);
  } catch (err) {
    next(err);
  }
};

module.exports = { analyze };
