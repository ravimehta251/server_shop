const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Product title is required'],
    trim: true
  },
  description: {
    type: String,
    required: [true, 'Product description is required']
  },
  category: {
    type: [String],
    required: [true, 'At least one category is required'],
    validate: {
      validator: function (v) {
        return v && v.length > 0;
      },
      message: 'At least one category is required'
    }
  },
  buyingPrice: {
    type: Number,
    required: [true, 'Buying price is required'],
    min: [0, 'Buying price cannot be negative']
  },
  mrp: {
    type: Number,
    required: [true, 'MRP is required'],
    min: [0, 'MRP cannot be negative']
  },
  price: {
    type: Number,
    required: [true, 'Selling price is required'],
    min: [0, 'Price cannot be negative'],
    validate: {
      validator: function (value) {
        // Only validate if mrp is present
        return !this.mrp || value <= this.mrp;
      },
      message: 'Selling price cannot be greater than MRP'
    }
  },
  discountPercentage: {
    type: Number,
    min: [0, 'Discount cannot be negative'],
    max: [100, 'Discount cannot be more than 100%'],
    default: 0
  },
  stock: {
    type: Number,
    required: [true, 'Stock is required'],
    min: [0, 'Stock cannot be negative']
  },
  images: {
    type: [String],
    required: [true, 'At least one image is required'],
    validate: {
      validator: function (v) {
        return v && v.length > 0;
      },
      message: 'At least one image is required'
    }
  },
  reviews: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Review'
  }],
  rating: {
    type: Number,
    default: 0,
    min: 0,
    max: 5
  },
  isHero: {
    type: Boolean,
    default: false
  },
  specifications: {
    type: String,
    trim: true
  },
  setcon: {
    type: String,
    trim: true
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Calculate discount percentage before saving
productSchema.pre('save', function (next) {
  if (this.isModified('mrp') || this.isModified('price')) {
    if (this.mrp > 0) {
      this.discountPercentage = Math.round(((this.mrp - this.price) / this.mrp) * 100);
    } else {
      this.discountPercentage = 0;
    }
  }
  next();
});

module.exports = mongoose.model('Product', productSchema);
