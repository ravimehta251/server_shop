const User = require('../models/User');
const Product = require('../models/Product');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const Session = require('../models/Session');
const { sendEmail } = require('../utils/email');



const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

const createSession = async (userId, req, res) => {
  const sessionId = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7); // 7 days

  const deviceInfo = req.body.deviceInfo || {};
  const userAgent = req.headers['user-agent'] || '';
  const ip = req.headers['x-forwarded-for']?.split(',')[0] || req.ip;

  // Basic UA parsing
  const isMobile = /Mobile|Android|iPhone/i.test(userAgent);
  const deviceType = isMobile ? 'Mobile' : 'Desktop';

  let geo = { country: 'Local/Unknown', city: 'Unknown', isp: 'Unknown' };
  try {
    // Calling a free GeoIP API (ip-api.com)
    // Note: In production, consider a paid service or local MaxMind DB
    const response = await axios.get(`http://ip-api.com/json/${ip}`);
    if (response.data && response.data.status === 'success') {
      geo = {
        country: response.data.country,
        city: response.data.city,
        isp: response.data.isp
      };
    }
  } catch (err) {
    console.error('GeoIP lookup failed:', err.message);
  }

  await Session.create({
    userId,
    sessionId,
    expiresAt,
    ipAddress: ip,
    userAgent,
    deviceType,

    // Data from client
    screenResolution: deviceInfo.screenResolution,
    cpuCores: deviceInfo.cpuCores,
    deviceMemory: deviceInfo.deviceMemory,
    isTouchDevice: deviceInfo.isTouchDevice,
    language: deviceInfo.language,
    timezone: deviceInfo.timezone,
    networkType: deviceInfo.networkType,

    // Geolocation from IP
    country: geo.country,
    city: geo.city,
    isp: geo.isp
  });

  res.cookie('sessionId', sessionId, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  });

  return sessionId;
};



const register = async (req, res, next) => {
  try {
    const { name, email, password, phone } = req.body;
    if (!name || !email || !password) return res.status(400).json({ message: 'Missing required fields' });

    // Convert email to lowercase for consistency
    const lowerEmail = email.toLowerCase().trim();

    // Validate password length (minimum 8 characters)
    if (password.length < 8) {
      return res.status(400).json({ message: 'Password must be at least 8 characters long' });
    }

    // Validate password strength (uppercase, lowercase, number, special character)
    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
    if (!passwordRegex.test(password)) {
      return res.status(400).json({
        message: 'Password must contain uppercase, lowercase, number, and special character'
      });
    }

    const existing = await User.findOne({ email: lowerEmail });
    if (existing) return res.status(400).json({ message: 'Email already exists' });

    // Generate OTP
    const otp = generateOTP();

    // Hash password
    const hashed = await bcrypt.hash(password, 10);

    // Sign a temporary token containing registration details (valid for 15 mins)
    const pendingToken = jwt.sign(
      { name, email: lowerEmail, password: hashed, phone, otp },
      process.env.JWT_SECRET || 'devsecret',
      { expiresIn: '15m' }
    );

    // Send OTP email
    await sendEmail(
      lowerEmail,
      'Email Verification - OTP',
      `<div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 40px; color: #333; max-width: 500px; margin: auto; border: 1px solid #f0f0f0; border-radius: 16px; box-shadow: 0 10px 25px rgba(0,0,0,0.05);">
        <div style="text-align: center; margin-bottom: 30px;">
          <h2 style="color: #E9668E; font-size: 28px; margin-bottom: 10px;">Welcome to IntimaWell!</h2>
          <p style="color: #666; font-size: 16px;">We're excited to have you on board.</p>
        </div>
        <div style="background-color: #fff9fa; padding: 30px; border-radius: 12px; text-align: center; border: 1px solid #ffe4ea;">
          <p style="margin-bottom: 20px; font-weight: 500; color: #444;">Your verification OTP is:</p>
          <h1 style="color: #E9668E; font-size: 42px; letter-spacing: 8px; margin: 0; font-family: monospace;">${otp}</h1>
          <p style="margin-top: 20px; font-size: 13px; color: #999;">This code will expire in 10 minutes.</p>
        </div>
        <div style="margin-top: 30px; text-align: center; font-size: 14px; color: #777;">
          <p>If you didn't create an account, you can safely ignore this email.</p>
          <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
          <p style="font-size: 12px; color: #bbb;">© ${new Date().getFullYear()} IntimaWell. All rights reserved.</p>
        </div>
       </div>`
    );

    res.json({ message: 'OTP sent to your email. Please verify to complete registration.', email: lowerEmail, pendingToken });
  } catch (err) { next(err); }
};

