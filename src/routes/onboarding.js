const { Router } = require('express');
const onboardingController = require('../controllers/onboardingController');
const authenticate = require('../middleware/authenticate');
const tierGate = require('../middleware/tierGate');
const rateLimiter = require('../middleware/rateLimiter');

const router = Router();

// POST /api/onboarding/start
// Initialise a new onboarding session — returns first question + session_token.
// Feature: onboarding — all tiers
router.post(
  '/start',
  authenticate,
  tierGate('onboarding'),
  rateLimiter,
  onboardingController.start
);

// POST /api/onboarding
// Submit one answer — returns next question (in-progress) or full profile (complete).
// Feature: onboarding — all tiers
// Ref: shared/api-surface.md → POST /onboarding
router.post(
  '/',
  authenticate,
  tierGate('onboarding'),
  rateLimiter,
  onboardingController.submit
);

module.exports = router;
