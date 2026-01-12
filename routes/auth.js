const router = require('express').Router();
const { register, verifyOTP, login, logout, checkAuth, updateProfile, addAddress, deleteAddress, setDefaultAddress, getMyAddresses, getWishlist, toggleWishlist, forgotPassword, verifyForgotOTP, resetPassword } = require('../controllers/authController');

const { authMiddleware } = require('../middleware/authMiddleware');

router.post('/register', register);
router.post('/verify-otp', verifyOTP);
router.post('/login', login);
router.get('/check-auth', checkAuth);
router.post('/logout', authMiddleware, logout);

router.post('/forgot-password', forgotPassword);
router.post('/verify-forgot-otp', verifyForgotOTP);
router.post('/reset-password', resetPassword);
router.put('/profile', authMiddleware, updateProfile);
router.get('/my-addresses', authMiddleware, getMyAddresses);
router.post('/address', authMiddleware, addAddress);
router.delete('/address/:addressId', authMiddleware, deleteAddress);
router.put('/address/default/:addressId', authMiddleware, setDefaultAddress);
router.get('/wishlist', authMiddleware, getWishlist);
router.post('/wishlist/toggle', authMiddleware, toggleWishlist);

module.exports = router;