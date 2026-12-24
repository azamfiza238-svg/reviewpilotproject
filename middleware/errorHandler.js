/**
 * Global Error Handler Middleware
 * Catches all unhandled errors thrown across routes and controllers,
 * formats user-friendly error responses, and maps Mongoose/JWT errors to appropriate HTTP status codes.
 */
const errorHandler = (err, req, res, next) => {
  // Log the error message to server console for debugging
  console.error('Error:', err.message);

  // Mongoose validation error (e.g. required field missing or schema validation failed)
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map(e => e.message);
    return res.status(400).json({ success: false, message: 'Validation Error', errors: messages });
  }

  // Mongoose duplicate key error (code 11000, e.g. unique email or businessId conflict)
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    return res.status(400).json({ success: false, message: `Duplicate value for field: ${field}` });
  }

  // Mongoose bad ObjectId / CastError (e.g. invalid MongoDB ObjectId passed in URL param)
  if (err.name === 'CastError') {
    return res.status(400).json({ success: false, message: `Invalid ID format: ${err.value}` });
  }

  // JWT errors - Invalid signature or tampered token
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({ success: false, message: 'Invalid token' });
  }

  // JWT expired error
  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({ success: false, message: 'Token expired' });
  }

  // Mongoose buffering timeout (Database not reachable / IP not whitelisted)
  if (err.message && (err.message.includes('buffering timed out') || err.message.includes('Could not connect to any servers'))) {
    return res.status(503).json({
      success: false,
      message: 'MongoDB Atlas is not connected yet. Please whitelist 0.0.0.0/0 in MongoDB Atlas (Security -> Network Access).'
    });
  }

  // Default server error fallback
  res.status(err.statusCode || 500).json({
    success: false,
    message: err.message || 'Internal Server Error'
  });
};

module.exports = errorHandler;
