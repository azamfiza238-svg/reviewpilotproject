const mongoose = require('mongoose');

// WebhookEvent schema for logging incoming and outgoing webhook event payloads
const webhookEventSchema = new mongoose.Schema({
  eventType: { 
    type: String, 
    required: true,
    trim: true
  },
  source: { 
    type: String, 
    default: 'internal' 
  },
  payload: { 
    type: mongoose.Schema.Types.Mixed, 
    required: true 
  },
  targetUrl: {
    type: String
  },
  statusCode: {
    type: Number
  },
  durationMs: {
    type: Number
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  subscriptionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'WebhookSubscription'
  },
  status: { 
    type: String, 
    enum: ['received', 'processing', 'processed', 'failed'], 
    default: 'received' 
  },
  attempts: { 
    type: Number, 
    default: 0 
  },
  lastError: { 
    type: String 
  },
  receivedAt: { 
    type: Date, 
    default: Date.now 
  }
}, { 
  timestamps: true // Automatically tracks createdAt and updatedAt
});

// Indexes for filtering events, status processing, and time-based retrieval
webhookEventSchema.index({ eventType: 1 });
webhookEventSchema.index({ status: 1 });
webhookEventSchema.index({ receivedAt: -1 });

module.exports = mongoose.model('WebhookEvent', webhookEventSchema);