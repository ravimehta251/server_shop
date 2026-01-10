const Product = require('../models/Product');
const Review = require('../models/Review');

const listProducts = async (req, res, next) => {
  try {
    const { category, q, sort, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (category) {
      filter.category = { $in: [new RegExp(`^${category}$`, 'i')] };
    }

    if (q) {
      // Escape special regex characters to prevent ReDoS
      const safeQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { title: new RegExp(safeQ, 'i') },
        { description: new RegExp(safeQ, 'i') }
      ];
    }

    // Whitelist sort fields to prevent unexpected behavior
    const allowedSortFields = ['price', 'rating', 'createdAt', 'title'];
    const sortField = allowedSortFields.includes(sort) ? sort : 'createdAt';

    const products = await Product.find(filter)
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .sort({ [sortField]: -1 });
    res.json(products);
  } catch (err) { next(err); }
};

const getProduct = async (req, res, next) => {
  try {
    const mongoose = require('mongoose');
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid Product ID format' });
    }

    const product = await Product.findById(req.params.id).populate({
      path: 'reviews',
      populate: { path: 'user', select: 'name' }
    });
    if (!product) return res.status(404).json({ message: 'Product not found' });
    res.json(product);
  } catch (err) { next(err); }
};

const getHeroProduct = async (req, res, next) => {
  try {
    let products = await Product.find({ isHero: true }).limit(5);
    if (products.length === 0) {
      // Fallback to latest products if no hero set
      products = await Product.find().sort({ createdAt: -1 }).limit(5);
    }
    res.json(products);
  } catch (err) { next(err); }
};

const getCategorySamples = async (req, res, next) => {
  try {
    const categories = ['Best Seller', 'Trending', 'New Arrival', 'Her', 'His', 'Couple', 'Lotion'];
    const samples = {};

    for (const cat of categories) {
      const product = await Product.findOne({ category: cat }).sort({ createdAt: -1 });
      if (product && product.images?.length > 0) {
        samples[cat] = product.images[0];
      }
    }

    res.json(samples);
  } catch (err) { next(err); }
};

const createProduct = async (req, res, next) => {
  try {
    const { title, description, category, price, stock, buyingPrice, mrp, images: bodyImages, isHero, specifications, setcon } = req.body;

    // Combine images from multi-part upload (if any) and body (ImgBB links)
    const fileImages = req.files?.map(f => `/uploads/${f.filename}`) || [];
    const images = bodyImages ? [...(Array.isArray(bodyImages) ? bodyImages : [bodyImages]), ...fileImages] : fileImages;

    // No longer unsetting other hero products to allow multiple heroes (up to 5)

    const product = await Product.create({
      title,
      description,
      category,
      price,
      stock,
      buyingPrice,
      mrp,
      images,
      isHero: isHero === true || isHero === 'true',
      specifications,
      setcon
    });
    res.json(product);
  } catch (err) { next(err); }
};

const updateProduct = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: 'Not found' });

    const { title, description, category, price, stock, buyingPrice, mrp, images: bodyImages, isHero, specifications, setcon } = req.body;

    product.title = title ?? product.title;
    product.description = description ?? product.description;
    product.category = category ?? product.category;
    product.price = price ?? product.price;
    product.stock = stock ?? product.stock;
    product.buyingPrice = buyingPrice ?? product.buyingPrice;
    product.mrp = mrp ?? product.mrp;

    if (isHero !== undefined) {
      product.isHero = isHero === true || isHero === 'true';
    }

    product.specifications = specifications ?? product.specifications;
    product.setcon = setcon ?? product.setcon;

    // Handle images: if bodyImages is provided, use it. If files are uploaded, append or replace.
    if (bodyImages) {
      product.images = Array.isArray(bodyImages) ? bodyImages : [bodyImages];
    }

    if (req.files?.length) {
      const fileImages = req.files.map(f => `/uploads/${f.filename}`);
      product.images = [...(product.images || []), ...fileImages];
    }

    await product.save();
    res.json(product);
  } catch (err) { next(err); }
};

const deleteProduct = async (req, res, next) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) return res.status(404).json({ message: 'Not found' });
    res.json({ message: 'Deleted' });
  } catch (err) { next(err); }
};

const addReview = async (req, res, next) => {
  try {
    const { rating, comment } = req.body;
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found' });
    const review = await Review.create({ product: product._id, user: req.user._id, rating, comment });
    product.reviews.push(review._id);
    const allReviews = await Review.find({ product: product._id });
    product.rating = allReviews.reduce((s, r) => s + r.rating, 0) / allReviews.length;
    await product.save();
    res.json(review);
  } catch (err) { next(err); }
};

module.exports = { listProducts, getProduct, createProduct, updateProduct, deleteProduct, addReview, getHeroProduct, getCategorySamples };