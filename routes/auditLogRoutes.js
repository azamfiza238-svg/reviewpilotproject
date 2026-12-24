const express = require('express');
const router = express.Router();

// Import controllers
const { getAuditLogs, getWebhookEvents } = require('../controllers/auditLogController');

// Import authentication and validation middleware
const { protect, authorize } = require('../middleware/auth');
const { paginationRules, handleValidation } = require('../middleware/validate');

// All audit log routes are protected and require a valid JWT token
router.use(protect);
router.use(authorize('admin'));

// Webhook events log
router.get('/webhooks', paginationRules, handleValidation, getWebhookEvents);

// Route: GET /api/audit-logs - Query audit trail with pagination and filters
router.get('/', paginationRules, handleValidation, getAuditLogs);

module.exports = router;
