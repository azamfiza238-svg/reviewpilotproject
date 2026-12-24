const mongoose = require('mongoose');

// User schema representing system users and authentication credentials
const userSchema = new mongoose.Schema({
  name: { 
    type: String, 
    required: [true, 'Name is required'], 
    trim: true 
  },
  email: { 
    type: String, 
    required: [true, 'Email is required'], 
    unique: true, 
    lowercase: true, 
    trim: true, 
    match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email'] 
  },
  password: { 
    type: String, 
    required: [true, 'Password is required'], 
    minlength: 6, 
    select: false // Do not include password in query results by default
  },
  role: { 
    type: String, 
    enum: ['user', 'admin'], 
    default: 'user' 
  },
  isEmailVerified: {
    type: Boolean,
    default: false
  },
  emailVerificationToken: {
    type: String,
    select: false
  },
  resetPasswordToken: {
    type: String,
    select: false
  },
  resetPasswordExpire: {
    type: Date,
    select: false
  }
}, { 
  timestamps: true // Automatically manages createdAt and updatedAt fields
});

module.exports = mongoose.model('User', userSchema);