const verifyOTP = async (req, res, next) => {
  try {
    const { pendingToken, otp } = req.body;
    if (!pendingToken || !otp) return res.status(400).json({ message: 'Missing token or OTP' });

    // Verify and decode the pending registration details
    let decoded;
    try {
      decoded = jwt.verify(pendingToken, process.env.JWT_SECRET || 'devsecret');
    } catch (err) {
      return res.status(400).json({ message: 'Registration session expired. Please register again.' });
    }

    const { name, email, password, phone, otp: correctOtp } = decoded;

    // Verify OTP
    if (correctOtp !== otp) {
      return res.status(400).json({ message: 'Wrong OTP. Please try again.' });
    }

    // Check if user somehow got created in the meantime
    const existing = await User.findOne({ email });
    if (existing) return res.status(400).json({ message: 'Email already exists' });

    // NOW save the user to the database
    const user = await User.create({
      name,
      email,
      password, // already hashed in register step
      phone,
      isVerified: true
    });

    // Create session
    await createSession(user._id, req, res);

    res.json({
      message: 'Email verified and account created successfully!',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isVerified: user.isVerified
      }
    });

  } catch (err) { next(err); }
};

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ message: 'Missing fields' });

    // Dev bypass for admin (fetched from .env)
    const adminUser = process.env.ADMIN_USER;
    const adminPass = process.env.ADMIN_PASSWORD;

    if (adminUser && adminPass && email === adminUser && password === adminPass) {
      const token = jwt.sign({ id: 'dev-admin' }, process.env.JWT_SECRET || 'devsecret', { expiresIn: '7d' });

      res.cookie('token', token, {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
      });

      return res.json({
        user: { id: 'dev-admin', name: 'Admin', email: adminUser, role: 'admin' }
      });
    }

    // Convert email to lowercase for consistency
    const lowerEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: lowerEmail });
    if (!user) return res.status(400).json({ message: 'Invalid credentials' });
    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(400).json({ message: 'Invalid credentials' });

    // Check if user is verified (Admins bypass verification)
    if (!user.isVerified && user.role !== 'admin') {
      return res.status(401).json({ message: 'Please verify your email before logging in.' });
    }

    await createSession(user._id, req, res);

    res.json({ user: { id: user._id, name: user.name, email: user.email, role: user.role } });

  } catch (err) { next(err); }
};

const logout = async (req, res) => {
  try {
    const { sessionId } = req.cookies;
    if (sessionId) {
      await Session.deleteOne({ sessionId });
    }

    res.cookie('sessionId', '', {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      expires: new Date(0)
    });
    res.status(200).json({ message: 'Logged out successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Logout failed' });
  }
};

const checkAuth = async (req, res) => {
  try {
    const { sessionId } = req.cookies;
    if (!sessionId) return res.status(401).json({ message: 'Not authenticated' });

    const session = await Session.findOne({ sessionId }).populate('userId');
    if (!session || session.expiresAt < new Date()) {
      if (session) await Session.deleteOne({ sessionId });
      return res.status(401).json({ message: 'Session expired' });
    }

    const user = session.userId;
    res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isVerified: user.isVerified
      }
    });
  } catch (err) {
    res.status(500).json({ message: 'Auth check failed' });
  }
};


const updateProfile = async (req, res, next) => {
  try {
    const userId = req.user._id;
    if (userId === 'dev-admin') {
      return res.status(400).json({ message: 'Profile update not available for dev-admin' });
    }
    const { name, email, phone } = req.body;

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    // Check if new email is already taken (if changed)
    if (email && email !== user.email) {
      const existingUser = await User.findOne({ email });
      if (existingUser) return res.status(400).json({ message: 'Email already in use' });
    }

    // Update fields
    if (name) user.name = name;
    if (email) user.email = email;
    if (phone) user.phone = phone;

    await user.save();

    res.json({
      message: 'Profile updated successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        addresses: user.addresses,
        role: user.role
      }
    });
  } catch (err) { next(err); }
};

const addAddress = async (req, res, next) => {
  try {
    const userId = req.user._id;
    if (userId === 'dev-admin') {
      return res.status(400).json({ message: 'Address operations not available for dev-admin' });
    }
    const { addressType, name, phone, houseNo, buildingName, street, landmark, city, district, state, pinCode, isDefault } = req.body;

    if (!addressType || !name || !phone || !houseNo || !street || !city || !district || !state || !pinCode) {
      return res.status(400).json({ message: 'Missing required address fields' });
    }

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    // If this is the first address, make it default regardless of input
    const shouldBeDefault = user.addresses.length === 0 || isDefault;

    const newAddress = {
      addressType,
      name,
      phone,
      houseNo,
      buildingName,
      street,
      landmark,
      city,
      district,
      state,
      pinCode,
      isDefault: shouldBeDefault
    };

    // If this is default, unset other defaults
    if (shouldBeDefault) {
      user.addresses.forEach(addr => addr.isDefault = false);
    }

    user.addresses.push(newAddress);
    await user.save();

    res.json({
      message: 'Address added successfully',
      addresses: user.addresses
    });
  } catch (err) { next(err); }
};

