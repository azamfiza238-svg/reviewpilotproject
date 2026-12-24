const mongoose = require('mongoose');

// Review schema for tracking customer reviews, ratings, and AI replies
const reviewSchema = new mongoose.Schema({
  businessId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Business', 
    required: true 
  },
  reviewId: { 
    type: String, 
    required: true 
  },
  googleReviewName: {
    type: String
  },
  authorName: { 
    type: String, 
    default: 'Anonymous' 
  },
  rating: { 
    type: Number, 
    required: true, 
    min: 1, 
    max: 5 
  },
  comment: { 
    type: String 
  },
  sentiment: { 
    type: String, 
    enum: ['positive', 'neutral', 'negative'], 
    default: 'neutral' 
  },
  source: {
    type: String,
    enum: ['google', 'manual', 'sample'],
    default: 'manual'
  },
  aiReplyText: { 
    type: String 
  },
  editedReplyText: { 
    type: String 
  },
  replyStatus: { 
    type: String, 
    enum: ['pending', 'generated', 'edited', 'approved', 'sent', 'skipped', 'failed'], 
    default: 'pending' 
  },
  reviewDate: { 
    type: Date, 
    default: Date.now 
  },
  repliedAt: { 
    type: Date 
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true }
});

reviewSchema.virtual('customerName').get(function () {
  return this.authorName;
});

reviewSchema.virtual('reviewText').get(function () {
  return this.comment;
});

// Indexes for common queries: business filtering, status checks, sentiment, and chronology
reviewSchema.index({ businessId: 1, reviewId: 1 }, { unique: true });
reviewSchema.index({ businessId: 1 });
reviewSchema.index({ replyStatus: 1 });
reviewSchema.index({ sentiment: 1 });
reviewSchema.index({ reviewDate: -1 });

module.exports = mongoose.model('Review', reviewSchema);