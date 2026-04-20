const { Router } = require('express');
const coachController = require('../controllers/coachController');
const authenticate = require('../middleware/authenticate');
const tierGate = require('../middleware/tierGate');
const rateLimiter = require('../middleware/rateLimiter');

const router = Router();

// POST /api/coach
// Rule-based coaching feedback from check-in + plan + meal data.
// Feature: coach_chat_limited (mid + premium) — no AI, deterministic.
// Input: { user_id, check_in, plan, meals }
router.post(
  '/',
  authenticate,
  tierGate('coach_chat_limited'),
  rateLimiter,
  coachController.feedback
);

// POST /api/coach/message
// Conversational coach chat via Claude API.
// Feature: coach_chat_limited (mid) | coach_chat_unlimited (premium)
// Ref: shared/api-surface.md → POST /coach/message
router.post(
  '/message',
  authenticate,
  tierGate('coach_chat_limited'),
  rateLimiter,
  coachController.message
);

module.exports = router;
