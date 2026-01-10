const mongoose = require('mongoose');

const addressSchema = new mongoose.Schema({
  addressType: { type: String, enum: ['home', 'office', 'friend'], required: true }, // Type of address
  name: { type: String, required: true },    // Recipient's name
  phone: { type: String, required: true },   // Recipient's phone
  houseNo: { type: String, required: true }, // House / Flat No.
  buildingName: { type: String },            // Building Name
  street: { type: String, required: true },  // Street / Area / Locality Name
  landmark: { type: String },                // Landmark (optional)
  city: { type: String, required: true },    // City / Town
  district: { type: String, required: true }, // District
  state: { type: String, required: true },   // State
  pinCode: { type: String, required: true }, // PIN Code
  isDefault: { type: Boolean, default: false }, // Mark as default address
  createdAt: { type: Date, default: Date.now }
});

const orderRefSchema = new mongoose.Schema({
  orderId: String,
  date: Date
});

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  phone: { type: String },
  addresses: [addressSchema], // Multiple addresses
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  orders: [orderRefSchema],
  wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
  paymentPreferences: {
    razorpayCustomerId: String
  },
  isVerified: { type: Boolean, default: false },
  otp: { type: String },
  otpExpiry: { type: Date },
  resetOtp: { type: String },
  resetOtpExpiry: { type: Date }
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);