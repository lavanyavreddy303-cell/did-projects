const { ethers } = require('ethers');
const { getLogger } = require('../utils/logger');
const {
  ValidationError,
  ContractError,
  TransactionError,
  NetworkError,
  TimeoutError
} = require('../utils/blockchainErrors');
const {
  validateDIDFormat,
  validatePublicKey,
  validateDIDArray,
  validateBlockchainResponse
} = require('../utils/blockchainValidation');
const { executeWithCircuitBreaker } = require('./circuitBreakerService');
const { executeWithServiceRetry, createResilientOperation } = require('./retryService');
const healthCheckService = require('./healthCheckService');

const logger = getLogger();

/**
 * Enhanced DID Registry Service with Error Handling and Retry Logic
 */
class DIDRegistryService {
  constructor(contractAddress, provider, signer = null, config = {}) {
    this.contractAddress = contractAddress;
    this.provider = provider;
    this.signer = signer;
    this.timeout = config.timeout || 30000;
    this.maxRetries = config.maxRetries || 3;
    this.retryDelay = config.retryDelay || 1000;

    // DID Registry ABI (key functions)
    this.contractABI = [
      'function registerDID(string _did, bytes32 _publicKey) external',
      'function verifyDID(string _did) external view returns (bool)',
      'function getPublicKey(string _did) external view returns (bytes32)',
      'function getOwner(string _did) external view returns (address)',
      'function getDIDDocument(string _did) external view returns (tuple(address owner, uint40 createdAt, uint40 updatedAt, bool isActive, bytes32 didHash, bytes32 publicKey))',
      'function getDIDString(bytes32 _didHash) external view returns (string)',
      'function batchVerifyDID(string[] _dids) external view returns (bool[])',
      'function updatePublicKey(string _did, bytes32 _newPublicKey) external',
      'function deactivateDID(string _did) external',
      'event DIDRegistered(address indexed owner, bytes32 indexed didHash)',
      'event DIDUpdated(address indexed owner, bytes32 indexed didHash)',
      'event DIDDeactivated(address indexed owner, bytes32 indexed didHash)'
    ];

    this.validateInitialization();
    this.contract = new ethers.Contract(contractAddress, this.contractABI, signer || provider);

    logger.info('DIDRegistryService initialized', {
      contractAddress,
      timeout: this.timeout,
      maxRetries: this.maxRetries
    });
  }

  validateInitialization() {
    if (!ethers.isAddress(this.contractAddress)) {
      throw new ValidationError(`Invalid contract address: ${this.contractAddress}`);
    }

    if (!this.provider) {
      throw new ValidationError('Provider is required');
    }
  }

  /**
   * Retry wrapper for failed operations
   */
  async retry(operation, operationName) {
    let lastError;

    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        logger.debug(`Attempting ${operationName}`, { attempt, maxRetries: this.maxRetries });
        return await Promise.race([
          operation(),
          new Promise((_, reject) =>
            setTimeout(() => reject(new TimeoutError(
              `${operationName} timed out after ${this.timeout}ms`,
              operationName
            )), this.timeout)
          )
        ]);
      } catch (error) {
        lastError = error;

        // Don't retry validation errors
        if (error instanceof ValidationError) {
          throw error;
        }

        logger.warn(`${operationName} attempt ${attempt} failed`, {
          attempt,
          maxRetries: this.maxRetries,
          error: error.message
        });

        if (attempt < this.maxRetries) {
          const delay = this.retryDelay * Math.pow(2, attempt - 1); // Exponential backoff
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }

    throw new NetworkError(
      `${operationName} failed after ${this.maxRetries} attempts: ${lastError?.message}`,
      lastError
    );
  }


  /**
   * Register a new DID with enhanced reliability
   */
  async registerDID(did, publicKey, signer) {
    try {
      // Validate inputs
      validateDIDFormat(did);
      const publicKeyBytes32 = validatePublicKey(publicKey);

      if (!signer) {
        throw new ValidationError('Signer is required for DID registration');
      }

      // Check if blockchain is operational
      if (!healthCheckService.isServiceOperational('blockchain')) {
        throw new NetworkError('Blockchain service is currently unavailable. Please try again later.');
      }

      logger.info('Registering DID', { did });

      const contractWithSigner = this.contract.connect(signer);

      // Estimate gas with reliability
      const gasLimit = await this.estimateGasReliably(
        () => contractWithSigner.registerDID.estimateGas(did, publicKeyBytes32),
        'registerDID'
      );

      // Execute transaction with circuit breaker and retry
      const operation = async () => {
        const tx = await contractWithSigner.registerDID(did, publicKeyBytes32, { gasLimit });
        const receipt = await tx.wait();

        logger.info('DID registration transaction confirmed', {
          did,
          txHash: tx.hash,
          blockNumber: receipt.blockNumber,
          gasUsed: receipt.gasUsed.toString()
        });

        return {
          success: true,
          txHash: tx.hash,
          blockNumber: receipt.blockNumber,
          gasUsed: receipt.gasUsed.toString(),
          did
        };
      };

      return await executeWithCircuitBreaker('blockchain', operation, async () => {
        throw new NetworkError('DID registration failed due to service unavailability');
      });

    } catch (error) {
      logger.error('DID registration failed', { did, error: error.message });
      throw error;
    }
  }

