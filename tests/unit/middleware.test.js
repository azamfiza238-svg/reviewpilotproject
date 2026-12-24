const { requireIdempotency } = require('../../middleware/idempotency');
const { authRateLimiter } = require('../../middleware/rateLimiter');

describe('Security & Caching Middleware — Unit Tests', () => {
  describe('requireIdempotency', () => {
    const createMockRes = () => {
      const headers = {};
      return {
        statusCode: 200,
        headers,
        body: null,
        setHeader(k, v) {
          headers[k] = v;
        },
        status(code) {
          this.statusCode = code;
          return this;
        },
        json(payload) {
          this.body = payload;
          return this;
        }
      };
    };

    test('returns MISS on first POST with Idempotency-Key and HIT on replay', () => {
      const key = `unit-key-${Date.now()}`;
      const req1 = { method: 'POST', ip: '127.0.0.1', headers: { 'idempotency-key': key }, body: { a: 1 }, user: { _id: 'u1' } };
      const res1 = createMockRes();
      const next1 = jest.fn();

      requireIdempotency(req1, res1, next1);
      expect(next1).toHaveBeenCalledTimes(1);

      res1.status(201).json({ success: true, id: 101 });
      expect(res1.headers['X-Cache-Lookup']).toBe('MISS');
      expect(res1.headers['X-Idempotent-Replay']).toBe('false');

      // Second request with the exact same key should replay from cache without calling next()
      const req2 = { method: 'POST', ip: '127.0.0.1', headers: { 'idempotency-key': key }, body: { a: 1 }, user: { _id: 'u1' } };
      const res2 = createMockRes();
      const next2 = jest.fn();

      requireIdempotency(req2, res2, next2);
      expect(next2).not.toHaveBeenCalled();
      expect(res2.statusCode).toBe(201);
      expect(res2.body).toEqual({ success: true, id: 101 });
      expect(res2.headers['X-Cache-Lookup']).toBe('HIT');
      expect(res2.headers['X-Idempotent-Replay']).toBe('true');
    });

    test('skips GET requests even if Idempotency-Key header is present', () => {
      const req = { method: 'GET', headers: { 'idempotency-key': 'ignored' } };
      const res = createMockRes();
      const next = jest.fn();

      requireIdempotency(req, res, next);
      expect(next).toHaveBeenCalledTimes(1);
    });
  });

  describe('authRateLimiter', () => {
    test('sets rate-limit headers and allows initial requests', () => {
      const req = { ip: `10.0.0.${Math.floor(Math.random() * 200) + 10}`, headers: {}, socket: {} };
      const headers = {};
      const res = {
        setHeader(k, v) {
          headers[k] = v;
        },
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const next = jest.fn();

      authRateLimiter(req, res, next);
      expect(next).toHaveBeenCalledTimes(1);
      expect(headers['X-RateLimit-Limit']).toBeDefined();
      expect(headers['X-RateLimit-Remaining']).toBeDefined();
    });
  });
});
