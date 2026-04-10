// rateLimiter middleware — stub
// Ref: rules/security.md → API Security → Rate limiting
//
// Limits per minute by tier:
//   free:    20 req/min
//   mid:     100 req/min
//   premium: 100 req/min
//
// Production: replace with express-rate-limit + Redis store, keyed by user_id.

const RATE_LIMITS = {
  free:    20,
  mid:     100,
  premium: 100
};

// In-memory store for development only — does not survive restarts
const requestCounts = new Map();

const rateLimiter = (req, res, next) => {
  const tier = req.user?.tier || 'free';
  const user_id = req.user?.user_id || req.ip;
  const limit = RATE_LIMITS[tier] ?? RATE_LIMITS.free;

  const now = Date.now();
  const windowMs = 60 * 1000;
  const key = `${user_id}:${Math.floor(now / windowMs)}`;

  const count = (requestCounts.get(key) || 0) + 1;
  requestCounts.set(key, count);

  // Cleanup old keys (simple GC — not for production use)
  if (requestCounts.size > 10000) requestCounts.clear();

  if (count > limit) {
    return res.status(429).json({
      error: 'rate_limit_exceeded',
      message: `Rate limit: ${limit} requests/min for ${tier} tier.`,
      retry_after: Math.ceil(windowMs / 1000)
    });
  }

  next();
};

module.exports = rateLimiter;
