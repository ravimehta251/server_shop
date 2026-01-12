const Session = require('../models/Session');
const User = require('../models/User');

const authMiddleware = async (req, res, next) => {
  const { sessionId } = req.cookies;
  if (!sessionId) return res.status(401).json({ message: 'No session, authorization denied' });

  try {
    const session = await Session.findOne({ sessionId }).populate('userId');

    if (!session || session.expiresAt < new Date()) {
      if (session) await Session.deleteOne({ sessionId });
      return res.status(401).json({ message: 'Session expired or invalid' });
    }

    req.user = session.userId;

    if (!req.user) return res.status(401).json({ message: 'User not found' });
    next();
  } catch (err) {
    return res.status(500).json({ message: 'Authentication error' });
  }
};


const adminMiddleware = (req, res, next) => {
  if (req.user?.role !== 'admin') return res.status(403).json({ message: 'Admin only' });
  next();
};

module.exports = { authMiddleware, adminMiddleware };