'use strict';

// mockAuth — lightweight auth for frontend simulation.
// Reads user_id from x-user-id header first, falls back to req.body.user_id.
// Sets req.user so downstream middleware (tierGate, rateLimiter) works unchanged:
//   req.user.id      — dispatch spec
//   req.user.user_id — compat alias for tierGate / rateLimiter
//   req.user.tier    — controlled via MOCK_USER_TIER env var (default: premium)
// NOT for production. No token validation.

const mockAuth = (req, res, next) => {
  const user_id = req.headers['x-user-id'] || req.body?.user_id;

  if (!user_id) {
    return res.status(400).json({ success: false, data: null, error: 'user_id required' });
  }

  req.user = {
    id:                  user_id,
    user_id:             user_id,
    tier:                process.env.MOCK_USER_TIER || 'premium',
    subscription_status: 'active',
  };

  next();
};

module.exports = mockAuth;
