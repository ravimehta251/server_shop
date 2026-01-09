const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const uri = process.env.MONGO_URI;
    if (!uri) {
      throw new Error('MONGO_URI is not defined in environment variables');
    }

    await mongoose.connect(uri);
    console.log('MongoDB Atlas connected successfully');
  } catch (err) {
    console.error('MongoDB connection error:', err.message);
    // Log more details for debugging if needed
    if (err.message.includes('password')) {
      console.error('Tip: Make sure special characters in your password are URL encoded (e.g., @ as %40)');
    }
    process.exit(1);
  }
};

module.exports = connectDB;