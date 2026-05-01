const crypto = require('crypto');
const { Credential } = require('../models/Credential');
const { signCredential, verifyCredentialSignature } = require('./signatureService');
const { getCachedVerification, setCachedVerification } = require('./cacheService');
const { uploadJSONToIPFS, retrieveJSONFromIPFS, uploadFileToIPFS, isValidIPFSHash } = require('./ipfsService');

const issueCredential = (payload) => {
  if (!payload || typeof payload !== 'object') {
    throw { status: 400, message: 'Request body must be a credential object' };
  }

  const { title, type, issuer, recipientDID, description, expiryDate, signingKey, publicKey } = payload;

  if (!type || !issuer || !recipientDID) {
    throw { status: 400, message: 'type, issuer, and recipientDID are required fields' };
  }

  if (typeof recipientDID !== 'string' || !recipientDID.startsWith('did:')) {
    throw { status: 400, message: 'recipientDID must be a valid DID string' };
  }

  const credential = new Credential({
    id: crypto.randomUUID(),
    title: title || `${type} credential`,
    type,
    issuer,
    recipientDID,
    description: description || '',
    issuanceDate: new Date().toISOString(),
    expiryDate: expiryDate || null,
    proof: {
      type: 'Ed25519Signature2020',
      created: new Date().toISOString(),
      proofPurpose: 'assertionMethod',
      verificationMethod: publicKey || recipientDID
    }
  });

  if (signingKey) {
    try {
      credential.proof.signatureValue = signCredential(credential, signingKey);
    } catch (err) {
      throw { status: 400, message: `Signing failure: ${err.message}` };
    }
  }

  return credential;
};

const verifyCredential = (credential, publicKey) => {
  if (!credential || typeof credential !== 'object') {
    throw { status: 400, message: 'A credential object is required for verification' };
  }

  if (!credential.proof || !credential.proof.signatureValue) {
    throw { status: 400, message: 'Credential proof.signatureValue is required for verification' };
  }

  const verificationKey = publicKey || credential.proof.verificationMethod;
  if (!verificationKey || typeof verificationKey !== 'string') {
    throw { status: 400, message: 'A public key string is required to verify the signature' };
  }

  // Check cache first for performance
  const cachedResult = getCachedVerification(credential, verificationKey);
  if (cachedResult) {
    return {
      ...cachedResult,
      cached: true,
      verifiedAt: new Date().toISOString()
    };
  }

  const isValid = verifyCredentialSignature(credential, credential.proof.signatureValue, verificationKey);

  const result = {
    verified: isValid,
    verifiedAt: new Date().toISOString(),
    details: isValid
      ? 'Credential signature is valid.'
      : 'Credential signature verification failed.',
    cached: false
  };

  // Cache the result for future verifications
  setCachedVerification(credential, verificationKey, result);

  return result;
};

/**
 * Upload credential to IPFS
 * @param {Object} credential - Credential object to upload
 * @returns {Promise<Object>} - Credential with IPFS hash
 */
const uploadCredentialToIPFS = async (credential) => {
  if (!credential || typeof credential !== 'object') {
    throw { status: 400, message: 'Valid credential object is required' };
  }

  try {
    // Upload credential data to IPFS
    const ipfsHash = await uploadJSONToIPFS(credential, `credential-${credential.id || crypto.randomUUID()}.json`);

    // Return credential with IPFS reference
    return {
      ...credential,
      ipfsHash,
      ipfsUrl: `ipfs://${ipfsHash}`,
      uploadedAt: new Date().toISOString()
    };
  } catch (error) {
    throw { status: 500, message: `Failed to upload credential to IPFS: ${error.message}` };
  }
};

/**
 * Retrieve credential from IPFS
 * @param {string} ipfsHash - IPFS hash of the credential
 * @returns {Promise<Object>} - Retrieved credential
 */
const retrieveCredentialFromIPFS = async (ipfsHash) => {
  if (!ipfsHash || typeof ipfsHash !== 'string') {
    throw { status: 400, message: 'Valid IPFS hash is required' };
  }

  if (!isValidIPFSHash(ipfsHash)) {
    throw { status: 400, message: 'Invalid IPFS hash format' };
  }

  try {
    const credential = await retrieveJSONFromIPFS(ipfsHash);

    // Validate credential structure
    if (!credential.id || !credential.type || !credential.issuer) {
      throw new Error('Retrieved data is not a valid credential');
    }

    return {
      ...credential,
      retrievedFromIPFS: true,
      retrievedAt: new Date().toISOString()
    };
  } catch (error) {
    throw { status: 500, message: `Failed to retrieve credential from IPFS: ${error.message}` };
  }
};

/**
 * Upload credential file to IPFS
 * @param {Buffer} fileBuffer - File buffer
 * @param {string} filename - Original filename
 * @param {string} contentType - MIME type
 * @returns {Promise<Object>} - Upload result with IPFS hash
 */
const uploadCredentialFileToIPFS = async (fileBuffer, filename, contentType) => {
  if (!Buffer.isBuffer(fileBuffer)) {
    throw { status: 400, message: 'Valid file buffer is required' };
  }

  if (!filename || typeof filename !== 'string') {
    throw { status: 400, message: 'Valid filename is required' };
  }

  try {
    const ipfsHash = await uploadFileToIPFS(fileBuffer, filename, contentType);

    return {
      ipfsHash,
      ipfsUrl: `ipfs://${ipfsHash}`,
      filename,
      contentType,
      fileSize: fileBuffer.length,
      uploadedAt: new Date().toISOString()
    };
  } catch (error) {
    throw { status: 500, message: `Failed to upload file to IPFS: ${error.message}` };
  }
};

/**
 * Issue credential with IPFS storage
 * @param {Object} payload - Credential payload
 * @param {boolean} storeOnIPFS - Whether to store on IPFS
 * @returns {Promise<Object>} - Issued credential
 */
const issueCredentialWithIPFS = async (payload, storeOnIPFS = true) => {
  // First issue the credential normally
  const credential = issueCredential(payload);

  // If requested, store on IPFS
  if (storeOnIPFS) {
    try {
      const credentialWithIPFS = await uploadCredentialToIPFS(credential);
      return credentialWithIPFS;
    } catch (ipfsError) {
      console.warn('IPFS upload failed, returning credential without IPFS storage:', ipfsError.message);
      // Return credential even if IPFS upload fails
      return {
        ...credential,
        ipfsError: ipfsError.message
      };
    }
  }

  return credential;
};

module.exports = {
  issueCredential,
  verifyCredential,
  uploadCredentialToIPFS,
  retrieveCredentialFromIPFS,
  uploadCredentialFileToIPFS,
  issueCredentialWithIPFS
};