  /**
   * Estimate gas with reliability features
   */
  async estimateGasReliably(estimateFunction, operationName) {
    const operation = async () => {
      try {
        const estimatedGas = await estimateFunction();
        const gasLimit = (estimatedGas * BigInt(110)) / BigInt(100); // Add 10% buffer
        logger.debug(`Gas estimated for ${operationName}`, {
          estimated: estimatedGas.toString(),
          withBuffer: gasLimit.toString()
        });
        return gasLimit;
      } catch (error) {
        logger.warn(`Gas estimation failed for ${operationName}, using default`, { error: error.message });
        return BigInt(500000); // Default fallback
      }
    };

    return executeWithServiceRetry('blockchain', operation);
  }
  /**
   * Verify DID with reliability features
   */
  async verifyDID(did) {
    try {
      validateDIDFormat(did);

      // Check if blockchain is operational
      if (!healthCheckService.isServiceOperational('blockchain')) {
        throw new NetworkError('Blockchain service is currently unavailable. Please try again later.');
      }

      logger.debug('Verifying DID', { did });

      const operation = async () => {
        const isValid = await this.contract.verifyDID(did);
        validateBlockchainResponse(isValid, 'boolean');
        return isValid;
      };

      const isValid = await executeWithCircuitBreaker('blockchain', operation, async () => {
        // Fallback: return false for verification when service is down
        logger.warn('Blockchain unavailable for DID verification, returning false');
        return false;
      });

      logger.debug('DID verification complete', { did, isValid });

      return isValid;
    } catch (error) {
      logger.error('DID verification failed', error, { did });

      if (error instanceof (ValidationError || TimeoutError || NetworkError)) {
        throw error;
      }

      throw new ContractError(`Failed to verify DID: ${error.message}`, error);
    }
  }

  /**
   * Get public key for a DID with reliability features
   */
  async getPublicKey(did) {
    try {
      validateDIDFormat(did);

      // Check if blockchain is operational
      if (!healthCheckService.isServiceOperational('blockchain')) {
        throw new NetworkError('Blockchain service is currently unavailable. Please try again later.');
      }

      logger.debug('Fetching public key', { did });

      const operation = async () => {
        const publicKey = await this.contract.getPublicKey(did);
        validateBlockchainResponse(publicKey, 'bytes32');
        return publicKey;
      };

      const publicKey = await executeWithCircuitBreaker('blockchain', operation, async () => {
        throw new NetworkError('Unable to fetch public key due to service unavailability');
      });

      logger.debug('Public key fetched', { did, publicKey });

      return publicKey;
    } catch (error) {
      logger.error('Failed to get public key', error, { did });

      if (error instanceof (ValidationError || TimeoutError || NetworkError)) {
        throw error;
      }

      throw new ContractError(`Failed to get public key: ${error.message}`, error);
    }
  }

  /**
   * Get owner address for a DID
   */
  async getOwner(did) {
    try {
      validateDIDFormat(did);

      logger.debug('Fetching owner', { did });

      const owner = await this.retry(
        () => this.contract.getOwner(did),
        'getOwner'
      );

      validateBlockchainResponse(owner, 'address');

      logger.debug('Owner fetched', { did, owner });

      return owner;
    } catch (error) {
      logger.error('Failed to get owner', error, { did });

      if (error instanceof (ValidationError || TimeoutError || NetworkError)) {
        throw error;
      }

      throw new ContractError(`Failed to get owner: ${error.message}`, error);
    }
  }

  /**
   * Get complete DID document
   */
  async getDIDDocument(did) {
    try {
      validateDIDFormat(did);

      logger.debug('Fetching DID document', { did });

      const document = await this.retry(
        () => this.contract.getDIDDocument(did),
        'getDIDDocument'
      );

      validateBlockchainResponse(document, 'DID document');

      const formattedDocument = {
        owner: document.owner,
        createdAt: new Date(Number(document.createdAt) * 1000),
        updatedAt: new Date(Number(document.updatedAt) * 1000),
        isActive: document.isActive,
        didHash: document.didHash,
        publicKey: document.publicKey
      };

      logger.debug('DID document fetched', { did });

      return formattedDocument;
    } catch (error) {
      logger.error('Failed to get DID document', error, { did });

      if (error instanceof (ValidationError || TimeoutError || NetworkError)) {
        throw error;
      }

      throw new ContractError(`Failed to get DID document: ${error.message}`, error);
    }
  }

