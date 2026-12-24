const mongoose = require('mongoose');

// Business schema for storing company/location profiles managed by a user
const businessSchema = new mongoose.Schema({
  userId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    required: true 
  },
  businessName: { 
    type: String, 
    required: [true, 'Business name is required'], 
    trim: true 
  },
  googlePlaceId: { 
    type: String, 
    trim: true 
  },
  googleLocationName: {
    type: String,
    trim: true
  },
  googleAccountName: {
    type: String,
    trim: true
  },
  googleLocationTitle: {
    type: String,
    trim: true
  },
  googleProfileUrl: {
    type: String,
    trim: true
  },
  normalizedKey: {
    type: String,
    trim: true
  },
  googleLastSyncedAt: {
    type: Date
  },
  googleSyncStatus: {
    type: String,
    enum: ['idle', 'synced', 'error'],
    default: 'idle'
  },
  googleLastSyncError: {
    type: String,
    trim: true
  },
  category: { 
    type: String, 
    trim: true 
  },
  address: { 
    type: String, 
    trim: true 
  },
  location: {
    type: {
      type: String,
      enum: ['Point']
    },
    coordinates: {
      type: [Number],
      validate: {
        validator: (coordinates) =>
          coordinates.length === 2 &&
          coordinates[0] >= -180 &&
          coordinates[0] <= 180 &&
          coordinates[1] >= -90 &&
          coordinates[1] <= 90,
        message: 'Coordinates must contain valid longitude and latitude'
      }
    }
  },
  phone: { 
    type: String, 
    trim: true 
  },
  website: { 
    type: String, 
    trim: true 
  },
  status: { 
    type: String, 
    enum: ['active', 'inactive'], 
    default: 'active' 
  }
}, { 
  timestamps: true // Tracks creation and last update dates
});

// Indexes for fast querying by owner user and Google Place identifier
businessSchema.index({ userId: 1 });
businessSchema.index({ userId: 1, normalizedKey: 1 });
businessSchema.index({ googlePlaceId: 1 });
businessSchema.index({ location: '2dsphere' });

module.exports = mongoose.model('Business', businessSchema);