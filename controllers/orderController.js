const Order = require('../models/Order');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const { createOrder, verifySignature } = require('../utils/razorpay');
const { v4: uuidv4 } = require('uuid');
const { sendOrderConfirmation } = require('../utils/email');
const { sendSMS } = require('../utils/sms');

const createPaymentOrder = async (req, res, next) => {
  try {
    const { amount } = req.body;
    const receipt = 'rcpt_' + Date.now();
    const order = await createOrder(amount, 'INR', receipt);
    res.json(order);
  } catch (err) { next(err); }
};

// Called after payment success from client with signature details
const confirmPayment = async (req, res, next) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, paymentMethod, address } = req.body;
    const valid = verifySignature({ razorpay_order_id, razorpay_payment_id, razorpay_signature });
    if (!valid && paymentMethod !== 'cod') return res.status(400).json({ message: 'Invalid signature' });

    let items = [];
    if (req.user) {
      if (req.user._id === 'dev-admin') {
        return res.status(400).json({ message: 'Orders not available for dev-admin' });
      }
      const cart = await Cart.findOne({ user: req.user._id }).populate('items.product');
      if (!cart || !cart.items.length) return res.status(400).json({ message: 'Cart empty' });
      items = cart.items.map(i => ({ product: i.product._id, title: i.product.title, quantity: i.quantity, price: i.price }));
      cart.items = [];
      await cart.save();
    } else {
      return res.status(400).json({ message: 'Guest checkout not supported in this route' });
    }

    for (const it of items) {
      await Product.findByIdAndUpdate(it.product, { $inc: { stock: -it.quantity } });
    }

    const orderId = 'ORDER-' + uuidv4().split('-')[0].toUpperCase();

    const order = await Order.create({
      orderId,
      user: req.user?._id,
      items,
      amount: req.body.amount,
      tax: req.body.tax || 0,
      deliveryCharge: req.body.deliveryCharge || 0,
      discount: req.body.discount || 0,
      paymentMethod: paymentMethod || 'razorpay',
      paymentStatus: paymentMethod === 'cod' ? 'pending' : 'paid',
      status: 'Placed',
      razorpayOrderId: razorpay_order_id,
      address: address
    });

    if (req.user) {
      const user = req.user;
      if (user.orders) {
        user.orders.push({ orderId: order.orderId, date: new Date() });
        await user.save();
      }
    }

    // Send success response early to prevent UI timeout
    res.json({ order });

    // --- Background Tasks ---
    // Use an IIFE to send notifications without blocking the response
    (async () => {
      try {
        const itemsHtml = items.map(item => `
          <tr>
            <td style="padding: 8px; border-bottom: 1px solid #ddd;">${item.title}</td>
            <td style="padding: 8px; border-bottom: 1px solid #ddd;">${item.quantity}</td>
            <td style="padding: 8px; border-bottom: 1px solid #ddd;">₹${item.price}</td>
          </tr>
        `).join('');

        const emailContent = `
          <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
            <h2 style="color: #E9668E;">Order Confirmation</h2>
            <p>Order ID: <strong>${orderId}</strong></p>
            <h3>Items Ordered</h3>
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
              <thead>
                <tr style="background-color: #f8f9fa;">
                  <th style="padding: 8px; text-align: left;">Product</th>
                  <th style="padding: 8px; text-align: left;">Qty</th>
                  <th style="padding: 8px; text-align: left;">Price</th>
                </tr>
              </thead>
              <tbody>${itemsHtml}</tbody>
            </table>
            <div style="text-align: right; margin-bottom: 20px;">
              <h3>Total Amount: ₹${req.body.amount}</h3>
            </div>
            ${address ? `
            <div style="background-color: #f8f9fa; padding: 15px; border-radius: 5px;">
              <h3 style="margin-top: 0;">Shipping Address</h3>
              <p style="margin: 5px 0;"><strong>${address.name}</strong></p>
              <p style="margin: 5px 0;">${address.houseNo}, ${address.street}</p>
              <p style="margin: 5px 0;">${address.city}, ${address.state} - ${address.pinCode}</p>
              <p style="margin: 5px 0;">Phone: ${address.phone}</p>
            </div>
            ` : ''}
          </div>
        `;

        // 1. Send to Customer
        try {
          await sendOrderConfirmation(
            req.user?.email,
            `Order Placed Successfully: ${orderId}`,
            emailContent
          );
        } catch (e) { console.error('Customer email error:', e.message); }

        // 2. Send to Admin
        try {
          await sendOrderConfirmation(
            process.env.ADMIN_EMAIL || process.env.FROM_EMAIL || 'ravi7481081raj25@gmail.com',
            `New Order Received: ${orderId}`,
            `<p style="color: red; font-weight: bold;">YOU HAVE A NEW ORDER!</p> ${emailContent}`
          );
        } catch (e) { console.error('Admin email error:', e.message); }

        try {
          await sendSMS(req.user?.phone || 'unknown', `Order confirmed: ${orderId}`);
        } catch (e) { console.error('SMS error:', e.message); }

      } catch (bgError) {
        console.error('Background Notification Error:', bgError);
      }
    })();
  } catch (err) { next(err); }
};

const getOrdersForUser = async (req, res, next) => {
  try {
    if (req.user._id === 'dev-admin') {
      return res.json([]);
    }
    const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 });
    res.json(orders);
  } catch (err) { next(err); }
};

module.exports = { createPaymentOrder, confirmPayment, getOrdersForUser };