const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const logger = require('./logger');
const cacheService = require('./cacheService');

class AuthService {
  constructor() {
    this.jwtSecret = process.env.JWT_SECRET || 'your-super-secure-jwt-secret-change-in-production';
    this.jwtRefreshSecret = process.env.JWT_REFRESH_SECRET || 'your-refresh-secret-change-in-production';
    this.jwtExpiresIn = process.env.JWT_EXPIRES_IN || '1h';
    this.refreshTokenExpiresIn = process.env.REFRESH_TOKEN_EXPIRES_IN || '7d';
    this.bcryptRounds = parseInt(process.env.BCRYPT_ROUNDS) || 12;
  }

  // Password hashing
  async hashPassword(password) {
    try {
      return await bcrypt.hash(password, this.bcryptRounds);
    } catch (error) {
      logger.error('Password hashing error', { error: error.message });
      throw new Error('Failed to hash password');
    }
  }

  // Password verification
  async verifyPassword(password, hash) {
    try {
      return await bcrypt.compare(password, hash);
    } catch (error) {
      logger.error('Password verification error', { error: error.message });
      return false;
    }
  }

  // JWT token generation
  generateAccessToken(payload) {
    try {
      return jwt.sign(payload, this.jwtSecret, {
        expiresIn: this.jwtExpiresIn,
        issuer: 'did-system',
        audience: 'did-users'
      });
    } catch (error) {
      logger.error('JWT access token generation error', { error: error.message });
      throw new Error('Failed to generate access token');
    }
  }

  // Refresh token generation
  generateRefreshToken(userId) {
    try {
      const tokenId = uuidv4();
      const token = jwt.sign(
        { userId, tokenId },
        this.jwtRefreshSecret,
        {
          expiresIn: this.refreshTokenExpiresIn,
          issuer: 'did-system',
          audience: 'did-refresh'
        }
      );

      // Store refresh token in cache
      cacheService.set(`refresh:${tokenId}`, { userId, revoked: false }, 7 * 24 * 60 * 60); // 7 days

      return { token, tokenId };
    } catch (error) {
      logger.error('JWT refresh token generation error', { error: error.message });
      throw new Error('Failed to generate refresh token');
    }
  }

  // Token verification
  verifyAccessToken(token) {
    try {
      return jwt.verify(token, this.jwtSecret, {
        issuer: 'did-system',
        audience: 'did-users'
      });
    } catch (error) {
      logger.error('JWT access token verification error', { error: error.message });
      return null;
    }
  }

  // Refresh token verification
  async verifyRefreshToken(token) {
    try {
      const decoded = jwt.verify(token, this.jwtRefreshSecret, {
        issuer: 'did-system',
        audience: 'did-refresh'
      });

      // Check if token is revoked
      const tokenData = await cacheService.get(`refresh:${decoded.tokenId}`);
      if (!tokenData || tokenData.revoked) {
        return null;
      }

      return decoded;
    } catch (error) {
      logger.error('JWT refresh token verification error', { error: error.message });
      return null;
    }
  }

  // Revoke refresh token
  async revokeRefreshToken(tokenId) {
    try {
      await cacheService.set(`refresh:${tokenId}`, { revoked: true }, 7 * 24 * 60 * 60);
      return true;
    } catch (error) {
      logger.error('Refresh token revocation error', { tokenId, error: error.message });
      return false;
    }
  }

  // Revoke all refresh tokens for a user
  async revokeAllUserTokens(userId) {
    try {
      // In a real implementation, you'd query a database for all tokens
      // For now, we'll use a pattern-based cache clear
      const pattern = `refresh:*`;
      const keys = await cacheService.keys(pattern);
      let revokedCount = 0;

      for (const key of keys) {
        const tokenData = await cacheService.get(key);
        if (tokenData && tokenData.userId === userId) {
          await cacheService.set(key, { ...tokenData, revoked: true }, 7 * 24 * 60 * 60);
          revokedCount++;
        }
      }

      return revokedCount;
    } catch (error) {
      logger.error('User tokens revocation error', { userId, error: error.message });
      return 0;
    }
  }

  // Generate API key
  generateApiKey() {
    return crypto.randomBytes(32).toString('hex');
  }

  // Hash API key for storage
  async hashApiKey(apiKey) {
    try {
      return await bcrypt.hash(apiKey, this.bcryptRounds);
    } catch (error) {
      logger.error('API key hashing error', { error: error.message });
      throw new Error('Failed to hash API key');
    }
  }

  // Verify API key
  async verifyApiKey(apiKey, hash) {
    try {
      return await bcrypt.compare(apiKey, hash);
    } catch (error) {
      logger.error('API key verification error', { error: error.message });
      return false;
    }
  }

  // Authentication middleware
  authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      logger.security('Missing authentication token', {
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        path: req.path
      });
      return res.status(401).json({ error: 'Access token required' });
    }

    const decoded = this.verifyAccessToken(token);
    if (!decoded) {
      logger.security('Invalid authentication token', {
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        path: req.path
      });
      return res.status(403).json({ error: 'Invalid or expired token' });
    }

    req.user = decoded;
    next();
  }

  // API key authentication middleware
  authenticateApiKey(req, res, next) {
    const apiKey = req.headers['x-api-key'];

    if (!apiKey) {
      return res.status(401).json({ error: 'API key required' });
    }

    // In a real implementation, you'd verify against a database
    // For now, we'll check against environment variable
    if (apiKey !== process.env.API_KEY) {
      logger.security('Invalid API key attempt', {
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        path: req.path
      });
      return res.status(403).json({ error: 'Invalid API key' });
    }

    req.apiKey = true;
    next();
  }

  // Role-based authorization middleware
  authorizeRoles(...roles) {
    return (req, res, next) => {
      if (!req.user) {
        return res.status(401).json({ error: 'Authentication required' });
      }

      if (!roles.includes(req.user.role)) {
        logger.security('Unauthorized role access attempt', {
          userId: req.user.id,
          userRole: req.user.role,
          requiredRoles: roles,
          ip: req.ip,
          path: req.path
        });
        return res.status(403).json({ error: 'Insufficient permissions' });
      }

      next();
    };
  }

  // Rate limiting for authentication endpoints
  getAuthRateLimit() {
    return {
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 5, // 5 attempts per window
      message: {
        error: 'Too many authentication attempts, please try again later',
        retryAfter: 15 * 60
      },
      standardHeaders: true,
      legacyHeaders: false,
      skipSuccessfulRequests: true
    };
  }

  // CSRF protection (simplified)
  generateCsrfToken() {
    return crypto.randomBytes(32).toString('hex');
  }

  validateCsrfToken(req, res, next) {
    const token = req.headers['x-csrf-token'] || req.body._csrf;
    const sessionToken = req.session.csrfToken;

    if (!token || !sessionToken || token !== sessionToken) {
      logger.security('CSRF token validation failed', {
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        path: req.path
      });
      return res.status(403).json({ error: 'CSRF token validation failed' });
    }

    next();
  }
}

const authService = new AuthService();

module.exports = authService;