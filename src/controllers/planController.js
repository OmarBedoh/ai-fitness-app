// Plan controller
// Ref: shared/api-surface.md → POST /plan/generate
// Ref: skills/plan-generator/SKILL.md

const planService = require('../services/planService');

const generate = async (req, res, next) => {
  try {
    const { user_id } = req.body;

    if (!user_id) {
      return res.status(400).json({
        error: 'validation_failed',
        message: 'user_id is required.'
      });
    }

    const result = await planService.generate({ user_id });
    res.json(result);
  } catch (err) {
    next(err);
  }
};

module.exports = { generate };
