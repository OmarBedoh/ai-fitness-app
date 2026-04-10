const { Router } = require('express');
const planController = require('../controllers/planController');
const authenticate = require('../middleware/authenticate');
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

module.exports = router;
