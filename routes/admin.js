const router = require('express').Router();
const { authMiddleware, adminMiddleware } = require('../middleware/authMiddleware');
const { listOrders, updateOrderStatus, listUsers, updateUser, deleteUser } = require('../controllers/adminController');

router.get('/orders', authMiddleware, adminMiddleware, listOrders);
router.put('/orders/:orderId/status', authMiddleware, adminMiddleware, updateOrderStatus);
router.get('/users', authMiddleware, adminMiddleware, listUsers);
router.put('/users/:id', authMiddleware, adminMiddleware, updateUser);
router.delete('/users/:id', authMiddleware, adminMiddleware, deleteUser);

module.exports = router;
