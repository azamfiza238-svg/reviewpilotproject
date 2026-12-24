const mongoose = require('mongoose');

// Notification schema for managing alerts, system events, and review activities for users
const notificationSchema = new mongoose.Schema({
  userId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    required: true 
  },
  type: { 
    type: String, 
    enum: ['new_review', 'reply_approved', 'reply_sent', 'system', 'error'], 
    default: 'system' 
  },
  title: { 
    type: String, 
    required: true 
  },
  message: { 
    type: String, 
    required: true 
  },
  relatedReview: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Review' 
  },
  relatedBusiness: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Business' 
  },
  isRead: { 
    type: Boolean, 
    default: false 
  }
}, { 
  timestamps: true // Automatically tracks createdAt and updatedAt
});

// Compound index to filter unread user notifications and sort chronologically
notificationSchema.index({ userId: 1, isRead: 1 });
notificationSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);