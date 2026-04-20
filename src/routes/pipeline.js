const { Router } = require('express');
const pipelineController = require('../controllers/pipelineController');
const mockAuth = require('../middleware/mockAuth');
const tierGate = require('../middleware/tierGate');
const rateLimiter = require('../middleware/rateLimiter');

const router = Router();

// POST /api/pipeline
// Runs the full check-in → plan → meals → coach chain in one request.
// Feature: progression (mid + premium) — full feedback loop requires check-in access.
// Input: { user_id, check_in_input, goal, experience, days_per_week, meals_per_day }
router.post(
  '/',
  mockAuth,
  tierGate('progression'),
  rateLimiter,
  pipelineController.run
);

module.exports = router;
