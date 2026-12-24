const crypto = require('crypto');
const mongoose = require('mongoose');

/**
 * Compute HMAC-SHA256 signature for a webhook payload.
 */
function computeSignature(payloadString, secret) {
  return crypto.createHmac('sha256', secret).update(payloadString).digest('hex');
}

/**
 * Verify an HMAC signature using timing-safe comparison.
 */
function verifyWebhookSignature(payloadString, signatureHeader, secret) {
  if (!signatureHeader || !secret) return false;
  const signature = signatureHeader.replace(/^sha256=/i, '').trim();
  const expectedSignature = computeSignature(payloadString, secret);
  try {
    return crypto.timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expectedSignature, 'hex'));
  } catch {
    return false;
  }
}

/**
 * Record an internal webhook event in the database for audit / replay.
 */
async function logWebhookEvent(eventType, payload, source = 'internal') {
  try {
    const WebhookEvent = mongoose.model('WebhookEvent');
    await WebhookEvent.create({
      eventType,
      source,
      payload,
      status: 'processed',
      attempts: 1,
      receivedAt: new Date()
    });
  } catch (err) {
    console.warn('Failed to log WebhookEvent:', err.message);
  }
}

/**
 * Asynchronously dispatch an event to all matching active external WebhookSubscriptions.
 * Signs payloads with HMAC-SHA256 and records delivery outcomes into WebhookEvent.
 */
async function dispatchWebhookEvent(eventType, payload, context = {}) {
  // Always log internal audit event first
  await logWebhookEvent(eventType, payload, context.source || 'internal');

  try {
    const WebhookSubscription = mongoose.model('WebhookSubscription');
    const WebhookEvent = mongoose.model('WebhookEvent');

    const query = {
      isActive: true,
      events: eventType
    };

    if (context.userId) query.userId = context.userId;
    if (context.businessId) {
      query.$or = [
        { businessId: context.businessId },
        { businessId: null }
      ];
    }

    const subscriptions = await WebhookSubscription.find(query);
    if (!subscriptions || subscriptions.length === 0) return;

    const payloadString = JSON.stringify({
      event: eventType,
      timestamp: new Date().toISOString(),
      data: payload
    });

    // Fire dispatches in parallel
    for (const sub of subscriptions) {
      const signature = computeSignature(payloadString, sub.secret);
      const deliveryId = `del_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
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
            'User-Agent': 'ReviewPilot-Webhook-Dispatcher/2.0',
            'X-ReviewPilot-Event': eventType,
            'X-ReviewPilot-Delivery': deliveryId,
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
        lastError = err.name === 'AbortError' ? 'Webhook delivery timed out after 6 seconds' : err.message;
      }

      const durationMs = Date.now() - startTime;

      // Log delivery record
      await WebhookEvent.create({
        eventType,
        source: 'outbound_dispatch',
        targetUrl: sub.targetUrl,
        statusCode,
        durationMs,
        userId: sub.userId,
        subscriptionId: sub._id,
        payload,
        status: deliveryStatus,
        attempts: 1,
        lastError: lastError || undefined,
        receivedAt: new Date()
      }).catch(e => console.warn('Could not record outbound WebhookEvent:', e.message));
    }
  } catch (err) {
    console.warn('Error during dispatchWebhookEvent:', err.message);
  }
}

module.exports = {
  logWebhookEvent,
  dispatchWebhookEvent,
  computeSignature,
  verifyWebhookSignature
};
