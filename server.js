const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
require('dotenv').config();
const connectDB = require('./config/db');
const path = require('path');
const { errorHandler } = require('./middleware/errorMiddleware');

const app = express();
const cookieParser = require('cookie-parser');

// Trust proxy is required for Render/Vercel to handle IPs and headers correctly
app.set('trust proxy', 1);

// Connect to Database
connectDB();

// Security Middleware (CORS should be early)
const allowedOrigins = [
  process.env.CLIENT_URL,
  process.env.ADMIN_URL,
  'https://client-alpha-dusky-56.vercel.app',
  'https://admin-panel-eta-ten-20.vercel.app',
].filter(url => url && url !== 'undefined' && url !== 'null')
  .map(url => url.replace(/\/$/, '').trim());

console.log('--- CORS CONFIGURATION ---');
console.log('Allowed Origins:', allowedOrigins);
console.log('---------------------------');

app.use(cors({
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);

    const normalizedOrigin = origin.replace(/\/$/, '').trim();

    const isExplicitlyAllowed = allowedOrigins.includes(normalizedOrigin);
    const isVercel = normalizedOrigin.endsWith('.vercel.app');
    const isLocal = (
      normalizedOrigin.startsWith('http://localhost:') ||
      normalizedOrigin.startsWith('http://127.0.0.1:') ||
      normalizedOrigin.startsWith('https://127.0.0.1:') ||
      normalizedOrigin.startsWith('http://192.168.') ||
      normalizedOrigin.startsWith('https://192.168.')
    );

    if (isExplicitlyAllowed || isVercel || (process.env.NODE_ENV !== 'production' && isLocal)) {
      return callback(null, true);
    }

    console.error(`CORS BLOCKED: Origin "${origin}" is not in whitelist.`);
    console.log('Details - Normalized:', normalizedOrigin, 'Allowed:', allowedOrigins);

    return callback(new Error('CORS policy: This origin is not allowed'), false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin', 'Cookie'],
  exposedHeaders: ['Set-Cookie']
}));

app.use(require('helmet')({
  contentSecurityPolicy: false, // Disabling CSP fixes the "eval" and "connect-src" blocks
  crossOriginResourcePolicy: false, // Allows images/resources to be shared across domains
}));

app.disable('x-powered-by'); // Hide server info
app.use(cookieParser());


// Rate Limiting
const rateLimit = require('express-rate-limit');
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 100 : 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Too many requests from this IP, please try again after 15 minutes'
});

// Apply rate limiter to all API routes
app.use('/api/', apiLimiter);

// Auth specific limiter to prevent brute force
const authLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 20 : 100,
  message: 'Too many login attempts, please try again after an hour'
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

app.use(express.json({ limit: '10kb' })); // Limit body size to prevent DoS
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// Static uploads (product images)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/cart', require('./routes/cart'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/admin', require('./routes/admin'));


app.get("/health", (req, res) => {
  res.status(200).send("OK");
});


app.use(errorHandler);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));