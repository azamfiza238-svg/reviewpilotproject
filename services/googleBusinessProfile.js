const crypto = require('crypto');

const BUSINESS_SCOPE = 'https://www.googleapis.com/auth/business.manage';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_ACCOUNTS_URL = 'https://mybusinessaccountmanagement.googleapis.com/v1/accounts';
const GOOGLE_LOCATIONS_BASE_URL = 'https://mybusinessbusinessinformation.googleapis.com/v1';
const GOOGLE_REVIEWS_BASE_URL = 'https://mybusiness.googleapis.com/v4';
const ACCOUNT_CACHE_TTL_MS = 15 * 60 * 1000;
const LOCATION_CACHE_TTL_MS = 2 * 60 * 1000;
const MAX_API_ATTEMPTS = 3;
const MAX_AUTOMATIC_RETRY_AFTER_MS = 30 * 1000;
const encodeResourcePath = (resourceName) => resourceName.split('/').map(encodeURIComponent).join('/');
const accountRequests = new Map();
const locationCache = new Map();
const locationRequests = new Map();
const requestQueues = new Map();

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const connectionCacheKey = (connection) =>
  String(connection.userId || connection._id || connection.googleAccountId || 'unknown');

const parseRetryAfter = (response) => {
  const value = response.headers?.get?.('retry-after');
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, date - Date.now());
};

const scheduleGoogleRequest = (url, run) => {
  const key = url.startsWith(GOOGLE_ACCOUNTS_URL) ? 'account-management' : 'business-profile';
  const intervalMs = key === 'account-management' ? 1200 : 250;
  const queue = requestQueues.get(key) || { pending: Promise.resolve(), lastStartedAt: 0 };
  const operation = queue.pending.catch(() => {}).then(async () => {
    const wait = queue.lastStartedAt + intervalMs - Date.now();
    if (wait > 0) await sleep(wait);
    queue.lastStartedAt = Date.now();
    return run();
  });
  queue.pending = operation.catch(() => {});
  requestQueues.set(key, queue);
  return operation;
};

const requestWithBackoff = async (url, options) => {
  for (let attempt = 0; attempt < MAX_API_ATTEMPTS; attempt += 1) {
    let response;
    try {
      response = await scheduleGoogleRequest(url, () => fetch(url, options));
    } catch (error) {
      if (attempt === MAX_API_ATTEMPTS - 1) {
        error.statusCode = error.statusCode || 502;
        throw error;
      }
      await sleep(Math.min(500 * (2 ** attempt), 5000) * (0.5 + Math.random()));
      continue;
    }

    const retryable = response.status === 429 || [500, 502, 503, 504].includes(response.status);
    if (!retryable || attempt === MAX_API_ATTEMPTS - 1) return response;

    const retryAfterMs = parseRetryAfter(response);
    if (retryAfterMs !== null && retryAfterMs > MAX_AUTOMATIC_RETRY_AFTER_MS) return response;
    const backoffBaseMs = response.status === 429 ? 5000 : 500;
    const backoffCapMs = response.status === 429 ? 20000 : 5000;
    const backoffMs = Math.min(backoffBaseMs * (2 ** attempt), backoffCapMs) * (0.5 + Math.random());
    await sleep(retryAfterMs === null ? backoffMs : retryAfterMs);
  }
};

const getConfigurationStatus = () => {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI, GOOGLE_TOKEN_ENCRYPTION_KEY } = process.env;
  const missing = [];
  if (!GOOGLE_CLIENT_ID) missing.push('GOOGLE_CLIENT_ID');
  if (!GOOGLE_CLIENT_SECRET) missing.push('GOOGLE_CLIENT_SECRET');
  if (!GOOGLE_REDIRECT_URI) missing.push('GOOGLE_REDIRECT_URI');
  if (!GOOGLE_TOKEN_ENCRYPTION_KEY || !/^[a-f0-9]{64}$/i.test(GOOGLE_TOKEN_ENCRYPTION_KEY)) {
    missing.push('GOOGLE_TOKEN_ENCRYPTION_KEY (64 hexadecimal characters)');
  }
  return { ready: missing.length === 0, missing };
};

const getConfig = () => {
  const status = getConfigurationStatus();
  if (!status.ready) {
    const error = new Error(`Google Business Profile setup is incomplete. Configure: ${status.missing.join(', ')} in the backend .env file, then restart the server.`);
    error.statusCode = 503;
    throw error;
  }
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI, GOOGLE_TOKEN_ENCRYPTION_KEY } = process.env;
  return {
    clientId: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
    redirectUri: GOOGLE_REDIRECT_URI,
    encryptionKey: Buffer.from(GOOGLE_TOKEN_ENCRYPTION_KEY, 'hex')
  };
};

const encryptToken = (token) => {
  const { encryptionKey } = getConfig();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey, iv);
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map(part => part.toString('base64')).join('.');
};

const decryptToken = (encryptedToken) => {
  const { encryptionKey } = getConfig();
  const [iv, authTag, ciphertext] = encryptedToken.split('.').map(part => Buffer.from(part, 'base64'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
};

const getAuthorizationUrl = (state) => {
  const config = getConfig();
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: BUSINESS_SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    state
  });
  return url.toString();
};

const exchangeAuthorizationCode = async (code) => {
  const config = getConfig();
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: 'authorization_code'
    })
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error_description || 'Google authorization code exchange failed.');
    error.statusCode = 502;
    throw error;
  }
  return data;
};

