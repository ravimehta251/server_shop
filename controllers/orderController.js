const Order = require('../models/Order');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const { createOrder, verifySignature } = require('../utils/razorpay');
const { v4: uuidv4 } = require('uuid');
const { sendEmail } = require('../utils/email');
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
        const subtotal = items.reduce((acc, item) => acc + (item.price * item.quantity), 0);
        const emailContent = `
          <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 20px; color: #333; max-width: 600px; margin: auto; border: 1px solid #eee; border-radius: 10px;">
            <div style="text-align: center; margin-bottom: 20px;">
              <h2 style="color: #E9668E; margin-bottom: 5px;">Order Confirmation</h2>
              <p style="color: #666;">Thank you for shopping with us!</p>
            </div>
            
            <div style="background-color: #f9f9f9; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
              <p style="margin: 5px 0;">Order ID: <strong>${orderId}</strong></p>
              <p style="margin: 5px 0;">Date: <strong>${new Date().toLocaleDateString()}</strong></p>
            </div>

            <h3 style="border-bottom: 2px solid #E9668E; padding-bottom: 10px; color: #333;">Items Ordered</h3>
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
              <thead>
                <tr style="background-color: #f4f4f4;">
                  <th style="padding: 12px 8px; text-align: left; border-bottom: 1px solid #ddd;">Product</th>
                  <th style="padding: 12px 8px; text-align: center; border-bottom: 1px solid #ddd;">Qty</th>
                  <th style="padding: 12px 8px; text-align: right; border-bottom: 1px solid #ddd;">Price</th>
                </tr>
              </thead>
              <tbody>
                ${items.map(item => `
                  <tr>
                    <td style="padding: 10px 8px; border-bottom: 1px solid #eee;">${item.title}</td>
                    <td style="padding: 10px 8px; text-align: center; border-bottom: 1px solid #eee;">${item.quantity}</td>
                    <td style="padding: 10px 8px; text-align: right; border-bottom: 1px solid #eee;">₹${item.price}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>

            <div style="margin-left: auto; width: 250px;">
              <div style="display: flex; justify-content: space-between; padding: 5px 0;">
                <span>Subtotal:</span>
                <span>₹${subtotal.toFixed(2)}</span>
              </div>
              ${req.body.discount > 0 ? `
              <div style="display: flex; justify-content: space-between; padding: 5px 0; color: #27ae60;">
                <span>Discount:</span>
                <span>- ₹${Number(req.body.discount).toFixed(2)}</span>
              </div>
              ` : ''}
              <div style="display: flex; justify-content: space-between; padding: 5px 0;">
                <span>Tax:</span>
                <span>₹${Number(req.body.tax || 0).toFixed(2)}</span>
              </div>
              <div style="display: flex; justify-content: space-between; padding: 5px 0;">
                <span>Delivery:</span>
                <span>₹${Number(req.body.deliveryCharge || 0).toFixed(2)}</span>
              </div>
              <div style="display: flex; justify-content: space-between; padding: 10px 0; border-top: 2px solid #E9668E; font-weight: bold; font-size: 1.2em; margin-top: 10px;">
                <span>Total:</span>
                <span>₹${Number(req.body.amount).toFixed(2)}</span>
              </div>
            </div>

            ${address ? `
            <div style="background-color: #f4f4f4; padding: 15px; border-radius: 8px; margin-top: 30px;">
              <h3 style="margin-top: 0; color: #333; border-bottom: 1px solid #ddd; padding-bottom: 5px;">Shipping & Contact Details</h3>
              <p style="margin: 5px 0; font-weight: bold;">${address.name}</p>
              <p style="margin: 5px 0;">${address.houseNo}, ${address.street}</p>
              <p style="margin: 5px 0;">${address.city}, ${address.state} - ${address.pinCode}</p>
              <p style="margin: 5px 0; border-top: 1px solid #ddd; padding-top: 5px; margin-top: 10px;">
                <strong>Contact Information:</strong>
              </p>
              <p style="margin: 5px 0;">Phone: ${address.phone}</p>
              <p style="margin: 5px 0;">Email: ${req.user?.email || 'N/A'}</p>
            </div>
            ` : ''}


            <div style="text-align: center; margin-top: 30px; font-size: 0.8em; color: #999;">
              <p>This is an automated email. Please do not reply.</p>
            </div>
          </div>
        `;

        // 1. Send to Customer
        try {
          await sendEmail(
            req.user?.email,
            `Order Placed Successfully: ${orderId}`,
            emailContent
          );
        } catch (e) { console.error('Customer email error:', e.message); }

        // 2. Send to Admin (Notification of New Order)
        try {
          const adminEmail = process.env.ADMIN_EMAIL || process.env.SENDER_EMAIL || 'ravi7481081raj25@gmail.com';
          await sendEmail(
            adminEmail,
            `🔔 NEW ORDER RECEIVED: ${orderId}`,
            `
            <div style="background-color: #ffdce5; padding: 20px; border-radius: 10px; border: 2px solid #E9668E; margin-bottom: 20px;">
              <h1 style="color: #d81b60; margin: 0;">New Order alert!</h1>
              <p style="font-size: 16px; color: #333;">You have received a new order <strong>${orderId}</strong> from <strong>${address.name}</strong> (${req.user?.email}).</p>
            </div>
            ${emailContent}
            `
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