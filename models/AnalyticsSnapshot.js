const mongoose = require('mongoose');

// AnalyticsSnapshot schema storing periodic business performance metrics and aggregations
const analyticsSnapshotSchema = new mongoose.Schema({
  businessId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Business', 
    required: true 
  },
  totalReviews: { 
    type: Number, 
    default: 0 
  },
  averageRating: { 
    type: Number, 
    default: 0 
  },
  sentimentScore: { 
    type: Number, 
    default: 0 
  },
  positiveCount: { 
    type: Number, 
    default: 0 
  },
  neutralCount: { 
    type: Number, 
    default: 0 
  },
  negativeCount: { 
    type: Number, 
    default: 0 
  },
  repliedCount: { 
    type: Number, 
    default: 0 
  },
  pendingCount: { 
    type: Number, 
    default: 0 
  },
  snapshotDate: { 
    type: Date, 
    default: Date.now 
  }
}, { 
  timestamps: true // Automatically tracks createdAt and updatedAt
});

// Compound index for querying time-series snapshots for a business
analyticsSnapshotSchema.index({ businessId: 1, snapshotDate: -1 });

module.exports = mongoose.model('AnalyticsSnapshot', analyticsSnapshotSchema);