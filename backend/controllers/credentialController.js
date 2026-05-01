const {
  issueCredential,
  verifyCredential,
  uploadCredentialToIPFS,
  retrieveCredentialFromIPFS,
  uploadCredentialFileToIPFS,
  issueCredentialWithIPFS
} = require('../services/credentialService');

const issueCredentialHandler = (req, res) => {
  try {
    const credential = issueCredential(req.body);
    return res.status(201).json({
      message: 'Credential issued successfully',
      credential
    });
  } catch (err) {
    return res.status(err.status || 500).json({
      error: err.message || 'Unable to issue credential'
    });
  }
};

const verifyCredentialHandler = (req, res) => {
  try {
    const { credential, publicKey } = req.body || {};
    const result = verifyCredential(credential, publicKey);
    return res.status(200).json(result);
  } catch (err) {
    return res.status(err.status || 500).json({
      error: err.message || 'Unable to verify credential'
    });
  }
};

const uploadCredentialToIPFSHandler = async (req, res) => {
  try {
    const credential = req.body;

    if (!credential || typeof credential !== 'object') {
      return res.status(400).json({
        error: 'Valid credential object is required'
      });
    }

    const result = await uploadCredentialToIPFS(credential);

    return res.status(201).json({
      message: 'Credential uploaded to IPFS successfully',
      credential: result
    });
  } catch (err) {
    return res.status(err.status || 500).json({
      error: err.message || 'Unable to upload credential to IPFS'
    });
  }
};

const retrieveCredentialFromIPFSHandler = async (req, res) => {
  try {
    const { ipfsHash } = req.params;

    if (!ipfsHash) {
      return res.status(400).json({
        error: 'IPFS hash is required'
      });
    }

    const credential = await retrieveCredentialFromIPFS(ipfsHash);

    return res.status(200).json({
      message: 'Credential retrieved from IPFS successfully',
      credential
    });
  } catch (err) {
    return res.status(err.status || 500).json({
      error: err.message || 'Unable to retrieve credential from IPFS'
    });
  }
};

const uploadCredentialFileHandler = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: 'No file uploaded'
      });
    }

    const { buffer, originalname, mimetype, size } = req.file;

    // Validate file size (max 10MB)
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (size > maxSize) {
      return res.status(400).json({
        error: 'File size exceeds maximum limit of 10MB'
      });
    }

    // Validate file type
    const allowedTypes = [
      'application/json',
      'application/pdf',
      'image/jpeg',
      'image/png',
      'text/plain'
    ];

    if (!allowedTypes.includes(mimetype)) {
      return res.status(400).json({
        error: 'File type not supported. Allowed types: JSON, PDF, JPEG, PNG, TXT'
      });
    }

    const result = await uploadCredentialFileToIPFS(buffer, originalname, mimetype);

    return res.status(201).json({
      message: 'File uploaded to IPFS successfully',
      file: result
    });
  } catch (err) {
    return res.status(err.status || 500).json({
      error: err.message || 'Unable to upload file to IPFS'
    });
  }
};

const issueCredentialWithIPFSHandler = async (req, res) => {
  try {
    const { storeOnIPFS = true } = req.query;
    const credential = await issueCredentialWithIPFS(req.body, storeOnIPFS === 'true');

    return res.status(201).json({
      message: 'Credential issued successfully',
      credential
    });
  } catch (err) {
    return res.status(err.status || 500).json({
      error: err.message || 'Unable to issue credential'
    });
  }
};

module.exports = {
  issueCredential: issueCredentialHandler,
  verifyCredential: verifyCredentialHandler,
  uploadCredentialToIPFS: uploadCredentialToIPFSHandler,
  retrieveCredentialFromIPFS: retrieveCredentialFromIPFSHandler,
  uploadCredentialFile: uploadCredentialFileHandler,
  issueCredentialWithIPFS: issueCredentialWithIPFSHandler
};
