'use strict';

// Stripe billing controller — webhook handler.
// Ref: rules/security.md → Stripe Integration
//
// Events handled:
//   checkout.session.completed    → activate subscription, update user tier
//   customer.subscription.deleted → downgrade to free
//   invoice.payment_failed        → grace period 3 days → downgrade
//
// Stripe-Signature header MUST be verified before processing any event.

const stripe        = require('stripe');
const { updateProfile, getProfile } = require('../services/profileStore');

// Map Stripe price/product metadata to internal tier names.
// Production: store price_id → tier mapping in env vars or DB.
const PRICE_TIER_MAP = {
  [process.env.STRIPE_PRICE_MID]:     'mid',
  [process.env.STRIPE_PRICE_PREMIUM]: 'premium',
};

function resolveTierFromSession(session) {
  const lineItems = session?.metadata?.tier;
  if (lineItems) return lineItems;
  // Fallback: check price_id in metadata
  const priceId = session?.metadata?.price_id;
  return PRICE_TIER_MAP[priceId] || 'mid';
}

const webhook = (req, res) => {
  const sig    = req.headers['stripe-signature'];
  const secret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!secret) {
    console.error('[billing] STRIPE_WEBHOOK_SECRET not set — webhook rejected.');
    return res.status(500).json({ error: 'Webhook secret not configured.' });
  }

  let event;
  try {
    event = stripe(process.env.STRIPE_SECRET_KEY).webhooks.constructEvent(
      req.body,   // raw Buffer — requires express.raw() before this route
      sig,
      secret
    );
  } catch (err) {
    console.error(`[billing] Stripe signature verification failed: ${err.message}`);
    return res.status(400).json({ error: `Webhook signature verification failed.` });
  }

  const data = event.data.object;

  switch (event.type) {
    // User completes Stripe Checkout → activate tier
    case 'checkout.session.completed': {
      const userId = data.client_reference_id || data.metadata?.user_id;
      const tier   = resolveTierFromSession(data);

      if (userId) {
        const profile = getProfile(userId);
        if (profile) {
          updateProfile(userId, { tier, subscription_status: 'active' });
          console.log(`[billing] Activated tier=${tier} for user=${userId}`);
        }
      }
      break;
    }

    // Subscription cancelled → downgrade to free
    case 'customer.subscription.deleted': {
      const userId = data.metadata?.user_id;
      if (userId) {
        updateProfile(userId, { tier: 'free', subscription_status: 'cancelled' });
        console.log(`[billing] Downgraded to free for user=${userId}`);
      }
      break;
    }

    // Payment failed → set grace period flag (3 days before downgrade)
    // Production: schedule a job to downgrade after 3 days if not resolved.
    case 'invoice.payment_failed': {
      const userId = data.metadata?.user_id;
      if (userId) {
        updateProfile(userId, { subscription_status: 'past_due' });
        console.log(`[billing] Payment failed — grace period started for user=${userId}`);
      }
      break;
    }

    default:
      // Ignore unhandled event types
      break;
  }

  // Acknowledge receipt to Stripe
  res.json({ received: true });
};

module.exports = { webhook };
