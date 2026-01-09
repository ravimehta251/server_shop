const router = require('express').Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { authMiddleware, adminMiddleware } = require('../middleware/authMiddleware');
const {
  listProducts, getProduct, createProduct, updateProduct, deleteProduct, addReview, getHeroProduct, getCategorySamples
} = require('../controllers/productController');

const uploadsDir = path.join(__dirname, '..', 'uploads');
try {
  if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir);
} catch (err) {
  // Vercel has read-only file system, ignore mkdir errors
  console.log('Note: uploads directory creation skipped (expected on serverless platforms)');
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, unique + '-' + file.originalname);
  }
});
const upload = multer({ storage });

router.get('/category-samples', getCategorySamples);
router.get('/hero', getHeroProduct);
router.get('/', listProducts);
router.get('/:id', getProduct);
router.post('/', authMiddleware, adminMiddleware, upload.array('images', 5), createProduct);
router.put('/:id', authMiddleware, adminMiddleware, upload.array('images', 5), updateProduct);
router.delete('/:id', authMiddleware, adminMiddleware, deleteProduct);
router.post('/:id/reviews', authMiddleware, addReview);

module.exports = router;