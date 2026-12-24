const express = require('express');
const router = express.Router();

// Import controllers
const {
  getNotifications,
  markAsRead,
  markAllAsRead,
  createNotification,
  deleteNotification
} = require('../controllers/notificationController');

// Import authentication and validation middleware
const { protect } = require('../middleware/auth');
const {
  notificationRules,
  paginationRules,
  mongoIdRule,
  handleValidation
} = require('../middleware/validate');

// All notification routes are protected and require a valid JWT token
router.use(protect);

// Routes for notifications collection (/api/notifications)
router.route('/')
  .get(paginationRules, handleValidation, getNotifications)
  .post(notificationRules, handleValidation, createNotification);

// Route to mark all notifications as read
router.patch('/read-all', markAllAsRead);

// Route to delete a notification by ID
router.route('/:id')
  .delete(mongoIdRule, handleValidation, deleteNotification);

// Route to mark an individual notification as read
router.patch('/:id/read', mongoIdRule, handleValidation, markAsRead);

module.exports = router;
