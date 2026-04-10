const { Router } = require('express');
const coachController = require('../controllers/coachController');
const authenticate = require('../middleware/authenticate');
const tierGate = require('../middleware/tierGate');
const rateLimiter = require('../middleware/rateLimiter');

const router = Router();

// POST /api/coach/message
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
