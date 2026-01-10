const Cart = require('../models/Cart');
const Product = require('../models/Product');

const getCart = async (req, res, next) => {
  try {
    if (req.user._id === 'dev-admin') {
      return res.json({ items: [] });
    }
    const cart = await Cart.findOne({ user: req.user._id }).populate('items.product');
    res.json(cart || { items: [] });
  } catch (err) { next(err); }
};

const addToCart = async (req, res, next) => {
  try {
    const { productId, quantity = 1 } = req.body;
    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ message: 'Product not found' });
    if (product.stock < quantity) {
      return res.status(400).json({ message: 'Not enough stock available' });
    }
    if (req.user._id === 'dev-admin') {
      return res.status(400).json({ message: 'Cart operations not available for dev-admin' });
    }
    let cart = await Cart.findOne({ user: req.user._id });
    if (!cart) cart = new Cart({ user: req.user._id, items: [] });
    const index = cart.items.findIndex(i => i.product.toString() === productId);
    if (index > -1) {
      cart.items[index].quantity += quantity;
      cart.items[index].price = product.price;
    } else {
      cart.items.push({ product: product._id, quantity, price: product.price });
    }
    await cart.save();
    res.json(cart);
  } catch (err) { next(err); }
};

const updateCartItem = async (req, res, next) => {
  try {
    const { itemId } = req.params;
    const { quantity } = req.body;
    if (req.user._id === 'dev-admin') {
      return res.status(400).json({ message: 'Cart operations not available for dev-admin' });
    }
    let cart = await Cart.findOne({ user: req.user._id });
    if (!cart) return res.status(404).json({ message: 'Cart not found' });
    const item = cart.items.id(itemId);
    if (!item) return res.status(404).json({ message: 'Item not found' });
    item.quantity = quantity;
    await cart.save();
    res.json(cart);
  } catch (err) { next(err); }
};

const removeCartItem = async (req, res, next) => {
  try {
    const { itemId } = req.params;
    if (req.user._id === 'dev-admin') {
      return res.status(400).json({ message: 'Cart operations not available for dev-admin' });
    }
    let cart = await Cart.findOne({ user: req.user._id });
    if (!cart) return res.status(404).json({ message: 'Cart not found' });
    cart.items = cart.items.filter(item => item._id.toString() !== itemId);
    await cart.save();
    res.json(cart);
  } catch (err) { next(err); }
};

module.exports = { getCart, addToCart, updateCartItem, removeCartItem };