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
        index: { expires: 0 } // This will auto-delete the document when expiresAt is reached
    },
    userAgent: String,
    ipAddress: String
}, { timestamps: true });

module.exports = mongoose.model('Session', sessionSchema);
