const mongoose = require('mongoose');
const { computeSignature, verifyWebhookSignature, dispatchWebhookEvent } = require('../utils/webhook');

const WebhookSubscription = mongoose.model('WebhookSubscription');
const WebhookEvent = mongoose.model('WebhookEvent');
const Business = mongoose.model('Business');
const Review = mongoose.model('Review');

// @desc    List user's webhook subscriptions
// @route   GET /api/webhooks/subscriptions
// @access  Private
const getSubscriptions = async (req, res, next) => {
  try {
    const subscriptions = await WebhookSubscription.find({ userId: req.user._id })
      .populate('businessId', 'businessName category')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      count: subscriptions.length,
      data: subscriptions
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a new webhook subscription
// @route   POST /api/webhooks/subscriptions
// @access  Private
const createSubscription = async (req, res, next) => {
  try {
    const { targetUrl, events, businessId } = req.body;

    if (!targetUrl || typeof targetUrl !== 'string') {
      return res.status(400).json({ success: false, message: 'A valid targetUrl is required' });
    }

    try {
      new URL(targetUrl);
    } catch {
      return res.status(400).json({ success: false, message: 'Target URL must be a valid HTTP or HTTPS URL' });
    }

    if (businessId) {
      if (!mongoose.isValidObjectId(businessId)) {
        return res.status(400).json({ success: false, message: 'Invalid business ID format' });
      }
      const biz = await Business.findOne({ _id: businessId, userId: req.user._id });
      if (!biz) {
        return res.status(404).json({ success: false, message: 'Business not found' });
      }
    }

    const subscription = await WebhookSubscription.create({
      userId: req.user._id,
      businessId: businessId || null,
      targetUrl: targetUrl.trim(),
      events: Array.isArray(events) && events.length > 0 ? events : undefined
    });

    res.status(201).json({
      success: true,
      message: 'Webhook subscription created successfully',
      data: subscription
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a webhook subscription
// @route   DELETE /api/webhooks/subscriptions/:id
// @access  Private
const deleteSubscription = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid subscription ID format' });
    }

    const subscription = await WebhookSubscription.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id
    });

    if (!subscription) {
      return res.status(404).json({ success: false, message: 'Webhook subscription not found' });
    }

    res.json({ success: true, message: 'Webhook subscription deleted successfully' });
  } catch (error) {
    next(error);
  }
};

// @desc    Send a test ping event to a webhook subscription
// @route   POST /api/webhooks/subscriptions/:id/test
// @access  Private
const testSubscription = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid subscription ID format' });
    }

    const sub = await WebhookSubscription.findOne({ _id: req.params.id, userId: req.user._id });
    if (!sub) {
      return res.status(404).json({ success: false, message: 'Webhook subscription not found' });
    }

    const testPayload = {
      message: 'Ping from ReviewPilot Webhook Engine',
      subscriptionId: sub._id.toString(),
      targetUrl: sub.targetUrl,
      timestamp: new Date().toISOString()
    };

    const payloadString = JSON.stringify({
      event: 'ping',
      timestamp: new Date().toISOString(),
      data: testPayload
    });

    const signature = computeSignature(payloadString, sub.secret);
    const startTime = Date.now();

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    let deliveryStatus = 'processed';
    let statusCode = null;
    let lastError = null;

    try {
      const response = await fetch(sub.targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'ReviewPilot-Webhook-Test/2.0',
          'X-ReviewPilot-Event': 'ping',
          'X-ReviewPilot-Delivery': `ping_${Date.now()}`,
          'X-ReviewPilot-Signature': `sha256=${signature}`
        },
        body: payloadString,
        signal: controller.signal
      });

      clearTimeout(timeoutId);
      statusCode = response.status;
      if (!response.ok) {
        deliveryStatus = 'failed';
        lastError = `HTTP ${response.status} ${response.statusText}`;
      }
    } catch (err) {
      clearTimeout(timeoutId);
      deliveryStatus = 'failed';
      lastError = err.name === 'AbortError' ? 'Ping timed out after 6 seconds' : err.message;
    }

    const durationMs = Date.now() - startTime;

    await WebhookEvent.create({
      eventType: 'ping',
      source: 'test_ping',
      targetUrl: sub.targetUrl,
      statusCode,
      durationMs,
      userId: req.user._id,
      subscriptionId: sub._id,
      payload: testPayload,
      status: deliveryStatus,
      attempts: 1,
      lastError: lastError || undefined,
      receivedAt: new Date()
    });

    res.json({
      success: deliveryStatus === 'processed',
      statusCode,
      durationMs,
      message: deliveryStatus === 'processed' ? 'Test ping delivered successfully' : `Test ping failed: ${lastError}`,
      lastError
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get webhook delivery logs / events
// @route   GET /api/webhooks/events
// @access  Private
const getWebhookEvents = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;

    const query = {
      $or: [
        { userId: req.user._id },
        { source: 'internal' }
      ]
    };

    if (req.query.status) query.status = req.query.status;
    if (req.query.eventType) query.eventType = req.query.eventType;

    const [events, total] = await Promise.all([
      WebhookEvent.find(query)
        .sort({ receivedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      WebhookEvent.countDocuments(query)
    ]);

    res.json({
      success: true,
      count: events.length,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      },
      data: events
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Inbound Webhook Listener (receives events from external platforms / Google)
// @route   POST /api/webhooks/incoming
// @access  Public / Verified by Signature
const handleInboundWebhook = async (req, res, next) => {
  try {
    const rawSignature = req.headers['x-reviewpilot-signature'] || req.headers['x-hub-signature-256'];
    const { eventType, payload, secret } = req.body;

    if (!eventType) {
      return res.status(400).json({ success: false, message: 'Missing eventType in webhook body' });
    }

    // If an inbound secret or signature is supplied, verify it
    if (rawSignature && secret) {
      const isValid = verifyWebhookSignature(JSON.stringify(payload), rawSignature, secret);
      if (!isValid) {
        return res.status(401).json({ success: false, message: 'Invalid webhook HMAC signature' });
      }
    }

    // Record incoming webhook event
    const eventRecord = await WebhookEvent.create({
      eventType: eventType.includes('.') ? eventType : `incoming.${eventType}`,
      source: 'inbound_webhook',
      payload: payload || req.body,
      status: 'processed',
      attempts: 1,
      receivedAt: new Date()
    });

    res.json({
      success: true,
      message: 'Inbound webhook event received and processed',
      eventId: eventRecord._id
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSubscriptions,
  createSubscription,
  deleteSubscription,
  testSubscription,
  getWebhookEvents,
  handleInboundWebhook
};
