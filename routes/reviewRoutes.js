const express = require('express');
const router = express.Router();

// Import controllers
const {
  getReviews,
  getReview,
  createReview,
  generateReply,
  editReply,
  approveReply,
  skipReply,
  sendReply,
  deleteReview,
  bulkGenerateReplies,
  getReviewLogs
} = require('../controllers/reviewController');

// Import authentication and validation middleware
const { protect } = require('../middleware/auth');
const {
  reviewRules,
  paginationRules,
  mongoIdRule,
  handleValidation
} = require('../middleware/validate');
const { body } = require('express-validator');

// All review routes are protected and require a valid JWT token
router.use(protect);

// Bulk AI reply generation
router.post('/bulk-generate', bulkGenerateReplies);

// Routes for review collection (/api/reviews)
router.route('/')
  .get(paginationRules, handleValidation, getReviews)
  .post(reviewRules, handleValidation, createReview);

// Route for single review by ID (/api/reviews/:id)
router.route('/:id')
  .get(mongoIdRule, handleValidation, getReview)
  .delete(mongoIdRule, handleValidation, deleteReview);

// AI reply generation endpoint
router.post('/:id/generate-reply', mongoIdRule, handleValidation, generateReply);

// Edit reply endpoint
router.patch(
  '/:id/edit-reply',
  mongoIdRule,
  [
    body('editedReplyText').trim().notEmpty().withMessage('Edited reply text is required')
  ],
  handleValidation,
  editReply
);

// Approve reply endpoint
router.patch('/:id/approve', mongoIdRule, handleValidation, approveReply);

// Skip reply endpoint
router.patch('/:id/skip', mongoIdRule, handleValidation, skipReply);

// Publish / Send reply to Google endpoint
router.patch('/:id/send', mongoIdRule, handleValidation, sendReply);

// View AI generation logs for a review
router.get('/:id/logs', mongoIdRule, handleValidation, getReviewLogs);

module.exports = router;
