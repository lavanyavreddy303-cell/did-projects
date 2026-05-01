const { ethers } = require('ethers');
const DIDRegistryService = require('../services/DIDRegistryService');
const { getBlockchainConfig } = require('../config/blockchain');
const { getLogger } = require('../utils/logger');
const {
  validateDIDFormat,
  validatePublicKey,
  validatePrivateKey
} = require('../utils/blockchainValidation');
const {
  ValidationError,
  ContractError,
  NetworkError,
  ConfigurationError
} = require('../utils/blockchainErrors');

const logger = getLogger();

// Initialize blockchain connection
let didRegistryService = null;

/**
 * Initialize blockchain connection with proper error handling and configuration
 */
const initializeBlockchainConnection = async () => {
  if (didRegistryService) return didRegistryService;

  try {
    logger.info('Initializing blockchain connection');

    // Get configuration with validation
    const config = getBlockchainConfig();

    // Validate network connection
    await config.validateConnection();

    // Get signer (if private key is configured)
    const signer = config.privateKey ? config.getSigner() : null;

    // Create DID Registry Service with config
    didRegistryService = new DIDRegistryService(
      config.contractAddress,
      config.provider,
      signer,
      {
        timeout: config.timeout,
        maxRetries: config.maxRetries,
        retryDelay: config.retryDelay
      }
    );

    logger.info('✅ Blockchain connection initialized successfully');

    return didRegistryService;
  } catch (error) {
    logger.error('Failed to initialize blockchain connection', error);

    if (error instanceof ConfigurationError) {
      throw error;
    }

    throw new NetworkError(`Failed to initialize blockchain connection: ${error.message}`, error);
  }
};

/**
 * Register a DID on the blockchain
 */
