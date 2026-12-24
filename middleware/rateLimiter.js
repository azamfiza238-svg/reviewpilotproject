/**
 * Rate Limiting Middleware (Assignment 2 Requirement - OWASP A07 Mitigation)
 * Protects against brute-force credential stuffing and denial-of-service.
 */

const loginAttempts = new Map();
const apiRequests = new Map();

const AUTH_WINDOW_MS = 15 * 60 * 1000; // 15 minutes window
const AUTH_MAX_ATTEMPTS = process.env.NODE_ENV === 'development' ? 60 : 5; // Relaxed in dev, 5 in prod

const API_WINDOW_MS = 60 * 1000;        // 1 minute window
const API_MAX_REQUESTS = 120;           // Max 120 requests per minute

// Cleanup expired buckets every 2 minutes
setInterval(() => {
  const now = Date.now();
  for (const [ip, data] of loginAttempts.entries()) {
    if (now - data.firstAttempt > AUTH_WINDOW_MS) {
      loginAttempts.delete(ip);
    }
  }
  for (const [ip, data] of apiRequests.entries()) {
    if (now - data.windowStart > API_WINDOW_MS) {
      apiRequests.delete(ip);
    }
  }
}, 2 * 60 * 1000);

/**
 * Strict Rate Limiter for Authentication endpoints (/api/auth/login)
 */
const authRateLimiter = (req, res, next) => {
  const ip = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
  const now = Date.now();

  const record = loginAttempts.get(ip) || { count: 0, firstAttempt: now };

  // Reset bucket if window expired
  if (now - record.firstAttempt > AUTH_WINDOW_MS) {
    record.count = 0;
    record.firstAttempt = now;
  }

  record.count++;
  loginAttempts.set(ip, record);

  const remaining = Math.max(0, AUTH_MAX_ATTEMPTS - record.count);
  const resetSeconds = Math.ceil((record.firstAttempt + AUTH_WINDOW_MS - now) / 1000);

  res.setHeader('X-RateLimit-Limit', AUTH_MAX_ATTEMPTS);
  res.setHeader('X-RateLimit-Remaining', remaining);
  res.setHeader('X-RateLimit-Reset', resetSeconds);

  if (record.count > AUTH_MAX_ATTEMPTS) {
    res.setHeader('Retry-After', resetSeconds);
    return res.status(429).json({
      success: false,
      message: `Too many login attempts from this IP. Please try again after ${Math.ceil(resetSeconds / 60)} minutes.`,
      retryAfterSeconds: resetSeconds
    });
  }

  next();
};

/**
 * General API Rate Limiter
 */
const apiRateLimiter = (req, res, next) => {
  const ip = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
  const now = Date.now();

  const record = apiRequests.get(ip) || { count: 0, windowStart: now };

  if (now - record.windowStart > API_WINDOW_MS) {
    record.count = 0;
    record.windowStart = now;
  }

  record.count++;
  apiRequests.set(ip, record);

  res.setHeader('X-RateLimit-Limit', API_MAX_REQUESTS);
  res.setHeader('X-RateLimit-Remaining', Math.max(0, API_MAX_REQUESTS - record.count));

  if (record.count > API_MAX_REQUESTS) {
    return res.status(429).json({
      success: false,
      message: 'API rate limit exceeded. Please throttle your requests.'
    });
  }

  next();
};

module.exports = {
  authRateLimiter,
  apiRateLimiter
};
