const mongoose = require('mongoose');

// AuditLog schema for maintaining an immutable record of system actions and user activity
const auditLogSchema = new mongoose.Schema({
  userId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User' 
  },
  action: { 
    type: String, 
    required: true 
  },
  resource: { 
    type: String 
  },
  resourceId: { 
    type: mongoose.Schema.Types.ObjectId 
  },
  details: { 
    type: String 
  },
  ipAddress: { 
    type: String 
  },
  userAgent: { 
    type: String 
  },
  timestamp: { 
    type: Date, 
    default: Date.now 
  }
}, { 
  timestamps: true // Automatically tracks createdAt and updatedAt
});

// Indexes for searching activity by user, action type, and chronological order
auditLogSchema.index({ userId: 1 });
auditLogSchema.index({ action: 1 });
auditLogSchema.index({ timestamp: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);