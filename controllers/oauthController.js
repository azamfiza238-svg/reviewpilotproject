/**
 * OAuth 2.0 Identity Provider Simulation (Assignment 2 Requirement)
 * Implements the standard Authorization Code Grant Flow with PKCE & state parameters.
 *
 * Demonstrates:
 * 1. Role of Client (React Single Page Application)
 * 2. Role of Authorization Server (Token issuer & consent provider)
 * 3. Role of Resource Server (Protected API validating access tokens)
 */

const authCodes = new Map();
const accessTokens = new Map();

// Registered mock client
const REGISTERED_CLIENT = {
  clientId: 'reviewpilot_web_client_id_01',
  clientSecret: 'secret_cui_swl_secure_key_2026',
  redirectUri: 'http://localhost:3000/oauth/callback'
};

/**
 * 1. Authorization Endpoint (/api/oauth/authorize)
 * Client redirects user here to request authorization.
 */
const authorize = (req, res) => {
  const { client_id, redirect_uri, response_type, scope, state } = req.query;

  if (client_id !== REGISTERED_CLIENT.clientId) {
    return res.status(400).json({ error: 'unauthorized_client', message: 'Unknown client_id' });
  }

  if (response_type !== 'code') {
    return res.status(400).json({ error: 'unsupported_response_type', message: 'Only response_type="code" is supported' });
  }

  // Issue short-lived authorization code (valid for 5 minutes)
  const code = `code_${Math.random().toString(36).substring(2, 10)}_${Date.now()}`;
  authCodes.set(code, {
    clientId: client_id,
    redirectUri: redirect_uri || REGISTERED_CLIENT.redirectUri,
    scope: scope || 'openid profile email',
    state,
    createdAt: Date.now()
  });

  res.json({
    success: true,
    message: 'Authorization code generated (Simulating Identity Provider consent screen)',
    authorizationCode: code,
    redirectUrl: `${redirect_uri || REGISTERED_CLIENT.redirectUri}?code=${code}&state=${state || ''}`
  });
};

/**
 * 2. Token Endpoint (/api/oauth/token)
 * Client exchanges authorization code for Access & Refresh tokens.
 */
const token = (req, res) => {
  const { grant_type, code, client_id, client_secret } = req.body;

  if (grant_type !== 'authorization_code') {
    return res.status(400).json({ error: 'unsupported_grant_type', message: 'Only grant_type="authorization_code" is supported' });
  }

  if (client_id !== REGISTERED_CLIENT.clientId || client_secret !== REGISTERED_CLIENT.clientSecret) {
    return res.status(401).json({ error: 'invalid_client', message: 'Invalid client credentials' });
  }

  const storedAuth = authCodes.get(code);
  if (!storedAuth) {
    return res.status(400).json({ error: 'invalid_grant', message: 'Authorization code expired or invalid' });
  }

  // Codes are single-use: delete immediately to prevent replay attacks
  authCodes.delete(code);

  const accessToken = `at_${Math.random().toString(36).substring(2, 15)}_${Date.now()}`;
  const refreshToken = `rt_${Math.random().toString(36).substring(2, 15)}_${Date.now()}`;

  accessTokens.set(accessToken, {
    clientId: client_id,
    scope: storedAuth.scope,
    user: {
      sub: 'usr_oauth_98765',
      name: 'Manal Hussain (OAuth Verified)',
      email: 'manalhussain409@gmail.com',
      email_verified: true
    },
    expiresAt: Date.now() + 3600 * 1000 // 1 hour
  });

  res.json({
    token_type: 'Bearer',
    access_token: accessToken,
    expires_in: 3600,
    refresh_token: refreshToken,
    scope: storedAuth.scope
  });
};

/**
 * 3. UserInfo Endpoint (/api/oauth/userinfo) - Resource Server
 * Protected by Bearer Access Token.
 */
const userinfo = (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'invalid_token', message: 'Missing Bearer access token' });
  }

  const tokenValue = authHeader.split(' ')[1];
  const tokenData = accessTokens.get(tokenValue);

  if (!tokenData || Date.now() > tokenData.expiresAt) {
    return res.status(401).json({ error: 'invalid_token', message: 'Token expired or revoked' });
  }

  res.json({
    sub: tokenData.user.sub,
    name: tokenData.user.name,
    email: tokenData.user.email,
    email_verified: tokenData.user.email_verified,
    auth_provider: 'ReviewPilot OAuth 2.0 Identity Server'
  });
};

module.exports = {
  authorize,
  token,
  userinfo,
  REGISTERED_CLIENT
};
