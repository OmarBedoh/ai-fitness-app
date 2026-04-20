const { Router } = require('express');
const planController = require('../controllers/planController');
const authenticate = require('../middleware/authenticate');
const mockAuth     = require('../middleware/mockAuth');
const tierGate = require('../middleware/tierGate');
const rateLimiter = require('../middleware/rateLimiter');

const router = Router();

// POST /api/plan/generate
// Feature: static_plan — all tiers
// Ref: shared/api-surface.md → POST /plan/generate
router.post(
  '/generate',
  authenticate,
  tierGate('static_plan'),
  rateLimiter,
  planController.generate
);

// POST /api/plan
// Check-in driven plan update — deterministic, no AI.
// Feature: progression (mid + premium)
// Input: { user_id, goal, experience, days_per_week, check_in: { progress_score, adherence_score, recommendation } }
router.post(
  '/',
  mockAuth,
  tierGate('progression'),
  rateLimiter,
  planController.generateFromCheckIn
);

module.exports = router;
