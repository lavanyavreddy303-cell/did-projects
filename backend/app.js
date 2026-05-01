require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const hpp = require('hpp');

const apiRoutes = require('./routes/apiRoutes');
const errorHandler = require('./middleware/errorHandler');
const notFoundHandler = require('./middleware/notFoundHandler');
const { performanceMiddleware } = require('./services/performanceService');
const { clearCanonicalizationCache, getCacheStats } = require('./services/signatureService');
const {
  env,
  corsOrigin,
  port,
  rateLimitWindowMinutes,
  rateLimitMaxRequests
} = require('./config/appConfig');

const app = express();

app.set('trust proxy', 1);

const defaultLimiter = rateLimit({
  windowMs: rateLimitWindowMinutes * 60 * 1000,
  max: rateLimitMaxRequests,
  message: {
    error: 'Too many requests from this IP, please try again later.',
    retryAfter: rateLimitWindowMinutes * 60
  },
  standardHeaders: true,
  legacyHeaders: false
});

const strictLimiter = rateLimit({
  windowMs: rateLimitWindowMinutes * 60 * 1000,
  max: 10,
  message: {
    error: 'Too many sensitive requests from this IP, please try again later.',
    retryAfter: rateLimitWindowMinutes * 60
  },
  standardHeaders: true,
  legacyHeaders: false
});

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'https:']
    }
  },
  referrerPolicy: { policy: 'no-referrer' },
  crossOriginEmbedderPolicy: false
}));

app.use(cors({
  origin: corsOrigin,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));

app.use(compression({
  level: 6,
  threshold: 1024,
  filter: (req, res) => {
    if (req.headers['x-no-compression']) {
      return false;
    }
    return compression.filter(req, res);
  }
}));

app.use(express.json({
  limit: '10mb',
  strict: true,
  verify: (req, res, buf) => {
    if (buf.length > 10 * 1024 * 1024) {
      throw new Error('Request entity too large');
    }
  }
}));

app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(hpp());

app.use('/api', defaultLimiter);
app.use('/api/create-did', strictLimiter);
app.use('/api/issue-credential', strictLimiter);
app.use('/api/issue-credential-ipfs', strictLimiter);
app.use('/api/register-did-blockchain', strictLimiter);
app.use('/api/update-did-blockchain', strictLimiter);

app.use(performanceMiddleware);
app.use('/api', apiRoutes);

app.get('/health', (req, res) => {
  const cacheStats = getCacheStats();
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    cache: cacheStats,
    environment: env,
    version: process.env.npm_package_version || '1.0.0'
  });
});

const adminToken = process.env.ADMIN_API_TOKEN || null;
app.post('/admin/clear-cache', (req, res) => {
  if (adminToken && req.headers['x-admin-token'] !== adminToken) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  clearCanonicalizationCache();
  res.json({ message: 'Cache cleared successfully' });
});

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