const deleteAddress = async (req, res, next) => {
  try {
    const userId = req.user._id;
    if (userId === 'dev-admin') {
      return res.status(400).json({ message: 'Address operations not available for dev-admin' });
    }
    const { addressId } = req.params;

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const addressIndex = user.addresses.findIndex(addr => addr._id.toString() === addressId);
    if (addressIndex === -1) return res.status(404).json({ message: 'Address not found' });

    const wasDefault = user.addresses[addressIndex].isDefault;
    user.addresses.splice(addressIndex, 1);

    // If we deleted the default address and there are other addresses, make the first one default
    if (wasDefault && user.addresses.length > 0) {
      user.addresses[0].isDefault = true;
    }

    await user.save();

    res.json({
      message: 'Address deleted successfully',
      addresses: user.addresses
    });
  } catch (err) { next(err); }
};

const setDefaultAddress = async (req, res, next) => {
  try {
    const userId = req.user._id;
    if (userId === 'dev-admin') {
      return res.status(400).json({ message: 'Address operations not available for dev-admin' });
    }
    const { addressId } = req.params;

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    let found = false;
    user.addresses.forEach(addr => {
      if (addr._id.toString() === addressId) {
        addr.isDefault = true;
        found = true;
      } else {
        addr.isDefault = false;
      }
    });

    if (!found) return res.status(404).json({ message: 'Address not found' });

    await user.save();
    res.json({
      message: 'Default address updated',
      addresses: user.addresses
    });
  } catch (err) { next(err); }
};


const getMyAddresses = async (req, res, next) => {
  try {
    const userId = req.user._id;
    if (userId === 'dev-admin') {
      return res.json({ addresses: [] });
    }
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    res.json({
      addresses: user.addresses || []
    });
  } catch (err) { next(err); }
};

const getWishlist = async (req, res, next) => {
  try {
    if (req.user._id === 'dev-admin') {
      return res.json([]);
    }
    const user = await User.findById(req.user._id).populate('wishlist');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user.wishlist);
  } catch (err) { next(err); }
};

const toggleWishlist = async (req, res, next) => {
  try {
    const { productId } = req.body;
    if (!productId) return res.status(400).json({ message: 'Product ID required' });

    // Handle dev-admin bypass
    if (req.user._id === 'dev-admin') {
      return res.status(400).json({ message: 'Wishlist not available for dev-admin' });
    }

    const mongoose = require('mongoose');
    if (!mongoose.Types.ObjectId.isValid(productId)) {
      return res.status(400).json({ message: 'Invalid Product ID format' });
    }

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (!user.wishlist) user.wishlist = [];

    // Use toString() safely and compare accurately
    const index = user.wishlist.findIndex(id => id && id.toString() === productId.toString());

    if (index === -1) {
      // Check if product exists before adding
      const productExists = await mongoose.model('Product').exists({ _id: productId });
      if (!productExists) return res.status(404).json({ message: 'Product not found' });

      user.wishlist.push(productId);
    } else {
      user.wishlist.splice(index, 1);
    }

    await user.save();
    res.json({ message: 'Wishlist updated', wishlist: user.wishlist });
  } catch (err) {
    console.error('Wishlist Toggle Error:', err);
    res.status(500).json({ message: 'Internal server error while updating wishlist' });
  }
};

