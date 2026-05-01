const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const { executeWithServiceRetry } = require('./retryService');

// Security configuration
const SECURITY_CONFIG = {
  jwtSecret: process.env.JWT_SECRET || crypto.randomBytes(64).toString('hex'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
  bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS) || 12,
  apiKeyLength: parseInt(process.env.API_KEY_LENGTH) || 32,
  maxLoginAttempts: parseInt(process.env.MAX_LOGIN_ATTEMPTS) || 5,
  lockoutTime: parseInt(process.env.LOCKOUT_TIME) || 15 * 60 * 1000, // 15 minutes
  passwordMinLength: parseInt(process.env.PASSWORD_MIN_LENGTH) || 8,
  enableAuditLog: process.env.ENABLE_AUDIT_LOG === 'true'
};

// In-memory storage for demo (use Redis/database in production)
const userStore = new Map();
const apiKeyStore = new Map();
const loginAttempts = new Map();
const auditLog = [];

// User management
class UserManager {
  async createUser(username, password, role = 'user') {
    if (userStore.has(username)) {
      throw new Error('User already exists');
    }

    this.validatePassword(password);

    const hashedPassword = await bcrypt.hash(password, SECURITY_CONFIG.bcryptRounds);
    const user = {
      id: crypto.randomUUID(),
      username,
      password: hashedPassword,
      role,
      createdAt: new Date(),
      lastLogin: null,
      isActive: true,
      loginAttempts: 0,
      lockedUntil: null
    };

    userStore.set(username, user);
    this.logAudit('USER_CREATED', { username, role });

    return { id: user.id, username: user.username, role: user.role };
  }

  async authenticateUser(username, password) {
    const user = userStore.get(username);
    if (!user) {
      throw new Error('Invalid credentials');
    }

    // Check if account is locked
    if (user.lockedUntil && user.lockedUntil > Date.now()) {
      const remainingTime = Math.ceil((user.lockedUntil - Date.now()) / 1000 / 60);
      throw new Error(`Account locked. Try again in ${remainingTime} minutes`);
    }

    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      await this.handleFailedLogin(username);
      throw new Error('Invalid credentials');
    }

    // Reset login attempts on successful login
    user.loginAttempts = 0;
    user.lockedUntil = null;
    user.lastLogin = new Date();
    userStore.set(username, user);

    this.logAudit('USER_LOGIN', { username });

    return {
      id: user.id,
      username: user.username,
      role: user.role,
      token: this.generateJWT(user)
    };
  }

  async handleFailedLogin(username) {
    const user = userStore.get(username);
    if (!user) return;

    user.loginAttempts = (user.loginAttempts || 0) + 1;

    if (user.loginAttempts >= SECURITY_CONFIG.maxLoginAttempts) {
      user.lockedUntil = Date.now() + SECURITY_CONFIG.lockoutTime;
      this.logAudit('ACCOUNT_LOCKED', { username, attempts: user.loginAttempts });
    }

    userStore.set(username, user);
  }

  validatePassword(password) {
    if (password.length < SECURITY_CONFIG.passwordMinLength) {
      throw new Error(`Password must be at least ${SECURITY_CONFIG.passwordMinLength} characters long`);
    }

    // Check for common patterns
    const hasUpperCase = /[A-Z]/.test(password);
    const hasLowerCase = /[a-z]/.test(password);
    const hasNumbers = /\d/.test(password);
    const hasSpecialChar = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password);

    if (!hasUpperCase || !hasLowerCase || !hasNumbers || !hasSpecialChar) {
      throw new Error('Password must contain uppercase, lowercase, numbers, and special characters');
    }
  }

  generateJWT(user) {
    return jwt.sign(
      {
        id: user.id,
        username: user.username,
        role: user.role
      },
      SECURITY_CONFIG.jwtSecret,
      { expiresIn: SECURITY_CONFIG.jwtExpiresIn }
    );
  }

  verifyJWT(token) {
    try {
      return jwt.verify(token, SECURITY_CONFIG.jwtSecret);
    } catch (error) {
      throw new Error('Invalid or expired token');
    }
  }

  async changePassword(username, oldPassword, newPassword) {
    const user = userStore.get(username);
    if (!user) {
      throw new Error('User not found');
    }

    const isValidOldPassword = await bcrypt.compare(oldPassword, user.password);
    if (!isValidOldPassword) {
      throw new Error('Current password is incorrect');
    }

    this.validatePassword(newPassword);

    user.password = await bcrypt.hash(newPassword, SECURITY_CONFIG.bcryptRounds);
    userStore.set(username, user);

    this.logAudit('PASSWORD_CHANGED', { username });

    return { message: 'Password changed successfully' };
  }
}

// API Key management
class APIKeyManager {
  generateAPIKey() {
    return crypto.randomBytes(SECURITY_CONFIG.apiKeyLength).toString('hex');
  }

  async createAPIKey(username, name, permissions = ['read']) {
    const user = userStore.get(username);
    if (!user) {
      throw new Error('User not found');
    }

    const apiKey = this.generateAPIKey();
    const keyData = {
      id: crypto.randomUUID(),
      key: apiKey,
      name,
      username,
      permissions,
      createdAt: new Date(),
      lastUsed: null,
      isActive: true
    };

    apiKeyStore.set(apiKey, keyData);

    this.logAudit('API_KEY_CREATED', { username, name, permissions });

    return {
      id: keyData.id,
      key: apiKey,
      name: keyData.name,
      permissions: keyData.permissions
    };
  }

  validateAPIKey(apiKey) {
    const keyData = apiKeyStore.get(apiKey);
    if (!keyData || !keyData.isActive) {
      return null;
    }

    // Update last used timestamp
    keyData.lastUsed = new Date();
    apiKeyStore.set(apiKey, keyData);

    return {
      id: keyData.id,
      username: keyData.username,
      permissions: keyData.permissions
    };
  }

