const mongoose = require('mongoose');

// ResponseSetting schema for configuring automated AI reply preferences per business
const responseSettingSchema = new mongoose.Schema({
  businessId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Business', 
    required: true, 
    unique: true 
  },
  tone: { 
    type: String, 
    enum: ['professional', 'friendly', 'formal', 'casual'], 
    default: 'professional' 
  },
  aiModel: { 
    type: String, 
    enum: ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gpt-4o-mini', 'gpt-4o'],
    default: 'gemini-3.5-flash-lite'
  },
  autoReplyEnabled: { 
    type: Boolean, 
    default: false 
  },
  customInstructions: { 
    type: String, 
    maxlength: 1000 
  },
  language: { 
    type: String, 
    default: 'en' 
  },
  maxReplyLength: { 
    type: Number, 
    default: 300 
  }
}, { 
  timestamps: true // Automatically maintains createdAt and updatedAt timestamps
});

module.exports = mongoose.model('ResponseSetting', responseSettingSchema);