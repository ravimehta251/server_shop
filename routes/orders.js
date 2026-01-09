const router = require('express').Router();
const { authMiddleware } = require('../middleware/authMiddleware');
const { createPaymentOrder, confirmPayment, getOrdersForUser } = require('../controllers/orderController');

router.post('/razorpay/order', authMiddleware, createPaymentOrder);
router.post('/razorpay/confirm', authMiddleware, confirmPayment);
router.get('/', authMiddleware, getOrdersForUser);

module.exports = router;