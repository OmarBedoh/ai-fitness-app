const { Router } = require('express');
const pipelineService = require('../services/pipelineService');

const router = Router();

const SAMPLE_INPUT = {
  user_id: 'test_user_001',
  check_in_input: {
    weight:   84.2,
    calories: 2400,
    steps:    7200,
    sleep:    6.5,
    notes:    'Felt good this week',
  },
  goal:         'fat_loss',
  experience:   'intermediate',
  days_per_week: 4,
  meals_per_day: 4,
};

// GET /api/test/full
// Runs the full pipeline with hardcoded sample data and returns the result.
router.get('/full', async (req, res, next) => {
  try {
    console.log('\n── PIPELINE TEST ─────────────────────────────');
    console.log('Input:', JSON.stringify(SAMPLE_INPUT, null, 2));

    const result = await pipelineService.run(SAMPLE_INPUT);

    console.log('\nOutput:', JSON.stringify(result, null, 2));
    console.log('── END ───────────────────────────────────────\n');

    res.json({ success: true, data: result, error: null });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
