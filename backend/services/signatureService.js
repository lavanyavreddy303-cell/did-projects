const crypto = require('crypto');

// Cache for canonicalized credentials to improve performance
const canonicalizationCache = new Map();
const CACHE_SIZE_LIMIT = 1000;

// Secure key generation using Ed25519
const generateKeyPair = () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: {
      type: 'spki',
      format: 'pem'
    },
    privateKeyEncoding: {
      type: 'pkcs8',
      format: 'pem'
    }
  });

  return { publicKey, privateKey };
};

// Validate Ed25519 key format
const validateEd25519Key = (keyPem, type = 'public') => {
  try {
    const keyObject = crypto.createPublicKey(keyPem);
    return keyObject.asymmetricKeyType === 'ed25519';
  } catch (error) {
    return false;
  }
};

// Optimized object sorting with caching
const sortObject = (value) => {
  if (Array.isArray(value)) {
    return value.map(sortObject);
  }
  if (value && typeof value === 'object') {
    return Object.keys(value).sort().reduce((result, key) => {
      result[key] = sortObject(value[key]);
      return result;
    }, {});
  }
  return value;
};

// Canonicalize credential with caching for performance
const canonicalize = (credential) => {
  const cacheKey = JSON.stringify(credential);

  if (canonicalizationCache.has(cacheKey)) {
    return canonicalizationCache.get(cacheKey);
  }

  const cloned = JSON.parse(JSON.stringify(credential));
  delete cloned.proof;

  const normalized = JSON.stringify(sortObject(cloned));

  // Maintain cache size limit
  if (canonicalizationCache.size >= CACHE_SIZE_LIMIT) {
    const firstKey = canonicalizationCache.keys().next().value;
    canonicalizationCache.delete(firstKey);
  }

  canonicalizationCache.set(cacheKey, normalized);
  return normalized;
};

// Secure credential signing with Ed25519
const signCredential = (credential, privateKeyPem) => {
  if (!credential || typeof credential !== 'object') {
    throw new Error('Credential object is required for signing');
  }
  if (!privateKeyPem || typeof privateKeyPem !== 'string') {
    throw new Error('Private key PEM is required for signing');
  }

  // Validate private key format
  if (!validateEd25519Key(privateKeyPem, 'private')) {
    throw new Error('Invalid Ed25519 private key format');
  }

  const normalized = canonicalize(credential);

  try {
    const signature = crypto.sign(null, Buffer.from(normalized, 'utf8'), {
      key: privateKeyPem,
      format: 'pem',
      type: 'pkcs8'
    });

    return signature.toString('base64');
  } catch (error) {
    throw new Error(`Signing failed: ${error.message}`);
  }
};

// Secure credential verification with Ed25519
const verifyCredentialSignature = (credential, signatureValue, publicKeyPem) => {
  if (!credential || typeof credential !== 'object') {
    throw new Error('Credential object is required for verification');
  }
  if (!signatureValue || typeof signatureValue !== 'string') {
    throw new Error('Signature value is required for verification');
  }
  if (!publicKeyPem || typeof publicKeyPem !== 'string') {
    throw new Error('Public key PEM is required for verification');
  }

  // Validate public key format
  if (!validateEd25519Key(publicKeyPem, 'public')) {
    throw new Error('Invalid Ed25519 public key format');
  }

  const normalized = canonicalize(credential);

  try {
    return crypto.verify(null, Buffer.from(normalized, 'utf8'), {
      key: publicKeyPem,
      format: 'pem',
      type: 'spki'
    }, Buffer.from(signatureValue, 'base64'));
  } catch (error) {
    throw new Error(`Verification failed: ${error.message}`);
  }
};

// Generate secure random DID identifier
const generateSecureDID = (method = 'key') => {
  const randomBytes = crypto.randomBytes(32);
  const id = randomBytes.toString('hex');
  return `did:${method}:${id}`;
};

// Clear canonicalization cache (useful for memory management)
const clearCanonicalizationCache = () => {
  canonicalizationCache.clear();
};

// Get cache statistics
const getCacheStats = () => {
  return {
    size: canonicalizationCache.size,
    limit: CACHE_SIZE_LIMIT
  };
};

module.exports = {
  generateKeyPair,
  validateEd25519Key,
  signCredential,
  verifyCredentialSignature,
  generateSecureDID,
  clearCanonicalizationCache,
  getCacheStats
};