const registerDIDOnChain = async (req, res) => {
  try {
    const { did, publicKey, privateKey } = req.body;

    logger.info('Received DID registration request', { did });

    // Validate required fields
    if (!did || !publicKey) {
      logger.warn('Missing required fields in registration request');
      return res.status(400).json({
        success: false,
        error: 'Missing required fields',
        required: ['did', 'publicKey']
      });
    }

    // Validate DID format
    try {
      validateDIDFormat(did);
    } catch (error) {
      logger.warn('Invalid DID format', { did, error: error.message });
      return res.status(400).json({
        success: false,
        error: error.message
      });
    }

    // Validate public key format
    try {
      validatePublicKey(publicKey);
    } catch (error) {
      logger.warn('Invalid public key format', { error: error.message });
      return res.status(400).json({
        success: false,
        error: 'Invalid public key: ' + error.message
      });
    }

    // Initialize blockchain connection
    const service = await initializeBlockchainConnection();

    // Create or use provided signer
    let signer;
    if (privateKey) {
      try {
        validatePrivateKey(privateKey);
        signer = new ethers.Wallet(privateKey, service.provider);
      } catch (error) {
        logger.warn('Invalid private key provided', { error: error.message });
        return res.status(400).json({
          success: false,
          error: 'Invalid private key: ' + error.message
        });
      }
    } else {
      signer = service.signer;

      if (!signer) {
        logger.error('No signer available for registration');
        return res.status(500).json({
          success: false,
          error: 'No signer configured for blockchain operations'
        });
      }
    }

    // Register DID on blockchain
    const result = await service.registerDID(did, publicKey, signer);

    logger.info('DID registered successfully', {
      did,
      transactionHash: result.transactionHash,
      blockNumber: result.blockNumber
    });

    res.json({
      success: true,
      data: result,
      message: 'DID registered on blockchain successfully'
    });

  } catch (error) {
    logger.error('DID registration error', error);

    if (error instanceof ValidationError) {
      return res.status(400).json({
        success: false,
        error: error.message,
        code: error.code
      });
    }

    if (error instanceof NetworkError) {
      return res.status(503).json({
        success: false,
        error: error.message,
        code: error.code
      });
    }

    if (error instanceof ContractError) {
      return res.status(500).json({
        success: false,
        error: error.message,
        code: error.code
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to register DID on blockchain',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Verify a DID on the blockchain
 */
const verifyDIDOnChain = async (req, res) => {
  try {
    const { did } = req.body;

    logger.debug('Received DID verification request', { did });

    if (!did) {
      logger.warn('Missing DID in verification request');
      return res.status(400).json({
        success: false,
        error: 'Missing required field: did'
      });
    }

    // Validate DID format
    try {
      validateDIDFormat(did);
    } catch (error) {
      logger.warn('Invalid DID format in verification', { did });
      return res.status(400).json({
        success: false,
        error: error.message
      });
    }

    // Initialize blockchain connection
    const service = await initializeBlockchainConnection();

    // Verify DID
    const isValid = await service.verifyDID(did);

    logger.info('DID verification complete', { did, isValid });

    res.json({
      success: true,
      data: {
        did,
        isValid,
        message: isValid ? 'DID is valid and registered' : 'DID is not registered or invalid'
      }
    });

  } catch (error) {
    logger.error('DID verification error', error);

    if (error instanceof ValidationError) {
      return res.status(400).json({
        success: false,
        error: error.message,
        code: error.code
      });
    }

    if (error instanceof NetworkError) {
      return res.status(503).json({
        success: false,
        error: error.message,
        code: error.code
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to verify DID on blockchain',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get DID document from blockchain
 */
const getDIDDocument = async (req, res) => {
  try {
    const { did } = req.params;

    logger.debug('Received DID document request', { did });

    if (!did) {
      logger.warn('Missing DID parameter');
      return res.status(400).json({
        success: false,
        error: 'Missing DID parameter'
      });
    }

    // Validate DID format
    try {
      validateDIDFormat(did);
    } catch (error) {
      logger.warn('Invalid DID format', { did });
      return res.status(400).json({
        success: false,
        error: error.message
      });
    }

    // Initialize blockchain connection
    const service = await initializeBlockchainConnection();

    // Get DID document
    const document = await service.getDIDDocument(did);

    logger.info('DID document fetched', { did });

    res.json({
      success: true,
      data: {
        did,
        document
      }
    });

  } catch (error) {
    logger.error('Failed to get DID document', error);

    if (error instanceof ValidationError) {
      return res.status(400).json({
        success: false,
        error: error.message,
        code: error.code
      });
    }

    if (error instanceof NetworkError) {
      return res.status(503).json({
        success: false,
        error: error.message,
        code: error.code
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to get DID document from blockchain',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Update DID on blockchain
 */
const updateDIDOnChain = async (req, res) => {
  try {
    const { did, newPublicKey, privateKey } = req.body;

    logger.info('Received DID update request', { did });

    // Validate required fields
    if (!did || !newPublicKey) {
      logger.warn('Missing required fields in update request');
      return res.status(400).json({
        success: false,
        error: 'Missing required fields',
        required: ['did', 'newPublicKey']
      });
    }

    // Validate inputs
    try {
      validateDIDFormat(did);
      validatePublicKey(newPublicKey);
    } catch (error) {
      logger.warn('Invalid input format in update request', { error: error.message });
      return res.status(400).json({
        success: false,
        error: error.message
      });
    }

    // Initialize blockchain connection
    const service = await initializeBlockchainConnection();

    // Create or use provided signer
    let signer;
    if (privateKey) {
      try {
        validatePrivateKey(privateKey);
        signer = new ethers.Wallet(privateKey, service.provider);
      } catch (error) {
        logger.warn('Invalid private key in update request');
        return res.status(400).json({
          success: false,
          error: 'Invalid private key: ' + error.message
        });
      }
    } else {
      signer = service.signer;

      if (!signer) {
        logger.error('No signer available for update');
        return res.status(500).json({
          success: false,
          error: 'No signer configured for blockchain operations'
        });
      }
    }

    // Update DID on blockchain
    const result = await service.updatePublicKey(did, newPublicKey, signer);

    logger.info('DID updated successfully', {
      did,
      transactionHash: result.transactionHash
    });

    res.json({
      success: true,
      data: result,
      message: 'DID updated on blockchain successfully'
    });

  } catch (error) {
    logger.error('DID update error', error);

    if (error instanceof ValidationError) {
      return res.status(400).json({
        success: false,
        error: error.message,
        code: error.code
      });
    }

    if (error instanceof NetworkError) {
      return res.status(503).json({
        success: false,
        error: error.message,
        code: error.code
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to update DID on blockchain',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

module.exports = {
  registerDIDOnChain,
  verifyDIDOnChain,
  getDIDDocument,
  updateDIDOnChain,
  initializeBlockchainConnection
};