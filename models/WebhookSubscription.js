const mongoose = require('mongoose');
const crypto = require('crypto');

// WebhookSubscription schema for managing external webhooks and HMAC signing
const webhookSubscriptionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  businessId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Business'
  },
  targetUrl: {
    type: String,
    required: [true, 'Target URL is required'],
    trim: true
  },
  secret: {
    type: String,
    default: () => crypto.randomBytes(24).toString('hex')
  },
  events: {
    type: [String],
    enum: [
      'review.created',
      'review.approved',
      'review.replied',
      'business.created',
      'business.updated',
      'ping'
    ],
    default: ['review.created', 'review.approved', 'review.replied']
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

webhookSubscriptionSchema.index({ userId: 1 });
webhookSubscriptionSchema.index({ businessId: 1 });

module.exports = mongoose.model('WebhookSubscription', webhookSubscriptionSchema);
