const { Router } = require('express');
const checkInController = require('../controllers/checkInController');
const authenticate = require('../middleware/authenticate');
const mockAuth     = require('../middleware/mockAuth');
const tierGate = require('../middleware/tierGate');
const rateLimiter = require('../middleware/rateLimiter');

const router = Router();

// POST /api/check-in
// Conversational Q&A check-in (session-based, 8 questions).
// Feature: check_in — mid + premium
// Ref: shared/api-surface.md → POST /check-in
router.post(
  '/',
  mockAuth,
  tierGate('check_in'),
  rateLimiter,
  checkInController.submit
);

// POST /api/check-in/log
// Direct single-shot check-in. No session required.
// Input:  { user_id, weight, calories, steps, sleep, notes }
// Output: { success, progress_score, adherence_score, recommendation }
// Feature: check_in — mid + premium
router.post(
  '/log',
  authenticate,
  tierGate('check_in'),
  rateLimiter,
  checkInController.log
);

module.exports = router;
