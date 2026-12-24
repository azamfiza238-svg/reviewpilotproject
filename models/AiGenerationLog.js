const mongoose = require('mongoose');

// AiGenerationLog schema for monitoring AI prompt executions, token usage, and performance
const aiGenerationLogSchema = new mongoose.Schema({
  reviewId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Review', 
    required: true 
  },
  businessId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Business' 
  },
  promptUsed: { 
    type: String 
  },
  aiResponse: { 
    type: String 
  },
  model: { 
    type: String, 
    default: 'gemini-3.5-flash-lite'
  },
  tokensUsed: { 
    type: Number 
  },
  durationMs: { 
    type: Number 
  },
  status: { 
    type: String, 
    enum: ['success', 'error'], 
    default: 'success' 
  },
  errorMessage: { 
    type: String 
  },
  generatedAt: { 
    type: Date, 
    default: Date.now 
  }
}, { 
  timestamps: true // Tracks createdAt and updatedAt
});

// Indexes for querying logs by review reference and generation timeline
aiGenerationLogSchema.index({ reviewId: 1 });
aiGenerationLogSchema.index({ generatedAt: -1 });

module.exports = mongoose.model('AiGenerationLog', aiGenerationLogSchema);