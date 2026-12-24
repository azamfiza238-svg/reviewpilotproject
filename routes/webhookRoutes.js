const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  getSubscriptions,
  createSubscription,
  deleteSubscription,
  testSubscription,
  getWebhookEvents,
  handleInboundWebhook
} = require('../controllers/webhookController');

// Inbound webhook listener (public / verified by HMAC signature)
router.post('/incoming', handleInboundWebhook);

// Protected webhook management routes
router.use(protect);

router.route('/subscriptions')
  .get(getSubscriptions)
  .post(createSubscription);

router.route('/subscriptions/:id')
  .delete(deleteSubscription);

router.post('/subscriptions/:id/test', testSubscription);

router.get('/events', getWebhookEvents);

module.exports = router;
