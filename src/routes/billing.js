const { Router }           = require('express');
const billingController    = require('../controllers/billingController');

const router = Router();

// POST /api/billing/webhook
// Stripe sends raw body — must NOT pass through express.json().
// express.raw() is applied in app.js for this path specifically.
// Ref: rules/security.md → Stripe Integration → Webhooks must verify Stripe-Signature header
router.post('/webhook', billingController.webhook);

module.exports = router;
