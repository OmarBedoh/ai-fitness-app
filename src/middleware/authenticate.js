'use strict';

// authenticate middleware — JWT verification.
// Ref: rules/security.md → Authentication + API Security
// Verifies Bearer token, attaches { user_id, tier, subscription_status } to req.user.

const jwt = require('jsonwebtoken');

const authenticate = (req, res, next) => {
  const authHeader = req.headers['authorization'];

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error:   'auth_failed',
      message: 'Authorization header missing or malformed.',
    });
  }

  const token = authHeader.split(' ')[1];

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    // Fallback for development when JWT_SECRET is not set
    req.user = {
      user_id:              'dev_user',
      tier:                 process.env.MOCK_USER_TIER || 'free',
      subscription_status:  'active',
    };
    return next();
  }

  try {
    const decoded = jwt.verify(token, jwtSecret);
    req.user = {
      user_id:             decoded.user_id,
      tier:                decoded.tier                || 'free',
      subscription_status: decoded.subscription_status || 'active',
    };
    next();
  } catch (err) {
    const expired = err.name === 'TokenExpiredError';
    return res.status(401).json({
      error:   'auth_failed',
      message: expired ? 'Token expired. Refresh your session.' : 'Invalid token.',
    });
  }
};

module.exports = authenticate;
