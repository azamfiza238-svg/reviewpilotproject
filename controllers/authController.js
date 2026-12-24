const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = mongoose.model('User');
const AuditLog = mongoose.model('AuditLog');
const { logWebhookEvent } = require('../utils/webhook');
const {
  isSmtpConfigured,
  sendWelcomeAndVerificationEmail,
  sendPasswordResetEmail
} = require('../services/emailService');

// Helper: generate JWT token
const generateToken = (userId, role = 'user', rememberMe = false) => {
  return jwt.sign(
    { id: userId, role },
    process.env.JWT_SECRET,
    { expiresIn: rememberMe ? '30d' : (process.env.JWT_EXPIRES_IN || '7d') }
  );
};

// Helper: set secure HttpOnly cookie (OWASP defense against XSS token theft)
const setAuthCookie = (res, token, rememberMe = false) => {
  const isProduction = process.env.NODE_ENV === 'production';
  const maxAge = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;

  res.cookie('token', token, {
    httpOnly: true,                                       // Prevents JavaScript access (XSS mitigation)
    secure: isProduction,                                 // HTTPS only in production, false for local dev
    sameSite: isProduction ? 'strict' : 'lax',            // CSRF mitigation
    maxAge,                                               // Cookie lifetime in ms
    path: '/'                                             // Available across entire domain
  });
};

// Helper: clear auth cookie on logout
const clearAuthCookie = (res) => {
  const isProduction = process.env.NODE_ENV === 'production';
  res.clearCookie('token', {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'strict' : 'lax',
    path: '/'
  });
};

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Please provide name, email, and password' });
    }

    // Check duplicate email
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'This email is already registered. Please sign in or use another email.'
      });
    }

    // Hash password using bcrypt
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Generate email verification token
    const verificationToken = crypto.randomBytes(32).toString('hex');
    const hashedVerificationToken = crypto.createHash('sha256').update(verificationToken).digest('hex');

    // Create user in MongoDB
    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      isEmailVerified: false,
      emailVerificationToken: hashedVerificationToken
    });

    // Create audit log
    await AuditLog.create({
      userId: user._id,
      action: 'user.register',
      resource: 'User',
      resourceId: user._id,
      ipAddress: req.ip
    });

    await logWebhookEvent('user.registered', {
      userId: user._id,
      email: user.email,
      name: user.name
    });

    // Send Welcome + Email Verification link (non-blocking if SMTP fails)
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
    const verificationUrl = `${clientUrl}/verify-email?token=${verificationToken}`;
    const emailPromise = sendWelcomeAndVerificationEmail({
      to: user.email,
      name: user.name,
      verificationUrl,
      verificationToken
    }).catch(error => {
      console.error('[Auth] Verification email failed:', error.message);
      return { sent: false };
    });

    // Generate token and set in secure HttpOnly cookie
    const token = generateToken(user._id, user.role, false);
    setAuthCookie(res, token, false);

    // Return sanitized user object - never expose password or token in response body
    const responsePayload = {
      success: true,
      message: 'User registered successfully. Please check your email to verify your account.',
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isEmailVerified: user.isEmailVerified,
        createdAt: user.createdAt
      }
    };

    if (process.env.NODE_ENV === 'development' && !isSmtpConfigured()) {
      responsePayload.devVerificationToken = verificationToken;
    }

    void emailPromise;

    res.status(201).json(responsePayload);
  } catch (error) {
    next(error);
  }
};

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
const login = async (req, res, next) => {
  try {
    const { email, password, rememberMe } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Please provide email and password' });
    }

    // Find user and include password field
    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    // Compare password hash
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    // Create audit log
    await AuditLog.create({
      userId: user._id,
      action: 'user.login',
      resource: 'User',
      resourceId: user._id,
      ipAddress: req.ip
    });

    // Generate token and set in secure HttpOnly cookie
    const token = generateToken(user._id, user.role, !!rememberMe);
    setAuthCookie(res, token, !!rememberMe);

    // Return sanitized user data without exposing password or token
    res.json({
      success: true,
      message: 'Login successful',
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Logout user & clear HttpOnly cookie
// @route   POST /api/auth/logout
// @access  Public / Private
const logout = async (req, res, next) => {
  try {
    // If user is authenticated, log audit event
    if (req.user) {
      await AuditLog.create({
        userId: req.user._id,
        action: 'user.logout',
        resource: 'User',
        resourceId: req.user._id,
        ipAddress: req.ip
      });
    }

    clearAuthCookie(res);
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
};

// @desc    Get current logged-in user profile
// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    res.json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
};

// @desc    Initiate password reset (Forgot Password)
// @route   POST /api/auth/forgot-password
// @access  Public
const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ success: false, message: 'Please provide your email address' });
    }

    const user = await User.findOne({ email });

    // Always respond with a generic success message to prevent user enumeration
    const genericResponse = {
      success: true,
      message: 'If an account exists with this email address, password reset instructions have been sent.'
    };

    if (!user) {
      return res.json(genericResponse);
    }

    // Generate unhashed reset token
    const resetToken = crypto.randomBytes(32).toString('hex');

    // Hash token and store in user model with 15-minute expiration
    const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');
    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpire = Date.now() + 15 * 60 * 1000; // 15 minutes
    await user.save();

    // Send password reset email (uses real SMTP if configured, or Ethereal test inbox in dev)
    const hasSmtp = isSmtpConfigured();
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
    const resetUrl = `${clientUrl}/login?resetToken=${resetToken}`;
    const emailResult = await sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      resetUrl,
      resetToken
    });

    if (!hasSmtp) {
      // Development mode fallback: Log reset token for testing
      console.log(`\n======================================================`);
      console.log(`🔑 [DEV PASSWORD RESET]`);
      console.log(`User:  ${email}`);
      console.log(`Reset Token: ${resetToken}`);
      if (emailResult?.previewUrl) {
        console.log(`Email Preview: ${emailResult.previewUrl}`);
      }
      console.log(`Expires in:  15 minutes`);
      console.log(`======================================================\n`);
    }

    // Return generic message; in development without real SMTP, also attach resetToken for testing convenience
    if (process.env.NODE_ENV === 'development' && !hasSmtp) {
      return res.json({
        ...genericResponse,
        devResetToken: resetToken,
        emailPreviewUrl: emailResult?.previewUrl || undefined,
        devNote: 'SMTP is not configured in .env. Reset token (and Ethereal preview URL if available) is provided for local testing.'
      });
    }

    res.json(genericResponse);
  } catch (error) {
    next(error);
  }
};

