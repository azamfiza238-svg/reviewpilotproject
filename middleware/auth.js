const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

// Reference the User model registered in Mongoose
const User = mongoose.model('User');

/**
 * Middleware: Protect routes - verify JWT token
 * Supports secure HttpOnly cookie (Defense against XSS token theft)
 * with backward-compatible fallback to Authorization Bearer header.
 */
const protect = async (req, res, next) => {
  try {
    let token;

    // 1. Primary: Check HttpOnly cookie via cookie-parser
    if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    }
    // 2. Fallback: Parse raw Cookie header string
    else if (req.headers.cookie) {
      const match = req.headers.cookie.match(/(?:^|;\s*)token=([^;]+)/);
      if (match) token = match[1];
    }
    // 3. Fallback: Check for Bearer token in Authorization header
    else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    // If no token was found
    if (!token) {
      return res.status(401).json({ success: false, message: 'Not authorized - no session token provided' });
    }

    // Verify token using secret key
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Find user in database by ID stored in the token payload
    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({ success: false, message: 'Not authorized - user not found' });
    }

    // Attach user record to request object for downstream controllers
    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Not authorized - invalid or expired token' });
  }
};

/**
 * Middleware: Authorize by role
 * Restricts access to users having specific roles (e.g. 'admin', 'user')
 * @param  {...string} roles - Allowed role names
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: `Role '${req.user.role}' is not authorized` });
    }
    next();
  };
};

module.exports = { protect, authorize };
