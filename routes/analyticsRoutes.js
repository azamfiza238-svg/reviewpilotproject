const express = require('express');
const router = express.Router();
const { param } = require('express-validator');

// Import controllers
const { getAnalytics, refreshAnalytics, getOverview } = require('../controllers/analyticsController');

// Import authentication middleware
const { protect } = require('../middleware/auth');
const { handleValidation } = require('../middleware/validate');
const businessIdRule = [param('businessId').isMongoId().withMessage('Invalid business ID format')];

// All analytics routes are protected and require a valid JWT token
router.use(protect);

// Global overview across all user's businesses
router.get('/', getOverview);
router.get('/overview/all', getOverview);

// Route: GET /api/analytics/:businessId - Fetch analytics data for a specific business
router.get('/:businessId', businessIdRule, handleValidation, getAnalytics);

// Route: POST /api/analytics/:businessId/refresh - Recompute/refresh analytics for a business
router.post('/:businessId/refresh', businessIdRule, handleValidation, refreshAnalytics);

module.exports = router;
