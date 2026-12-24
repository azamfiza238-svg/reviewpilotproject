const {
  encryptToken,
  decryptToken,
  getConfigurationStatus
} = require('../../services/googleBusinessProfile');

describe('Google Business Profile Crypto — Unit Tests', () => {
  const ORIGINAL_ENV = process.env;

  beforeEach(() => {
    process.env = {
      ...ORIGINAL_ENV,
      GOOGLE_CLIENT_ID: 'test-client-id',
      GOOGLE_CLIENT_SECRET: 'test-client-secret',
      GOOGLE_REDIRECT_URI: 'http://localhost:5000/api/businesses/google/callback',
      GOOGLE_TOKEN_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
    };
  });

  afterAll(() => {
    process.env = ORIGINAL_ENV;
  });

  test('getConfigurationStatus() reports ready when all OAuth env vars are valid', () => {
    const status = getConfigurationStatus();
    expect(status.ready).toBe(true);
    expect(status.missing).toEqual([]);
  });

  test('encryptToken() and decryptToken() round-trip OAuth tokens with AES-256-GCM', () => {
    const secret = 'ya29.sample_google_access_token_12345';
    const encrypted = encryptToken(secret);

    expect(encrypted).not.toBe(secret);
    expect(encrypted.split('.')).toHaveLength(3);
    expect(decryptToken(encrypted)).toBe(secret);
  });
});
