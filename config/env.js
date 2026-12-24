const PLACEHOLDER_VALUES = new Set([
  'your_jwt_secret_here_change_me',
  'your_gemini_api_key_here',
  'your_openai_api_key_here'
]);

const validateEnv = () => {
  const errors = [];
  const isProduction = process.env.NODE_ENV === 'production';

  if (isProduction) {
    if (!process.env.MONGO_URI || process.env.MONGO_URI.includes('<username>')) {
      errors.push('MONGO_URI');
    }
    if (!process.env.JWT_SECRET ||
        process.env.JWT_SECRET.length < 32 ||
        PLACEHOLDER_VALUES.has(process.env.JWT_SECRET)) {
      errors.push('JWT_SECRET');
    }
    if (!process.env.CLIENT_URL) {
      errors.push('CLIENT_URL');
    }
  }

  if (errors.length > 0) {
    throw new Error(
      `Missing or invalid production environment variable(s): ${errors.join(', ')}`
    );
  }
};

module.exports = { validateEnv };