const refreshConnectionToken = async (connection) => {
  const config = getConfig();
  const refreshToken = decryptToken(connection.refreshToken);
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token'
    })
  });
  const data = await response.json();
  if (!response.ok) {
    connection.status = 'expired';
    await connection.save();
    const error = new Error('Google authorization expired. Reconnect your Google Business Profile.');
    error.statusCode = 401;
    throw error;
  }
  connection.accessToken = encryptToken(data.access_token);
  connection.tokenExpiry = new Date(Date.now() + (data.expires_in || 3600) * 1000);
  await connection.save();
  return data.access_token;
};

const getAccessToken = async (connection) => {
  if (!connection.accessToken || !connection.refreshToken) {
    const error = new Error('Google account has no usable credentials. Reconnect your Google Business Profile.');
    error.statusCode = 401;
    throw error;
  }
  if (!connection.tokenExpiry || connection.tokenExpiry.getTime() < Date.now() + 120000) {
    return refreshConnectionToken(connection);
  }
  return decryptToken(connection.accessToken);
};

const googleRequest = async (connection, url, options = {}) => {
  let token = await getAccessToken(connection);
  const requestOptions = {
    ...options,
    headers: { ...(options.headers || {}), Authorization: `Bearer ${token}` }
  };
  let response = await requestWithBackoff(url, requestOptions);
  if (response.status === 401) {
    token = await refreshConnectionToken(connection);
    response = await requestWithBackoff(url, {
      ...requestOptions,
      headers: { ...(options.headers || {}), Authorization: `Bearer ${token}` }
    });
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const rawMsg = data.error?.message || `Google Business Profile API returned ${response.status}.`;
    const retryAfterMs = parseRetryAfter(response);
    const error = new Error(
      response.status === 403
        ? `Google Business Profile API permission denied: ${rawMsg}`
        : response.status === 429
          ? `Google Business Profile API quota exceeded. Please try again later.${retryAfterMs === null ? '' : ` Retry after ${Math.ceil(retryAfterMs / 1000)} seconds.`} (${rawMsg})`
          : rawMsg
    );
    error.statusCode = response.status === 403 ? 403 : response.status === 429 ? 429 : 502;
    if (retryAfterMs !== null) error.retryAfterMs = retryAfterMs;
    throw error;
  }
  return data;
};

const listLocations = async (connection) => {
  const cacheKey = connectionCacheKey(connection);
  const cached = locationCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.locations;
  if (locationRequests.has(cacheKey)) return locationRequests.get(cacheKey);

  const request = (async () => {
    const accounts = await listAccounts(connection);
    const locations = [];

    for (const account of accounts) {
      let pageToken;
      do {
        const url = new URL(`${GOOGLE_LOCATIONS_BASE_URL}/${encodeResourcePath(account.name)}/locations`);
        url.searchParams.set('readMask', 'name,title,categories,storefrontAddress,websiteUri,phoneNumbers,metadata');
        url.searchParams.set('pageSize', '100');
        if (pageToken) url.searchParams.set('pageToken', pageToken);
        const data = await googleRequest(connection, url.toString());
        for (const location of data.locations || []) {
          locations.push({ ...location, accountName: account.name });
        }
        pageToken = data.nextPageToken;
      } while (pageToken);
    }

    locationCache.set(cacheKey, { locations, expiresAt: Date.now() + LOCATION_CACHE_TTL_MS });
    return locations;
  })();
  locationRequests.set(cacheKey, request);
  try {
    return await request;
  } finally {
    locationRequests.delete(cacheKey);
  }
};

const listAccounts = async (connection) => {
  const fetchedAt = connection.googleAccountsFetchedAt
    ? new Date(connection.googleAccountsFetchedAt).getTime()
    : 0;
  if (
    Array.isArray(connection.googleAccountNames) &&
    connection.googleAccountNames.length > 0 &&
    Date.now() - fetchedAt < ACCOUNT_CACHE_TTL_MS
  ) {
    return connection.googleAccountNames.map(name => ({ name }));
  }

  const cacheKey = connectionCacheKey(connection);
  if (accountRequests.has(cacheKey)) return accountRequests.get(cacheKey);

  const request = (async () => {
    const accountsData = await googleRequest(connection, GOOGLE_ACCOUNTS_URL);
    const accounts = accountsData.accounts || [];
    connection.googleAccountNames = accounts.map(account => account.name);
    connection.googleAccountsFetchedAt = new Date();
    if (typeof connection.save === 'function') await connection.save();
    return accounts;
  })();
  accountRequests.set(cacheKey, request);
  try {
    return await request;
  } finally {
    accountRequests.delete(cacheKey);
  }
};

const clearGoogleCache = (userId) => {
  locationCache.delete(String(userId));
};

const listReviews = async (connection, locationName) => {
  const reviews = [];
  let pageToken;
  do {
    const url = new URL(`${GOOGLE_REVIEWS_BASE_URL}/${encodeResourcePath(locationName)}/reviews`);
    url.searchParams.set('pageSize', '50');
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const data = await googleRequest(connection, url.toString());
    reviews.push(...(data.reviews || []));
    pageToken = data.nextPageToken;
  } while (pageToken);
  return reviews;
};

const publishReply = async (connection, reviewName, comment) =>
  googleRequest(connection, `${GOOGLE_REVIEWS_BASE_URL}/${encodeResourcePath(reviewName)}:reply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ comment })
  });

const revokeToken = async (token) => {
  const { clientId } = getConfig();
  const response = await fetch('https://oauth2.googleapis.com/revoke', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token, client_id: clientId })
  });
  return response.ok;
};

module.exports = {
  getConfigurationStatus,
  getConfig,
  encryptToken,
  decryptToken,
  getAuthorizationUrl,
  exchangeAuthorizationCode,
  revokeToken,
  clearGoogleCache,
  listAccounts,
  listLocations,
  listReviews,
  publishReply
};
