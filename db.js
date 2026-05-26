const mongoose = require('mongoose');

const connectDB = async () => {
  const uri = process.env.MONGODB_URI;
  if (!uri || uri.includes('<username>')) {
    console.warn("WARNING: MONGODB_URI is not set or contains placeholders in .env. Attempting local MongoDB connection...");
  }
  // If the MONGODB_URI is valid, connect to it; otherwise connect to localhost
  const connectionString = (uri && !uri.includes('<username>')) ? uri : 'mongodb://127.0.0.1:27017/deskflow';
  
  try {
    await mongoose.connect(connectionString);
    console.log(`MongoDB connected successfully to: ${connectionString.split('@')[1] || connectionString}`);
  } catch (error) {
    console.error('MongoDB connection failure:', error.message);
    console.error('Please configure a valid MONGODB_URI in your .env file. The server will remain running but database operations will fail.');
  }
};

module.exports = connectDB;
