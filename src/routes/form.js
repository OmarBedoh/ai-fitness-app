const { Router } = require('express');
const formController = require('../controllers/formController');
const authenticate = require('../middleware/authenticate');
const tierGate = require('../middleware/tierGate');
const rateLimiter = require('../middleware/rateLimiter');

const router = Router();

// POST /api/form/analyze
// Feature: form_analysis — premium only
// Ref: shared/api-surface.md → POST /form/analyze
router.post(
  '/analyze',
  authenticate,
  tierGate('form_analysis'),
  rateLimiter,
  formController.analyze
);

module.exports = router;
