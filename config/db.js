const mongoose = require('mongoose');

let isConnected = false;
let retryTimeout = null;
let retryCount = 0;
const MAX_RETRIES = 12;
const RETRY_DELAY_MS = 10000;

const connectDB = async () => {
  if (isConnected) return;

  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    console.error('❌ MONGO_URI is not defined in environment variables.');
    return;
  }

  try {
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 10000,
    });

    isConnected = true;
    retryCount = 0;
    if (retryTimeout) clearTimeout(retryTimeout);
    console.log(`\n✅ MongoDB Connected successfully to host: ${conn.connection.host}`);
    console.log(`📦 Database: ${conn.connection.name}`);
  } catch (error) {
    isConnected = false;
    console.error('\n⚠️  MongoDB Connection Warning: ' + error.message);

    if (error.message.includes('Could not connect to any servers') || error.message.includes('whitelist')) {
      console.log('──────────────────────────────────────────────────────────────────');
      console.log('📌 MongoDB Atlas IP Whitelist Notice:');
      console.log('   Your current public IP needs to be added to MongoDB Atlas Network Access:');
      console.log('   👉 Steps: MongoDB Atlas -> Security -> Network Access -> Add IP Address');
      console.log(`   🔄 Retry ${retryCount + 1}/${MAX_RETRIES} in ${RETRY_DELAY_MS / 1000} seconds...`);
      console.log('──────────────────────────────────────────────────────────────────\n');
    }

    retryCount += 1;
    if (retryCount < MAX_RETRIES) {
      retryTimeout = setTimeout(connectDB, RETRY_DELAY_MS);
    } else {
      console.error('❌ MongoDB connection retries exhausted. Start the server after correcting database connectivity.');
    }
  }
};

mongoose.connection.on('disconnected', () => {
  isConnected = false;
  console.log('⚠️ MongoDB disconnected.');
});

mongoose.connection.on('reconnected', () => {
  isConnected = true;
  console.log('✅ MongoDB reconnected.');
});

module.exports = connectDB;
module.exports.isDbConnected = () => isConnected || mongoose.connection.readyState === 1;
