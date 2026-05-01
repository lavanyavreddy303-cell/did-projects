const { createDID, createDIDWithKeys, validateDID } = require('../services/didService');

const createDIDHandler = (req, res) => {
  try {
    const { method = 'key', publicKey } = req.body || {};

    let didResult;

    if (publicKey) {
      // Create DID with provided public key
      didResult = createDIDWithKeys(publicKey, method);
    } else {
      // Generate new key pair and DID
      didResult = createDID(method);
    }

    return res.status(201).json({
      did: didResult.did,
      method: didResult.method,
      publicKey: didResult.publicKey,
      privateKey: didResult.privateKey, // Note: In production, never return private key in response
      createdAt: didResult.createdAt
    });
  } catch (err) {
    return res.status(500).json({
      error: 'Failed to create DID',
      details: err.message
    });
  }
};

const validateDIDHandler = (req, res) => {
  try {
    const { did } = req.body || {};

    if (!did) {
      return res.status(400).json({
        error: 'DID is required for validation'
      });
    }

    const isValid = validateDID(did);

    return res.status(200).json({
      did,
      valid: isValid,
      validatedAt: new Date().toISOString()
    });
  } catch (err) {
    return res.status(500).json({
      error: 'Failed to validate DID',
      details: err.message
    });
  }
};

module.exports = {
  createDID: createDIDHandler,
  validateDID: validateDIDHandler
};
