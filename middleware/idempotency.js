/**
 * Idempotency Middleware (Assignment 1 Requirement)
 * Prevents duplicate transactions, orders, and review submissions
 * caused by network retries, timeouts, or accidental double-submissions.
 */

const idempotencyCache = new Map();
const crypto = require('crypto');
const IDEMPOTENCY_TTL_MS = 15 * 60 * 1000; // 15 minutes TTL

// Periodic cleanup of expired keys
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of idempotencyCache.entries()) {
    if (now - record.timestamp > IDEMPOTENCY_TTL_MS) {
      idempotencyCache.delete(key);
    }
  }
}, 60 * 1000);

const requireIdempotency = (req, res, next) => {
  // Only apply to state-modifying requests (POST, PATCH, PUT)
  if (!['POST', 'PATCH', 'PUT'].includes(req.method)) {
    return next();
  }

  const idempotencyKey = req.headers['idempotency-key'] || req.headers['x-idempotency-key'];

  // If client did not provide an idempotency key, continue normally
  if (!idempotencyKey) {
    return next();
  }

  // Include the session credential or IP because this middleware runs before route-level auth.
  const cookieToken = req.headers.cookie
    ? req.headers.cookie.match(/(?:^|;\s*)token=([^;]+)/)?.[1]
    : null;
  const bearerToken = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.split(' ')[1]
    : null;
  const identity = cookieToken || bearerToken ||
    req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'anon';
  const payloadHash = crypto
    .createHash('sha256')
    .update(JSON.stringify(req.body || {}))
    .digest('hex');
  const cacheKey = [
    identity,
    req.method,
    req.originalUrl || req.url,
    payloadHash,
    idempotencyKey
  ].join(':');
  const cachedResponse = idempotencyCache.get(cacheKey);

  if (cachedResponse) {
    res.setHeader('X-Cache-Lookup', 'HIT');
    res.setHeader('X-Idempotent-Replay', 'true');
    res.setHeader('X-Idempotency-Key', idempotencyKey);
    return res.status(cachedResponse.statusCode).json(cachedResponse.body);
  }

  // Intercept response to store result
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    // Only cache successful or client error responses (don't cache 500 server errors)
    if (res.statusCode < 500) {
      idempotencyCache.set(cacheKey, {
        statusCode: res.statusCode,
        body,
        timestamp: Date.now()
      });
    }

    res.setHeader('X-Cache-Lookup', 'MISS');
    res.setHeader('X-Idempotent-Replay', 'false');
    res.setHeader('X-Idempotency-Key', idempotencyKey);
    return originalJson(body);
  };

  next();
};

module.exports = {
  requireIdempotency,
  getIdempotencyCacheSize: () => idempotencyCache.size
};