  /**
   * Update public key for a DID
   */
  async updatePublicKey(did, newPublicKey, signer) {
    try {
      validateDIDFormat(did);
      const publicKeyBytes32 = validatePublicKey(newPublicKey);

      if (!signer) {
        throw new ValidationError('Signer is required for updating public key');
      }

      logger.info('Updating public key', { did });

      const contractWithSigner = this.contract.connect(signer);

      // Estimate gas
      let gasLimit;
      try {
        const estimatedGas = await contractWithSigner.updatePublicKey.estimateGas(
          did,
          publicKeyBytes32
        );
        gasLimit = (estimatedGas * BigInt(110)) / BigInt(100);
        logger.debug('Gas estimated for updatePublicKey', {
          estimated: estimatedGas.toString(),
          withBuffer: gasLimit.toString()
        });
      } catch (error) {
        logger.warn('Gas estimation failed, using default', { error: error.message });
        gasLimit = BigInt(300000);
      }

      const tx = await this.retry(
        () => contractWithSigner.updatePublicKey(did, publicKeyBytes32, { gasLimit }),
        'updatePublicKey'
      );

      logger.info('Public key update transaction submitted', {
        did,
        transactionHash: tx.hash
      });

      const receipt = await Promise.race([
        tx.wait(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new TimeoutError(
            `Transaction confirmation timed out`,
            'updatePublicKey confirmation'
          )), this.timeout * 2)
        )
      ]);

      if (!receipt) {
        throw new TransactionError('Transaction failed - no receipt', tx.hash);
      }

      logger.info('Public key updated successfully', {
        did,
        transactionHash: tx.hash,
        gasUsed: receipt.gasUsed.toString()
      });

      return {
        success: true,
        transactionHash: tx.hash,
        blockNumber: receipt.blockNumber,
        gasUsed: receipt.gasUsed.toString(),
        did
      };
    } catch (error) {
      logger.error('Public key update failed', error, { did });

      if (error instanceof (ValidationError || TimeoutError || NetworkError)) {
        throw error;
      }

      throw new ContractError(
        `Failed to update public key: ${error.message}`,
        error
      );
    }
  }

  /**
   * Batch verify multiple DIDs
   */
  async batchVerifyDID(dids) {
    try {
      validateDIDArray(dids);

      logger.info('Batch verifying DIDs', { count: dids.length });

      const results = await this.retry(
        () => this.contract.batchVerifyDID(dids),
        'batchVerifyDID'
      );

      validateBlockchainResponse(results, 'array');

      logger.info('Batch verification complete', {
        total: dids.length,
        valid: results.filter(r => r).length
      });

      return results;
    } catch (error) {
      logger.error('Batch verification failed', error, { count: dids.length });

      if (error instanceof (ValidationError || TimeoutError || NetworkError)) {
        throw error;
      }

      throw new ContractError(`Failed to batch verify DIDs: ${error.message}`, error);
    }
  }

  /**
   * Listen for DID events
   */
  onDIDRegistered(callback) {
    const listener = (owner, didHash, event) => {
      logger.info('DID registered event', {
        owner,
        didHash,
        transactionHash: event.log.transactionHash
      });

      callback({
        owner,
        didHash,
        transactionHash: event.log.transactionHash,
        blockNumber: event.log.blockNumber
      });
    };

    this.contract.on('DIDRegistered', listener);
    return listener;
  }

  /**
   * Remove event listener
   */
  offDIDRegistered(listener) {
    this.contract.off('DIDRegistered', listener);
  }

  /**
   * Get past events
   */
  async getDIDRegisteredEvents(fromBlock = 0, toBlock = 'latest') {
    try {
      logger.debug('Fetching DID registered events', { fromBlock, toBlock });

      const events = await this.retry(
        () => this.contract.queryFilter('DIDRegistered', fromBlock, toBlock),
        'queryFilter'
      );

      logger.info('DID registered events fetched', { count: events.length });

      return events;
    } catch (error) {
      logger.error('Failed to fetch events', error);

      if (error instanceof (ValidationError || TimeoutError || NetworkError)) {
        throw error;
      }

      throw new ContractError(`Failed to fetch events: ${error.message}`, error);
    }
  }
}

module.exports = DIDRegistryService;