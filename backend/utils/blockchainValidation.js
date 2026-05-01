const { ethers } = require('ethers');
const { ValidationError } = require('./blockchainErrors');

/**
 * DID Format Validation
 */
const validateDIDFormat = (did) => {
  if (typeof did !== 'string') {
    throw new ValidationError('DID must be a string');
  }

  // Standard DID format: did:method:identifier
  const didRegex = /^did:[a-z0-9]+:[a-zA-Z0-9._%-]+$/;
  if (!didRegex.test(did)) {
    throw new ValidationError(
      `Invalid DID format. Expected format: did:method:identifier, got: ${did}`
    );
  }

  if (did.length > 256) {
    throw new ValidationError('DID exceeds maximum length of 256 characters');
  }

  return true;
};

/**
 * Public Key Validation (32 bytes / Ed25519)
 */
const validatePublicKey = (publicKey) => {
  try {
    let hexKey;

    if (typeof publicKey === 'string') {
      if (!publicKey.startsWith('0x')) {
        throw new ValidationError('Public key hex string must start with 0x');
      }
      hexKey = publicKey;
    } else if (publicKey instanceof Uint8Array) {
      hexKey = ethers.hexlify(publicKey);
    } else if (Buffer && publicKey instanceof Buffer) {
      hexKey = ethers.hexlify(publicKey);
    } else {
      throw new ValidationError('Public key must be a hex string or Uint8Array');
    }

    // Remove 0x prefix and check length
    const hexWithoutPrefix = hexKey.startsWith('0x') ? hexKey.slice(2) : hexKey;
    if (hexWithoutPrefix.length !== 64) { // 64 hex chars = 32 bytes
      throw new ValidationError(
        `Public key must be exactly 32 bytes (64 hex chars), got ${hexWithoutPrefix.length / 2} bytes`
      );
    }

    // Validate hex format
    if (!/^[0-9a-fA-F]*$/.test(hexWithoutPrefix)) {
      throw new ValidationError('Public key contains invalid hex characters');
    }

    return ethers.zeroPadValue(hexKey, 32);
  } catch (error) {
    if (error instanceof ValidationError) throw error;
    throw new ValidationError(`Invalid public key: ${error.message}`);
  }
};

/**
 * Ethereum Address Validation
 */
const validateAddress = (address) => {
  if (typeof address !== 'string') {
    throw new ValidationError('Address must be a string');
  }

  if (!ethers.isAddress(address)) {
    throw new ValidationError(`Invalid Ethereum address: ${address}`);
  }

  return ethers.getAddress(address); // Returns checksummed address
};

/**
 * Contract Address Validation
 */
const validateContractAddress = (address) => {
  try {
    return validateAddress(address);
  } catch (error) {
    throw new ValidationError(
      `Invalid contract address: ${error.message}`
    );
  }
};

/**
 * Private Key Validation
 */
const validatePrivateKey = (privateKey) => {
  if (typeof privateKey !== 'string') {
    throw new ValidationError('Private key must be a string');
  }

  if (!privateKey.startsWith('0x') || privateKey.length !== 66) {
    throw new ValidationError('Private key must be a 32-byte hex string starting with 0x');
  }

  try {
    const wallet = new ethers.Wallet(privateKey);
    return wallet.privateKey;
  } catch (error) {
    throw new ValidationError(`Invalid private key: ${error.message}`);
  }
};

/**
 * RPC URL Validation
 */
const validateRpcUrl = (url) => {
  if (typeof url !== 'string') {
    throw new ValidationError('RPC URL must be a string');
  }

  try {
    new URL(url); // Validates URL format
    return url;
  } catch (error) {
    throw new ValidationError(`Invalid RPC URL format: ${url}`);
  }
};

/**
 * Transaction Hash Validation
 */
const validateTransactionHash = (hash) => {
  if (typeof hash !== 'string') {
    throw new ValidationError('Transaction hash must be a string');
  }

  if (!ethers.isHexString(hash, 32)) {
    throw new ValidationError(
      `Invalid transaction hash. Expected 32-byte hex string, got: ${hash}`
    );
  }

  return hash;
};

/**
 * Gas Amount Validation
 */
const validateGasAmount = (gas) => {
  if (typeof gas !== 'number' && typeof gas !== 'bigint') {
    throw new ValidationError('Gas amount must be a number or BigInt');
  }

  const gasNum = typeof gas === 'bigint' ? Number(gas) : gas;

  if (gasNum < 0) {
    throw new ValidationError('Gas amount cannot be negative');
  }

  if (gasNum > Number.MAX_SAFE_INTEGER) {
    throw new ValidationError('Gas amount exceeds maximum safe integer');
  }

  return gasNum;
};

/**
 * Validate array of DIDs
 */
const validateDIDArray = (dids) => {
  if (!Array.isArray(dids)) {
    throw new ValidationError('DIDs must be an array');
  }

  if (dids.length === 0) {
    throw new ValidationError('DIDs array cannot be empty');
  }

  if (dids.length > 100) {
    throw new ValidationError('DIDs array exceeds maximum length of 100 items');
  }

  dids.forEach((did, index) => {
    try {
      validateDIDFormat(did);
    } catch (error) {
      throw new ValidationError(`Invalid DID at index ${index}: ${error.message}`);
    }
  });

  return dids;
};

/**
 * Validate blockchain response
 */
const validateBlockchainResponse = (response, expectedType) => {
  if (response === null || response === undefined) {
    throw new ValidationError(`Expected ${expectedType}, got null/undefined`);
  }

  return response;
};

module.exports = {
  validateDIDFormat,
  validatePublicKey,
  validateAddress,
  validateContractAddress,
  validatePrivateKey,
  validateRpcUrl,
  validateTransactionHash,
  validateGasAmount,
  validateDIDArray,
  validateBlockchainResponse
};