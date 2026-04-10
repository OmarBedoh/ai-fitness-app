const { Router } = require('express');
const checkInController = require('../controllers/checkInController');
const authenticate = require('../middleware/authenticate');
const tierGate = require('../middleware/tierGate');
const rateLimiter = require('../middleware/rateLimiter');

const router = Router();

// POST /api/check-in
// Feature: check_in — mid + premium
// Ref: shared/api-surface.md → POST /check-in
router.post(
  '/',
  authenticate,
  tierGate('check_in'),
  rateLimiter,
  checkInController.submit
);

module.exports = router;
