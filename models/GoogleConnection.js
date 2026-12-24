const mongoose = require('mongoose');

// GoogleConnection schema for storing OAuth credentials and token metadata
const googleConnectionSchema = new mongoose.Schema({
  userId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    required: true 
  },
  googleAccountId: { 
    type: String, 
    required: true 
  },
  googleAccountNames: [{
    type: String
  }],
  googleAccountsFetchedAt: {
    type: Date
  },
  accessToken: { 
    type: String, 
    required: true, 
    select: false // Conceal sensitive tokens from default queries
  },
  refreshToken: { 
    type: String, 
    required: true, 
    select: false // Conceal sensitive tokens from default queries
  },
  tokenExpiry: { 
    type: Date 
  },
  connectedAt: {
    type: Date
  },
  disconnectedAt: {
    type: Date
  },
  scopes: [{ 
    type: String 
  }],
  status: { 
    type: String, 
    enum: ['active', 'expired', 'revoked'], 
    default: 'active' 
  }
}, { 
  timestamps: true // Automatically tracks createdAt and updatedAt
});

// Indexes for fast lookup by userId and googleAccountId
googleConnectionSchema.index({ userId: 1 });
googleConnectionSchema.index({ googleAccountId: 1 });

module.exports = mongoose.model('GoogleConnection', googleConnectionSchema);