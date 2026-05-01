const { generateSecureDID, generateKeyPair, validateEd25519Key } = require('./signatureService');

const createDID = (method = 'key') => {
  const did = generateSecureDID(method);
  const keyPair = generateKeyPair();

  return {
    did,
    method,
    publicKey: keyPair.publicKey,
    privateKey: keyPair.privateKey,
    createdAt: new Date().toISOString()
  };
};

const createDIDWithKeys = (publicKey, method = 'key') => {
  if (!publicKey || typeof publicKey !== 'string') {
    throw new Error('Public key is required');
  }

  if (!validateEd25519Key(publicKey)) {
    throw new Error('Invalid Ed25519 public key format');
  }

  const did = generateSecureDID(method);

  return {
    did,
    method,
    publicKey,
    createdAt: new Date().toISOString()
  };
};

const validateDID = (did) => {
  if (!did || typeof did !== 'string') {
    return false;
  }

  const didRegex = /^did:[a-z0-9]+:.+/i;
  return didRegex.test(did);
};

module.exports = {
  createDID,
  createDIDWithKeys,
  validateDID
};
