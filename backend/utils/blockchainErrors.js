/**
 * Custom Error Classes for Blockchain Operations
 */

class BlockchainError extends Error {
  constructor(message, code = 'BLOCKCHAIN_ERROR', statusCode = 500) {
    super(message);
    this.name = 'BlockchainError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

class ValidationError extends BlockchainError {
  constructor(message) {
    super(message, 'VALIDATION_ERROR', 400);
    this.name = 'ValidationError';
  }
}

class ContractError extends BlockchainError {
  constructor(message, originalError = null) {
    super(message, 'CONTRACT_ERROR', 500);
    this.name = 'ContractError';
    this.originalError = originalError;
  }
}

class NetworkError extends BlockchainError {
  constructor(message, originalError = null) {
    super(message, 'NETWORK_ERROR', 503);
    this.name = 'NetworkError';
    this.originalError = originalError;
  }
}

class TransactionError extends BlockchainError {
  constructor(message, transactionHash = null, originalError = null) {
    super(message, 'TRANSACTION_ERROR', 500);
    this.name = 'TransactionError';
    this.transactionHash = transactionHash;
    this.originalError = originalError;
  }
}

class ConfigurationError extends BlockchainError {
  constructor(message) {
    super(message, 'CONFIG_ERROR', 500);
    this.name = 'ConfigurationError';
  }
}

class GasEstimationError extends BlockchainError {
  constructor(message, originalError = null) {
    super(message, 'GAS_ESTIMATION_ERROR', 500);
    this.name = 'GasEstimationError';
    this.originalError = originalError;
  }
}

class TimeoutError extends BlockchainError {
  constructor(message, operation = 'operation') {
    super(`${message} (operation: ${operation})`, 'TIMEOUT_ERROR', 504);
    this.name = 'TimeoutError';
  }
}

module.exports = {
  BlockchainError,
  ValidationError,
  ContractError,
  NetworkError,
  TransactionError,
  ConfigurationError,
  GasEstimationError,
  TimeoutError
};