  async revokeAPIKey(username, keyId) {
    for (const [key, data] of apiKeyStore.entries()) {
      if (data.id === keyId && data.username === username) {
        data.isActive = false;
        apiKeyStore.set(key, data);
        this.logAudit('API_KEY_REVOKED', { username, keyId });
        return { message: 'API key revoked successfully' };
      }
    }
    throw new Error('API key not found');
  }

  getUserAPIKeys(username) {
    const keys = [];
    for (const [key, data] of apiKeyStore.entries()) {
      if (data.username === username) {
        keys.push({
          id: data.id,
          name: data.name,
          permissions: data.permissions,
          createdAt: data.createdAt,
          lastUsed: data.lastUsed,
          isActive: data.isActive
        });
      }
    }
    return keys;
  }
}

// Audit logging
class AuditLogger {
  log(event, data, user = null) {
    if (!SECURITY_CONFIG.enableAuditLog) return;

    const logEntry = {
      id: crypto.randomUUID(),
      timestamp: new Date(),
      event,
      data,
      user,
      ip: null, // Would be set by middleware
      userAgent: null // Would be set by middleware
    };

    auditLog.push(logEntry);

    // Keep only last 10000 entries for memory efficiency
    if (auditLog.length > 10000) {
      auditLog.shift();
    }

    console.log(`[AUDIT] ${event}:`, JSON.stringify({ ...data, user }));
  }

  getLogs(filters = {}) {
    let logs = [...auditLog];

    if (filters.event) {
      logs = logs.filter(log => log.event === filters.event);
    }

    if (filters.user) {
      logs = logs.filter(log => log.user === filters.user);
    }

    if (filters.startDate) {
      logs = logs.filter(log => log.timestamp >= new Date(filters.startDate));
    }

    if (filters.endDate) {
      logs = logs.filter(log => log.timestamp <= new Date(filters.endDate));
    }

    return logs.slice(-filters.limit || 100);
  }
}

// Rate limiting with user tracking
class RateLimiter {
  constructor() {
    this.requests = new Map();
  }

  checkLimit(identifier, maxRequests = 100, windowMs = 15 * 60 * 1000) {
    const now = Date.now();
    const windowStart = now - windowMs;

    if (!this.requests.has(identifier)) {
      this.requests.set(identifier, []);
    }

    const userRequests = this.requests.get(identifier);

    // Remove old requests outside the window
    const validRequests = userRequests.filter(time => time > windowStart);

    if (validRequests.length >= maxRequests) {
      return { allowed: false, resetTime: validRequests[0] + windowMs };
    }

    validRequests.push(now);
    this.requests.set(identifier, validRequests);

    return { allowed: true, remaining: maxRequests - validRequests.length };
  }

  getStats(identifier) {
    const userRequests = this.requests.get(identifier) || [];
    const now = Date.now();
    const windowStart = now - (15 * 60 * 1000); // 15 minutes

    return {
      totalRequests: userRequests.length,
      recentRequests: userRequests.filter(time => time > windowStart).length
    };
  }
}

// Create singleton instances
const userManager = new UserManager();
const apiKeyManager = new APIKeyManager();
const auditLogger = new AuditLogger();
const rateLimiter = new RateLimiter();

// Middleware functions
const authenticateJWT = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Access token required' });
    }

    const token = authHeader.substring(7);
    const decoded = userManager.verifyJWT(token);

    req.user = decoded;
    next();
  } catch (error) {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
};

const authenticateAPIKey = (req, res, next) => {
  try {
    const apiKey = req.headers['x-api-key'];
    if (!apiKey) {
      return next(); // Continue to JWT auth if no API key
    }

    const keyData = apiKeyManager.validateAPIKey(apiKey);
    if (!keyData) {
      return res.status(401).json({ error: 'Invalid API key' });
    }

    req.apiKey = keyData;
    req.user = { username: keyData.username, role: 'api' };
    next();
  } catch (error) {
    res.status(401).json({ error: 'API key authentication failed' });
  }
};

const requireRole = (roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    next();
  };
};

const rateLimitRequests = (maxRequests = 100, windowMs = 15 * 60 * 1000) => {
  return (req, res, next) => {
    const identifier = req.user ? req.user.username : req.ip;
    const result = rateLimiter.checkLimit(identifier, maxRequests, windowMs);

    res.set({
      'X-RateLimit-Limit': maxRequests,
      'X-RateLimit-Remaining': result.remaining || 0,
      'X-RateLimit-Reset': result.resetTime ? new Date(result.resetTime).toISOString() : null
    });

    if (!result.allowed) {
      auditLogger.log('RATE_LIMIT_EXCEEDED', { identifier, maxRequests, windowMs });
      return res.status(429).json({
        error: 'Too many requests',
        retryAfter: Math.ceil((result.resetTime - Date.now()) / 1000)
      });
    }

    next();
  };
};

const logAudit = (event, data) => {
  auditLogger.log(event, data, null); // User will be set by middleware if available
};

// Export all security components
module.exports = {
  userManager,
  apiKeyManager,
  auditLogger,
  rateLimiter,
  authenticateJWT,
  authenticateAPIKey,
  requireRole,
  rateLimitRequests,
  logAudit,
  getSecurityStats: () => ({
    users: userStore.size,
    apiKeys: apiKeyStore.size,
    auditLogs: auditLog.length,
    rateLimitStats: Object.fromEntries(
      Array.from(rateLimiter.requests.entries()).map(([key, requests]) => [
        key,
        { totalRequests: requests.length, recentRequests: requests.filter(t => t > Date.now() - 15 * 60 * 1000).length }
      ])
    )
  })
};