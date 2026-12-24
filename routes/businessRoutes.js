const express = require('express');
const { body } = require('express-validator');
const router = express.Router();

// Import controllers
const {
  getBusinesses,
  getBusiness,
  createBusiness,
  updateBusiness,
  deleteBusiness,
  getBusinessSettings,
  updateBusinessSettings,
  getGoogleStatus,
  connectGoogle,
  connectGoogleAccount,
  getGoogleSetupStatus,
  googleOAuthCallback,
  getGoogleLocations,
  getAvailableGoogleLocations,
  importGoogleLocation,
  selectGoogleLocation,
  disconnectGoogle,
  syncGoogleReviews,
  fetchBusinessReviewsByInput
} = require('../controllers/businessController');

// Import authentication and validation middleware
const { protect } = require('../middleware/auth');
const {
  businessRules,
  paginationRules,
  mongoIdRule,
  handleValidation
} = require('../middleware/validate');

router.get('/google/callback', googleOAuthCallback);

// All business routes are protected and require a valid JWT token
router.use(protect);

// Routes for root business resource (/api/businesses)
router.route('/')
  .get(paginationRules, handleValidation, getBusinesses)
  .post(businessRules, handleValidation, createBusiness);

// Connect business by name or Google Business Profile URL and fetch its stored MongoDB reviews
router.post('/fetch-reviews', fetchBusinessReviewsByInput);

// AI Response Settings for a business
router.route('/:id/settings')
  .get(mongoIdRule, handleValidation, getBusinessSettings)
  .put(mongoIdRule, handleValidation, updateBusinessSettings);

// Google Business Profile connection management
router.get('/google/setup-status', getGoogleSetupStatus);
router.post('/google/connect', connectGoogleAccount);
router.post('/google/disconnect', disconnectGoogle);
router.get('/google/locations', getAvailableGoogleLocations);
router.post(
  '/google/import',
  body('locationName').matches(/^locations\/[^/]+$/).withMessage('A valid Google location is required'),
  handleValidation,
  importGoogleLocation
);
router.get('/:id/google-status', mongoIdRule, handleValidation, getGoogleStatus);
router.post('/:id/google-connect', mongoIdRule, handleValidation, connectGoogle);
router.get('/:id/google-locations', mongoIdRule, handleValidation, getGoogleLocations);
router.post(
  '/:id/google-location',
  mongoIdRule,
  body('locationName').matches(/^locations\/[^/]+$/).withMessage('A valid Google location is required'),
  handleValidation,
  selectGoogleLocation
);
router.post('/:id/google-disconnect', mongoIdRule, handleValidation, disconnectGoogle);
router.post('/:id/sync-reviews', mongoIdRule, handleValidation, syncGoogleReviews);

// Routes for individual business resource by ID (/api/businesses/:id)
router.route('/:id')
  .get(mongoIdRule, handleValidation, getBusiness)
  .put(mongoIdRule, businessRules, handleValidation, updateBusiness)
  .delete(mongoIdRule, handleValidation, deleteBusiness);

module.exports = router;