// @desc    Reset password using reset token
// @route   POST /api/auth/reset-password
// @access  Public
const resetPassword = async (req, res, next) => {
  try {
    const { token, newPassword } = req.body;

    if (!token || !newPassword) {
      return res.status(400).json({ success: false, message: 'Please provide reset token and new password' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    // Hash incoming token to match database
    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpire: { $gt: Date.now() }
    }).select('+password');

    if (!user) {
      return res.status(400).json({ success: false, message: 'Invalid or expired password reset token' });
    }

    // Hash new password
    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;
    await user.save();

    // Audit log
    await AuditLog.create({
      userId: user._id,
      action: 'user.reset_password',
      resource: 'User',
      resourceId: user._id,
      ipAddress: req.ip
    });

    // Auto-login: set fresh HttpOnly cookie
    const authToken = generateToken(user._id, user.role, false);
    setAuthCookie(res, authToken, false);

    res.json({
      success: true,
      message: 'Password reset successful! You are now logged in.',
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update user profile
// @route   PUT /api/auth/profile
// @access  Private
const updateProfile = async (req, res, next) => {
  try {
    const { name, email } = req.body;
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (email && email !== user.email) {
      const emailExists = await User.findOne({ email });
      if (emailExists) {
        return res.status(400).json({ success: false, message: 'Email already in use' });
      }
      user.email = email;
    }

    if (name) user.name = name;

    await user.save();

    await AuditLog.create({
      userId: user._id,
      action: 'user.update_profile',
      resource: 'User',
      resourceId: user._id,
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: 'Profile updated successfully',
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Change password
// @route   PUT /api/auth/change-password
// @access  Private
const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Please provide current and new password' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters' });
    }

    const user = await User.findById(req.user._id).select('+password');
    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Incorrect current password' });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    await user.save();

    await AuditLog.create({
      userId: user._id,
      action: 'user.change_password',
      resource: 'User',
      resourceId: user._id,
      ipAddress: req.ip
    });

    res.json({ success: true, message: 'Password changed successfully' });
  } catch (error) {
    next(error);
  }
};

// @desc    Verify user email address using verification token
// @route   GET /api/auth/verify-email?token=...  OR  POST /api/auth/verify-email
// @access  Public
const verifyEmail = async (req, res, next) => {
  try {
    const token = req.query.token || req.body?.token;

    if (!token) {
      return res.status(400).json({ success: false, message: 'Verification token is required' });
    }

    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

    const user = await User.findOne({ emailVerificationToken: hashedToken });
    if (!user) {
      return res.status(400).json({ success: false, message: 'Invalid or expired email verification token' });
    }

    user.isEmailVerified = true;
    user.emailVerificationToken = undefined;
    await user.save();

    await AuditLog.create({
      userId: user._id,
      action: 'user.verify_email',
      resource: 'User',
      resourceId: user._id,
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: 'Email verified successfully!',
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        isEmailVerified: user.isEmailVerified
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Resend email verification link
// @route   POST /api/auth/resend-verification
// @access  Private
const resendVerification = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (user.isEmailVerified) {
      return res.status(400).json({ success: false, message: 'Email is already verified' });
    }

    const verificationToken = crypto.randomBytes(32).toString('hex');
    user.emailVerificationToken = crypto.createHash('sha256').update(verificationToken).digest('hex');
    await user.save();

    const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
    const verificationUrl = `${clientUrl}/verify-email?token=${verificationToken}`;
    const emailResult = await sendWelcomeAndVerificationEmail({
      to: user.email,
      name: user.name,
      verificationUrl,
      verificationToken
    });

    const payload = {
      success: true,
      message: 'Verification email sent. Please check your inbox.'
    };

    if (process.env.NODE_ENV === 'development' && !isSmtpConfigured()) {
      payload.devVerificationToken = verificationToken;
      if (emailResult?.previewUrl) {
        payload.emailPreviewUrl = emailResult.previewUrl;
      }
    }

    res.json(payload);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  login,
  logout,
  getMe,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  updateProfile,
  changePassword
};
