const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
  title: String,
  quantity: Number,
  price: Number
});

const orderSchema = new mongoose.Schema({
  orderId: { type: String, required: true, unique: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  items: [orderItemSchema],
  amount: Number,
  tax: Number,
  deliveryCharge: Number,
  discount: Number,
  paymentMethod: { type: String, enum: ['razorpay', 'cod'] },
  paymentStatus: { type: String, enum: ['pending', 'paid', 'failed'], default: 'pending' },
  status: { type: String, enum: ['Placed', 'Picked', 'Packed', 'Shipped', 'Out for delivery', 'Delivered', 'Returned', 'Cancelled'], default: 'Placed' },
  address: {
    name: String,
    phone: String,
    houseNo: String,
    street: String,
    landmark: String,
    city: String,
    state: String,
    pinCode: String,
    addressType: String
  },
  createdAt: { type: Date, default: Date.now },
  razorpayOrderId: String
}, { timestamps: true });

module.exports = mongoose.model('Order', orderSchema);