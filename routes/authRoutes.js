const express = require('express');
const router = express.Router();

// Import controllers
const {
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
} = require('../controllers/authController');

// Import authentication and validation middleware
const { protect } = require('../middleware/auth');
const { registerRules, loginRules, handleValidation } = require('../middleware/validate');

// Public routes (No authentication required)
// Route: GET /api/auth - Health & Endpoint info
router.get('/', (req, res) => {
  res.json({
    success: true,
    message: '🔐 ReviewPilot Auth Service is active',
    endpoints: {
      register: 'POST /api/auth/register',
      login: 'POST /api/auth/login',
      logout: 'POST /api/auth/logout',
      verifyEmail: 'GET/POST /api/auth/verify-email',
      resendVerification: 'POST /api/auth/resend-verification',
      forgotPassword: 'POST /api/auth/forgot-password',
      resetPassword: 'POST /api/auth/reset-password',
      profile: 'GET /api/auth/me',
      updateProfile: 'PUT /api/auth/profile',
      changePassword: 'PUT /api/auth/change-password'
    }
  });
});

// Route: POST /api/auth/register - Register a new user
router.post('/register', registerRules, handleValidation, register);

// Route: POST /api/auth/login - Authenticate user and issue secure HttpOnly cookie
router.post('/login', loginRules, handleValidation, login);

// Route: POST /api/auth/logout - Invalidate session & clear HttpOnly cookie
router.post('/logout', logout);

// Route: GET/POST /api/auth/verify-email - Verify email address using token
router.get('/verify-email', verifyEmail);
router.post('/verify-email', verifyEmail);

// Route: POST /api/auth/forgot-password - Request password reset token
router.post('/forgot-password', forgotPassword);

// Route: POST /api/auth/reset-password - Reset password using verified token
router.post('/reset-password', resetPassword);

// Protected routes (Requires valid HttpOnly cookie or JWT token)
// Route: GET /api/auth/me - Get current logged-in user profile
router.get('/me', protect, getMe);

// Route: POST /api/auth/resend-verification - Resend email verification link
router.post('/resend-verification', protect, resendVerification);

// Route: PUT /api/auth/profile - Update user profile
router.put('/profile', protect, updateProfile);

// Route: PUT /api/auth/change-password - Change user password
router.put('/change-password', protect, changePassword);

module.exports = router;
