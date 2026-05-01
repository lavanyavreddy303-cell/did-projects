const crypto = require('crypto');

// In-memory cache with TTL support
class Cache {
  constructor(defaultTTL = 300000) { // 5 minutes default
    this.cache = new Map();
    this.defaultTTL = defaultTTL;
    this.hits = 0;
    this.misses = 0;
  }

  set(key, value, ttl = this.defaultTTL) {
    const expiresAt = Date.now() + ttl;
    this.cache.set(key, { value, expiresAt });

    // Clean up expired entries periodically
    if (this.cache.size > 1000) {
      this.cleanup();
    }
  }

  get(key) {
    const entry = this.cache.get(key);
    if (!entry) {
      this.misses++;
      return null;
    }

    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      this.misses++;
      return null;
    }

    this.hits++;
    return entry.value;
  }

  delete(key) {
    return this.cache.delete(key);
  }

  clear() {
    this.cache.clear();
    this.hits = 0;
    this.misses = 0;
  }

  cleanup() {
    const now = Date.now();
    for (const [key, entry] of this.cache.entries()) {
      if (now > entry.expiresAt) {
        this.cache.delete(key);
      }
    }
  }

  size() {
    this.cleanup();
    return this.cache.size;
  }

  getStats() {
    return {
      size: this.size(),
      hits: this.hits,
      misses: this.misses,
      hitRate: this.hits + this.misses > 0 ? (this.hits / (this.hits + this.misses)) * 100 : 0
    };
  }
}

// Create cache instances for different purposes
const verificationCache = new Cache(600000); // 10 minutes for verification results
const didCache = new Cache(1800000); // 30 minutes for DID operations

// Generate cache key for verification
const generateVerificationKey = (credential, publicKey) => {
  const credentialHash = crypto.createHash('sha256')
    .update(JSON.stringify(credential))
    .digest('hex');
  const keyHash = crypto.createHash('sha256')
    .update(publicKey)
    .digest('hex');
  return `${credentialHash}:${keyHash}`;
};

// Cache verification results
const getCachedVerification = (credential, publicKey) => {
  const key = generateVerificationKey(credential, publicKey);
  return verificationCache.get(key);
};

const setCachedVerification = (credential, publicKey, result) => {
  const key = generateVerificationKey(credential, publicKey);
  verificationCache.set(key, result);
};

// Cache DID operations
const getCachedDID = (did) => {
  return didCache.get(did);
};

const setCachedDID = (did, data) => {
  didCache.set(did, data);
};

module.exports = {
  Cache,
  verificationCache,
  didCache,
  getCachedVerification,
  setCachedVerification,
  getCachedDID,
  setCachedDID
};