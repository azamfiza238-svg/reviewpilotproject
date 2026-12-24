const test = require('node:test');
const assert = require('node:assert/strict');
const { validateEnv } = require('../config/env');

test('development environment allows optional production secrets', () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = 'development';

  assert.doesNotThrow(() => validateEnv());

  if (previous === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = previous;
});

test('production environment rejects missing database, JWT, and client settings', () => {
  const previous = {
    NODE_ENV: process.env.NODE_ENV,
    MONGO_URI: process.env.MONGO_URI,
    JWT_SECRET: process.env.JWT_SECRET,
    CLIENT_URL: process.env.CLIENT_URL
  };

  process.env.NODE_ENV = 'production';
  delete process.env.MONGO_URI;
  delete process.env.JWT_SECRET;
  delete process.env.CLIENT_URL;

  assert.throws(
    () => validateEnv(),
    /MONGO_URI, JWT_SECRET, CLIENT_URL/
  );

  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});
