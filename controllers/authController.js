const User = require('../models/User');
const Product = require('../models/Product');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { sendOrderConfirmation } = require('../utils/email');

// Generate 6-digit OTP
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

const register = async (req, res, next) => {
  try {
    const { name, email, password, phone } = req.body;
    if (!name || !email || !password) return res.status(400).json({ message: 'Missing required fields' });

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

    const existing = await User.findOne({ email });
    if (existing) return res.status(400).json({ message: 'Email already exists' });

    // Generate OTP
    const otp = generateOTP();
    const otpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes validity

    // Hash password
    const hashed = await bcrypt.hash(password, 10);

    // Create user with OTP
    const user = await User.create({
      name,
      email,
      password: hashed,
      phone,
      otp,
      otpExpiry,
      isVerified: false
    });

    // Send OTP email
    await sendOrderConfirmation(
      email,
      'Email Verification - OTP',
      `<h2>Welcome to IntimaWell!</h2>
       <p>Hi ${name},</p>
       <p>Your OTP for email verification is:</p>
       <h1>${otp}</h1>
       <p>This OTP will expire in 10 minutes.</p>
       <p>If you didn't request this, please ignore this email.</p>`
    );

    res.json({ message: 'OTP sent to your email. Please verify to complete registration.', email });
  } catch (err) { next(err); }
};

const verifyOTP = async (req, res, next) => {
  try {
    const { email, otp } = req.body;
    if (!email || !otp) return res.status(400).json({ message: 'Email and OTP required' });

    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: 'User not found' });

    // Check if OTP expired
    if (new Date() > user.otpExpiry) {
      return res.status(400).json({ message: 'OTP expired. Please register again.' });
    }

    // Verify OTP
    if (user.otp !== otp) {
      return res.status(400).json({ message: 'Wrong OTP. Please try again.' });
    }

    // Mark user as verified
    user.isVerified = true;
    user.otp = null;
    user.otpExpiry = null;
    await user.save();

    // Generate JWT token
    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });

    // Set cookie
    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    res.json({
      message: 'Email verified successfully!',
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
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
      });

      return res.json({
        user: { id: 'dev-admin', name: 'Admin', email: adminUser, role: 'admin' }
      });
    }

    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: 'Invalid credentials' });
    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(400).json({ message: 'Invalid credentials' });

    // Check if user is verified (Admins bypass verification)
    if (!user.isVerified && user.role !== 'admin') {
      return res.status(401).json({ message: 'Please verify your email before logging in.' });
    }

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });

    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    res.json({ user: { id: user._id, name: user.name, email: user.email, role: user.role } });
  } catch (err) { next(err); }
};

const logout = async (req, res) => {
  res.cookie('token', '', {
    httpOnly: true,
    expires: new Date(0)
  });
  res.status(200).json({ message: 'Logged out successfully' });
};

const updateProfile = async (req, res, next) => {
  try {
    const userId = req.user._id;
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
    const { addressType, name, phone, houseNo, buildingName, street, landmark, city, district, state, pinCode, isDefault } = req.body;

    if (!addressType || !name || !phone || !houseNo || !street || !city || !district || !state || !pinCode) {
      return res.status(400).json({ message: 'Missing required address fields' });
    }

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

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
      isDefault: isDefault || false
    };

    // If this is default, unset other defaults
    if (isDefault) {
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
    const { addressId } = req.params;

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    user.addresses = user.addresses.filter(addr => addr._id.toString() !== addressId);
    await user.save();

    res.json({
      message: 'Address deleted successfully',
      addresses: user.addresses
    });
  } catch (err) { next(err); }
};

const getMyAddresses = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    res.json({
      addresses: user.addresses || []
    });
  } catch (err) { next(err); }
};

const getWishlist = async (req, res, next) => {
  try {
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

module.exports = { register, verifyOTP, login, logout, updateProfile, addAddress, deleteAddress, getMyAddresses, getWishlist, toggleWishlist };