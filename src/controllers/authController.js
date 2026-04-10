'use strict';

// Auth controller — JWT implementation.
// Ref: rules/security.md → Authentication (JWT, 1hr access / 30 day refresh)
// Token payload: { user_id, tier, subscription_status }
// Signing key: JWT_SECRET environment variable

const jwt = require('jsonwebtoken');

const ACCESS_TTL  = '1h';
const REFRESH_TTL = '30d';

function secret() {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error('JWT_SECRET environment variable is required.');
  return s;
}

function issueTokens(user_id, tier = 'free') {
  const payload = { user_id, tier, subscription_status: 'active' };
  return {
    token:         jwt.sign(payload, secret(), { expiresIn: ACCESS_TTL }),
    refresh_token: jwt.sign({ user_id }, secret(), { expiresIn: REFRESH_TTL }),
    expires_in:    3600,
  };
}

// POST /api/auth/register
// Production: create user record in DB, hash password (Supabase handles this).
// For now: accept any well-formed request, issue tokens with free tier.
const register = (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({
      error:   'validation_failed',
      message: 'email and password are required.',
    });
  }

  // Deterministic user_id from email for development (production: DB-assigned UUID)
  const user_id = Buffer.from(email.toLowerCase()).toString('base64url').slice(0, 24);
  const tokens  = issueTokens(user_id, 'free');

  res.status(201).json({ user_id, ...tokens });
};

// POST /api/auth/login
// Production: verify credentials via Supabase/Firebase Auth.
const login = (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({
      error:   'validation_failed',
      message: 'email and password are required.',
    });
  }

  const user_id = Buffer.from(email.toLowerCase()).toString('base64url').slice(0, 24);
  const tokens  = issueTokens(user_id, 'free');

  res.json({ user_id, ...tokens });
};

// POST /api/auth/logout
// JWT is stateless — client discards tokens. Server-side: blacklist in Redis (production).
const logout = (_req, res) => {
  res.json({ message: 'Logged out.' });
};

// POST /api/auth/refresh
// Verify refresh token, issue new access token.
const refresh = (req, res) => {
  const { refresh_token } = req.body;
  if (!refresh_token) {
    return res.status(400).json({
      error:   'validation_failed',
      message: 'refresh_token is required.',
    });
  }

  let decoded;
  try {
    decoded = jwt.verify(refresh_token, secret());
  } catch {
    return res.status(401).json({
      error:   'auth_failed',
      message: 'Invalid or expired refresh token.',
    });
  }

  const tokens = issueTokens(decoded.user_id, decoded.tier || 'free');
  res.json({ token: tokens.token, expires_in: tokens.expires_in });
};

module.exports = { register, login, logout, refresh };
