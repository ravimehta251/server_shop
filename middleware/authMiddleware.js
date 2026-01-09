const jwt = require('jsonwebtoken');
const User = require('../models/User');

const authMiddleware = async (req, res, next) => {
  const token = req.cookies.token || req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ message: 'No token, authorization denied' });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'devsecret');

    if (decoded.id === 'dev-admin') {
      const adminUser = process.env.ADMIN_USER || 'admin';
      req.user = { _id: 'dev-admin', name: 'Admin', email: adminUser, role: 'admin' };
    } else {
      req.user = await User.findById(decoded.id).select('-password');
    }

    if (!req.user) return res.status(401).json({ message: 'Invalid token' });
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Token is not valid' });
  }
};

const adminMiddleware = (req, res, next) => {
  if (req.user?.role !== 'admin') return res.status(403).json({ message: 'Admin only' });
  next();
};

module.exports = { authMiddleware, adminMiddleware };