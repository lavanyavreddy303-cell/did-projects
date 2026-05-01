const { ethers } = require('ethers');
const { ConfigurationError } = require('../utils/blockchainErrors');
const { validateRpcUrl, validateContractAddress, validatePrivateKey } = require('../utils/blockchainValidation');
const { getLogger } = require('../utils/logger');

const logger = getLogger();

/**
 * Blockchain Configuration Manager
 */
class BlockchainConfig {
  constructor(config = {}) {
    this.rpcUrl = config.rpcUrl || process.env.BLOCKCHAIN_RPC_URL;
    this.contractAddress = config.contractAddress || process.env.DID_REGISTRY_ADDRESS;
    this.privateKey = config.privateKey || process.env.PRIVATE_KEY;
    this.network = config.network || process.env.BLOCKCHAIN_NETWORK || 'hardhat';
    this.gasLimit = config.gasLimit || parseInt(process.env.GAS_LIMIT || '500000', 10);
    this.gasPrice = config.gasPrice || process.env.GAS_PRICE;
    this.timeout = config.timeout || parseInt(process.env.BLOCKCHAIN_TIMEOUT || '30000', 10);
    this.maxRetries = config.maxRetries || parseInt(process.env.MAX_RETRIES || '3', 10);
    this.retryDelay = config.retryDelay || parseInt(process.env.RETRY_DELAY || '1000', 10);

    this.validate();
    this.initializeProvider();
  }

  validate() {
    // Validate RPC URL
    if (!this.rpcUrl) {
      throw new ConfigurationError('BLOCKCHAIN_RPC_URL is required');
    }

    try {
      validateRpcUrl(this.rpcUrl);
    } catch (error) {
      throw new ConfigurationError(`Invalid RPC URL: ${error.message}`);
    }

    // Validate contract address
    if (!this.contractAddress) {
      throw new ConfigurationError('DID_REGISTRY_ADDRESS is required');
    }

    try {
      validateContractAddress(this.contractAddress);
    } catch (error) {
      throw new ConfigurationError(`Invalid contract address: ${error.message}`);
    }

    // Validate private key if provided
    if (this.privateKey) {
      try {
        validatePrivateKey(this.privateKey);
      } catch (error) {
        throw new ConfigurationError(`Invalid private key: ${error.message}`);
      }
    }

    // Validate gas limit
    if (this.gasLimit < 21000) {
      throw new ConfigurationError('Gas limit must be at least 21000');
    }

    if (this.gasLimit > 30000000) {
      throw new ConfigurationError('Gas limit exceeds block limit (30M)');
    }

    // Validate timeout
    if (this.timeout < 5000) {
      throw new ConfigurationError('Timeout must be at least 5 seconds');
    }

    // Validate retry settings
    if (this.maxRetries < 0) {
      throw new ConfigurationError('Max retries cannot be negative');
    }

    if (this.retryDelay < 100) {
      throw new ConfigurationError('Retry delay must be at least 100ms');
    }

    logger.info('Blockchain configuration validated successfully', {
      network: this.network,
      rpcUrl: this.rpcUrl.replace(/:.+@/, ':***@'), // Hide auth tokens
      contractAddress: this.contractAddress,
      gasLimit: this.gasLimit,
      timeout: this.timeout,
      maxRetries: this.maxRetries
    });
  }

  initializeProvider() {
    try {
      this.provider = new ethers.JsonRpcProvider(this.rpcUrl, {
        chainId: this.getChainId(),
        name: this.network
      });

      // Set timeout for provider
      this.provider.pollingInterval = this.timeout / 10;
    } catch (error) {
      throw new ConfigurationError(`Failed to initialize provider: ${error.message}`);
    }
  }

  getChainId() {
    // Map network names to chain IDs
    const chainIds = {
      'hardhat': 31337,
      'localhost': 31337,
      'ethereum': 1,
      'sepolia': 11155111,
      'goerli': 5,
      'polygon': 137,
      'mumbai': 80001
    };

    return chainIds[this.network.toLowerCase()] || 31337;
  }

  getSigner() {
    if (!this.privateKey) {
      throw new ConfigurationError('Private key not configured for signing operations');
    }

    try {
      return new ethers.Wallet(this.privateKey, this.provider);
    } catch (error) {
      throw new ConfigurationError(`Failed to create signer: ${error.message}`);
    }
  }

  getGasPrice() {
    return this.gasPrice ? ethers.parseUnits(this.gasPrice, 'gwei') : null;
  }

  async validateConnection() {
    try {
      const network = await this.provider.getNetwork();
      logger.info('Network connection validated', {
        chainId: network.chainId,
        name: network.name
      });

      return true;
    } catch (error) {
      logger.error('Network connection validation failed', error);
      throw new ConfigurationError(`Failed to validate network connection: ${error.message}`);
    }
  }

  async getSignerBalance() {
    if (!this.privateKey) {
      return null;
    }

    try {
      const signer = this.getSigner();
      const address = await signer.getAddress();
      const balance = await this.provider.getBalance(address);

      return {
        address,
        balance: ethers.formatEther(balance),
        balanceWei: balance.toString()
      };
    } catch (error) {
      logger.error('Failed to get signer balance', error);
      return null;
    }
  }

  toJSON() {
    return {
      network: this.network,
      rpcUrl: this.rpcUrl.replace(/:.+@/, ':***@'),
      contractAddress: this.contractAddress,
      hasPrivateKey: !!this.privateKey,
      gasLimit: this.gasLimit,
      gasPrice: this.gasPrice,
      timeout: this.timeout,
      maxRetries: this.maxRetries,
      retryDelay: this.retryDelay
    };
  }
}

// Singleton instance
let configInstance = null;

function getBlockchainConfig() {
  if (!configInstance) {
    configInstance = new BlockchainConfig();
  }

  return configInstance;
}

function resetConfig() {
  configInstance = null;
}

module.exports = {
  BlockchainConfig,
  getBlockchainConfig,
  resetConfig
};