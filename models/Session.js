const mongoose = require('mongoose');

const sessionSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    sessionId: {
        type: String,
        required: true,
        unique: true
    },
    expiresAt: {
        type: Date,
        required: true,
        index: { expires: 0 }
    },
    // Network Information
    ipAddress: String,
    country: String,
    city: String,
    isp: String,
    networkType: String, // WiFi, mobile, etc

    // Device & Browser Information
    userAgent: String,
    browser: String,
    os: String,
    deviceType: String, // Mobile/Desktop/Tablet

    // Hardware Information (Client-side)
    screenResolution: String,
    cpuCores: Number,
    deviceMemory: Number,
    isTouchDevice: Boolean,

    // Locale Information
    language: String,
    timezone: String,

    // Behavioral Information
    lastActive: { type: Date, default: Date.now }
}, { timestamps: true });


module.exports = mongoose.model('Session', sessionSchema);