const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: 'Email required' });

    const lowerEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: lowerEmail });
    if (!user) return res.status(400).json({ message: 'Email not found in our system' });

    // Generate OTP
    const resetOtp = generateOTP();
    const resetOtpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes validity

    // Update user with reset OTP
    user.resetOtp = resetOtp;
    user.resetOtpExpiry = resetOtpExpiry;
    await user.save();

    // Send OTP email
    await sendEmail(
      lowerEmail,
      'Password Reset - OTP',
      `<div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 40px; color: #333; max-width: 500px; margin: auto; border: 1px solid #f0f0f0; border-radius: 16px; box-shadow: 0 10px 25px rgba(0,0,0,0.05);">
        <div style="text-align: center; margin-bottom: 30px;">
          <h2 style="color: #E9668E; font-size: 28px; margin-bottom: 10px;">Reset Password</h2>
          <p style="color: #666; font-size: 16px;">Need a new start? Let's get you back in.</p>
        </div>
        <p style="text-align: center; font-size: 16px; line-height: 1.6;">Hi ${user.name}, you requested to reset your password. Use the code below to proceed:</p>
        <div style="background-color: #f7f9fc; padding: 30px; border-radius: 12px; text-align: center; border: 1px solid #edf2f7; margin: 25px 0;">
          <h1 style="color: #2d3748; font-size: 42px; letter-spacing: 8px; margin: 0; font-family: monospace;">${resetOtp}</h1>
          <p style="margin-top: 20px; font-size: 13px; color: #999;">This security code will expire in 10 minutes.</p>
        </div>
        <div style="margin-top: 30px; text-align: center; font-size: 14px; color: #777;">
          <p>If you didn't request a password reset, your account is still secure—just ignore this email.</p>
          <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
          <p style="font-size: 12px; color: #bbb;">IntimaWell Security Team</p>
        </div>
       </div>`
    );

    res.json({ message: 'OTP sent to your email. Check your inbox.' });
  } catch (err) { next(err); }
};

const verifyForgotOTP = async (req, res, next) => {
  try {
    const { email, otp } = req.body;
    if (!email || !otp) return res.status(400).json({ message: 'Email and OTP required' });

    const lowerEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: lowerEmail });
    if (!user) return res.status(400).json({ message: 'User not found' });

    // Check if OTP expired
    if (new Date() > user.resetOtpExpiry) {
      return res.status(400).json({ message: 'OTP expired. Please request a new one.' });
    }

    // Verify OTP
    if (user.resetOtp !== otp) {
      return res.status(400).json({ message: 'Wrong OTP. Please try again.' });
    }

    res.json({ message: 'OTP verified successfully. You can now reset your password.' });
  } catch (err) { next(err); }
};

const resetPassword = async (req, res, next) => {
  try {
    const { email, otp, password } = req.body;
    if (!email || !otp || !password) {
      return res.status(400).json({ message: 'Email, OTP, and password required' });
    }

    // Validate password length (minimum 8 characters)
    if (password.length < 8) {
      return res.status(400).json({ message: 'Password must be at least 8 characters long' });
    }

    // Validate password strength (uppercase, lowercase, number, special character)
    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
    if (!passwordRegex.test(password)) {
      return res.status(400).json({
        message: 'Password must contain uppercase, lowercase, number, and special character'
      });
    }

    const lowerEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: lowerEmail });
    if (!user) return res.status(400).json({ message: 'User not found' });

    // Check if OTP expired
    if (new Date() > user.resetOtpExpiry) {
      return res.status(400).json({ message: 'OTP expired. Please request a new one.' });
    }

    // Verify OTP
    if (user.resetOtp !== otp) {
      return res.status(400).json({ message: 'Wrong OTP. Please try again.' });
    }

    // Hash and update password
    const hashed = await bcrypt.hash(password, 10);
    user.password = hashed;
    user.resetOtp = null;
    user.resetOtpExpiry = null;
    await user.save();

    // Send confirmation email
    await sendEmail(
      lowerEmail,
      'Password Reset Successfully',
      `<div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 40px; color: #333; max-width: 500px; margin: auto; border: 1px solid #f0f0f0; border-radius: 16px; box-shadow: 0 10px 25px rgba(0,0,0,0.05); text-align: center;">
        <div style="background-color: #d1fae5; width: 60px; height: 60px; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 20px;">
          <span style="color: #059669; font-size: 30px;">✓</span>
        </div>
        <h2 style="color: #059669; font-size: 24px; margin-bottom: 10px;">Password Reset Successful</h2>
        <p style="color: #666; font-size: 16px; line-height: 1.6; margin-bottom: 25px;">
          Hi ${user.name}, your password has been successfully updated. You can now use your new password to sign in to your IntimaWell account.
        </p>
        <div style="margin-top: 30px; font-size: 14px; color: #777;">
          <p><strong>Didn't make this change?</strong> Please contact our support team immediately to secure your account.</p>
          <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
          <p style="font-size: 12px; color: #bbb;">IntimaWell Security Team</p>
        </div>
       </div>`
    );

    res.json({ message: 'Password reset successfully! You can now login with your new password.' });
  } catch (err) { next(err); }
};

module.exports = { register, verifyOTP, login, logout, checkAuth, updateProfile, addAddress, deleteAddress, setDefaultAddress, getMyAddresses, getWishlist, toggleWishlist, forgotPassword, verifyForgotOTP, resetPassword };