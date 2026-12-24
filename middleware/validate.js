const { body, param, query, validationResult } = require('express-validator');

/**
 * Middleware to check validation results from express-validator rules.
 * If any validation errors exist, returns a 400 Bad Request with the list of errors.
 * Otherwise, passes execution to the next middleware or controller.
 */
const handleValidation = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const errorList = errors.array();
    const firstMsg = errorList[0]?.msg || 'Validation failed';
    return res.status(400).json({ success: false, message: firstMsg, errors: errorList });
  }
  next();
};

// Registration validation rules
const registerRules = [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').isEmail().withMessage('Please enter a valid email').normalizeEmail(),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters')
];

// Login validation rules
const loginRules = [
  body('email').isEmail().withMessage('Please enter a valid email').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required')
];

// Business validation rules
const businessRules = [
  body('businessName').trim().notEmpty().withMessage('Business name is required'),
  body('category').optional().trim(),
  body('address').optional().trim(),
  body('phone').optional().trim(),
  body('website').optional({ values: 'falsy' }).trim().isURL().withMessage('Please enter a valid URL')
];

// Review validation rules
const reviewRules = [
  body('businessId').isMongoId().withMessage('Valid business ID is required'),
  body('reviewId').optional({ values: 'falsy' }).trim(),
  body('authorName').optional().trim(),
  body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
  body('comment').optional().trim(),
  body('source').optional().isIn(['manual']).withMessage('Reviews can only be manually entered'),
  body('sentiment').optional().isIn(['positive', 'neutral', 'negative']).withMessage('Invalid sentiment value')
];

// Notification validation rules
const notificationRules = [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('message').trim().notEmpty().withMessage('Message is required'),
  body('type').optional().isIn(['new_review', 'reply_approved', 'reply_sent', 'system', 'error']).withMessage('Invalid notification type')
];

// Pagination validation rules for query parameters
const paginationRules = [
  query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100')
];

// MongoDB ID URL parameter validation rule
const mongoIdRule = [
  param('id').isMongoId().withMessage('Invalid ID format')
];

module.exports = {
  handleValidation,
  registerRules,
  loginRules,
  businessRules,
  reviewRules,
  notificationRules,
  paginationRules,
  mongoIdRule
};
