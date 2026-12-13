function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 60, keyPrefix = 'global' } = {}) {
  const hits = new Map();

  function pruneExpired(now) {
    if (hits.size < 1000) return;
    for (const [k, v] of hits.entries()) {
      if (now >= v.resetAt) hits.delete(k);
    }
  }

  return function rateLimitMiddleware(req, res, next) {
    if (process.env.NODE_ENV === 'test') {
      return next();
    }

    const now = Date.now();
    pruneExpired(now);

    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${clientIp}`;

    const entry = hits.get(key);
    if (!entry || now >= entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - 1)));
      return next();
    }

    if (entry.count >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', '0');
      return res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests. Please try again shortly.'
        }
      });
    }

    entry.count += 1;
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - entry.count)));
    return next();
  };
}

module.exports = { createRateLimiter };
