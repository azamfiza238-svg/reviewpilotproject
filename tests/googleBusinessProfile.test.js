const test = require('node:test');
const assert = require('node:assert/strict');
const {
  encryptToken,
  decryptToken,
  getAuthorizationUrl,
  getConfig,
  getConfigurationStatus,
  clearGoogleCache,
  listAccounts,
  listLocations,
  publishReply
} = require('../services/googleBusinessProfile');

const originalEnv = {
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
  GOOGLE_REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI,
  GOOGLE_TOKEN_ENCRYPTION_KEY: process.env.GOOGLE_TOKEN_ENCRYPTION_KEY
};

test.beforeEach(() => {
  process.env.GOOGLE_CLIENT_ID = 'test-client-id';
  process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
  process.env.GOOGLE_REDIRECT_URI = 'http://localhost:5000/api/businesses/google/callback';
  process.env.GOOGLE_TOKEN_ENCRYPTION_KEY = 'a'.repeat(64);
});

test.after(() => {
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

const originalFetch = global.fetch;
test.afterEach(() => {
  global.fetch = originalFetch;
});

test('Google OAuth tokens are encrypted and can be decrypted', () => {
  const token = 'google-access-token-value';
  const encrypted = encryptToken(token);

  assert.notEqual(encrypted, token);
  assert.equal(decryptToken(encrypted), token);
});

test('OAuth authorization URL binds the redirect URI and state to the request', () => {
  const url = new URL(getAuthorizationUrl('one-time-state'));

  assert.equal(url.origin, 'https://accounts.google.com');
  assert.equal(url.searchParams.get('redirect_uri'), process.env.GOOGLE_REDIRECT_URI);
  assert.equal(url.searchParams.get('state'), 'one-time-state');
  assert.equal(url.searchParams.get('scope'), 'https://www.googleapis.com/auth/business.manage');
  assert.equal(url.searchParams.get('access_type'), 'offline');
});

test('Google connection fails clearly when required credentials are missing', () => {
  delete process.env.GOOGLE_CLIENT_ID;
  assert.throws(
    () => getConfig(),
    error => error.statusCode === 503 && /GOOGLE_CLIENT_ID/.test(error.message)
  );
});

test('Google setup status lists missing settings without exposing credential values', () => {
  delete process.env.GOOGLE_CLIENT_ID;

  assert.deepEqual(getConfigurationStatus(), {
    ready: false,
    missing: ['GOOGLE_CLIENT_ID']
  });
});

test('Encrypted token authentication rejects modified ciphertext', () => {
  const encrypted = encryptToken('secret');
  const parts = encrypted.split('.');
  parts[2] = `${parts[2].slice(0, -2)}AA`;

  assert.throws(() => decryptToken(parts.join('.')));
});

test('Approved replies are sent to the Google review resource', async () => {
  let requestUrl;
  let requestOptions;
  global.fetch = async (url, options) => {
    requestUrl = url;
    requestOptions = options;
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const connection = {
    accessToken: encryptToken('access-token'),
    refreshToken: encryptToken('refresh-token'),
    tokenExpiry: new Date(Date.now() + 3600000)
  };

  await publishReply(connection, 'accounts/a/locations/l/reviews/r', 'Thanks for your feedback.');

  assert.equal(requestUrl, 'https://mybusiness.googleapis.com/v4/accounts/a/locations/l/reviews/r:reply');
  assert.equal(requestOptions.method, 'POST');
  assert.deepEqual(JSON.parse(requestOptions.body), { comment: 'Thanks for your feedback.' });
});

test('Google API publish errors are not returned as successful replies', async () => {
  global.fetch = async () => ({
    ok: false,
    status: 403,
    json: async () => ({ error: { message: 'Insufficient Google Business Profile permissions.' } })
  });
  const connection = {
    accessToken: encryptToken('access-token'),
    refreshToken: encryptToken('refresh-token'),
    tokenExpiry: new Date(Date.now() + 3600000)
  };

  await assert.rejects(
    () => publishReply(connection, 'accounts/a/locations/l/reviews/r', 'Thanks.'),
    error => error.statusCode === 403 && /permissions/.test(error.message)
  );
});

test('Cached Google account names avoid another Account Management API request', async () => {
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    throw new Error('A cached account lookup should not call Google.');
  };
  const connection = {
    userId: 'cached-account-test',
    googleAccountNames: ['accounts/cached'],
    googleAccountsFetchedAt: new Date()
  };

  assert.deepEqual(await listAccounts(connection), [{ name: 'accounts/cached' }]);
  assert.equal(calls, 0);
});

test('Google locations are cached across repeated lookups', async () => {
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        locations: [{ name: 'locations/location-a', title: 'Demo Location' }]
      })
    };
  };
  const userId = `location-cache-test-${Date.now()}`;
  const connection = {
    userId,
    googleAccountNames: ['accounts/account-a'],
    googleAccountsFetchedAt: new Date(),
    accessToken: encryptToken('access-token'),
    refreshToken: encryptToken('refresh-token'),
    tokenExpiry: new Date(Date.now() + 3600000)
  };

  const first = await listLocations(connection);
  const second = await listLocations(connection);

  assert.deepEqual(first, second);
  assert.equal(calls, 1);
  clearGoogleCache(userId);
});

test('Google API transient failures use bounded retries and respect Retry-After', async () => {
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    if (calls === 1) {
      return {
        ok: false,
        status: 503,
        headers: new Headers({ 'Retry-After': '0' }),
        json: async () => ({ error: { message: 'Temporary outage.' } })
      };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const connection = {
    accessToken: encryptToken('access-token'),
    refreshToken: encryptToken('refresh-token'),
    tokenExpiry: new Date(Date.now() + 3600000)
  };

  await publishReply(connection, 'accounts/a/locations/l/reviews/r', 'Thanks.');
  assert.equal(calls, 2);

  global.fetch = async () => ({
    ok: false,
    status: 429,
    headers: new Headers({ 'Retry-After': '60' }),
    json: async () => ({ error: { message: 'Quota exceeded.' } })
  });
  await assert.rejects(
    () => publishReply(connection, 'accounts/a/locations/l/reviews/r', 'Thanks.'),
    error => error.statusCode === 429 && /Retry after 60 seconds/.test(error.message)
  );
});
