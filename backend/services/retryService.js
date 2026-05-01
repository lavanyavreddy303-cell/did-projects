/**
 * Error Recovery and Retry Service
 * Provides sophisticated retry mechanisms with exponential backoff and error classification
 */

class RetryService {
  constructor() {
    this.maxRetries = 3;
    this.baseDelay = 1000; // 1 second
    this.maxDelay = 30000; // 30 seconds
    this.backoffMultiplier = 2;
    this.jitter = true; // Add randomness to prevent thundering herd
  }

  /**
   * Execute operation with retry logic
   * @param {Function} operation - Async operation to retry
   * @param {Object} options - Retry options
   * @returns {Promise} - Operation result
   */
  async executeWithRetry(operation, options = {}) {
    const {
      maxRetries = this.maxRetries,
      baseDelay = this.baseDelay,
      maxDelay = this.maxDelay,
      backoffMultiplier = this.backoffMultiplier,
      retryCondition = this.defaultRetryCondition,
      onRetry = null
    } = options;

    let lastError;
    let attempt = 0;

    while (attempt <= maxRetries) {
      try {
        return await operation();
      } catch (error) {
        lastError = error;
        attempt++;

        if (attempt > maxRetries || !retryCondition(error)) {
          throw error;
        }

        const delay = this.calculateDelay(attempt, baseDelay, maxDelay, backoffMultiplier);

        if (onRetry) {
          onRetry(attempt, maxRetries, error, delay);
        } else {
          console.warn(`Retry attempt ${attempt}/${maxRetries} failed: ${error.message}. Retrying in ${delay}ms...`);
        }

        await this.sleep(delay);
      }
    }

    throw lastError;
  }

  /**
   * Calculate delay with exponential backoff and optional jitter
   */
  calculateDelay(attempt, baseDelay, maxDelay, backoffMultiplier) {
    let delay = baseDelay * Math.pow(backoffMultiplier, attempt - 1);

    // Add jitter to prevent thundering herd
    if (this.jitter) {
      delay = delay * (0.5 + Math.random() * 0.5); // ±50% jitter
    }

    return Math.min(delay, maxDelay);
  }

  /**
   * Default retry condition - retry on network errors and 5xx status codes
   */
  defaultRetryCondition(error) {
    // Network errors
    if (error.code === 'ECONNREFUSED' ||
        error.code === 'ENOTFOUND' ||
        error.code === 'ETIMEDOUT' ||
        error.code === 'ECONNRESET') {
      return true;
    }

    // HTTP errors (5xx server errors)
    if (error.response && error.response.status >= 500) {
      return true;
    }

    // Specific blockchain errors
    if (error.message && (
      error.message.includes('network') ||
      error.message.includes('timeout') ||
      error.message.includes('connection') ||
      error.message.includes('unreachable')
    )) {
      return true;
    }

    return false;
  }

  /**
   * Sleep utility
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

/**
 * Service-specific retry configurations
 */
const retryConfigs = {
  ipfs: {
    maxRetries: 3,
    baseDelay: 2000,
    maxDelay: 15000,
    retryCondition: (error) => {
      return error.message.includes('timeout') ||
             error.message.includes('network') ||
             error.message.includes('connection') ||
             (error.response && error.response.status >= 500);
    }
  },

  blockchain: {
    maxRetries: 5,
    baseDelay: 1000,
    maxDelay: 30000,
    retryCondition: (error) => {
      return error.message.includes('network') ||
             error.message.includes('timeout') ||
             error.message.includes('connection') ||
             error.message.includes('nonce') ||
             error.message.includes('replacement') ||
             error.code === 'REPLACEMENT_UNDERPRICED';
    }
  },

  externalAPI: {
    maxRetries: 3,
    baseDelay: 1500,
    maxDelay: 20000,
    retryCondition: (error) => {
      return error.code === 'ECONNREFUSED' ||
             error.code === 'ENOTFOUND' ||
             error.code === 'ETIMEDOUT' ||
             (error.response && error.response.status >= 500);
    }
  }
};

/**
 * Execute operation with service-specific retry configuration
 * @param {string} serviceName - Name of the service
 * @param {Function} operation - Async operation to execute
 * @param {Object} customOptions - Custom retry options
 * @returns {Promise} - Operation result
 */
async function executeWithServiceRetry(serviceName, operation, customOptions = {}) {
  const retryService = new RetryService();
  const config = retryConfigs[serviceName] || {};

  const options = {
    ...config,
    ...customOptions,
    onRetry: customOptions.onRetry || ((attempt, maxRetries, error, delay) => {
      console.warn(`[${serviceName}] Retry ${attempt}/${maxRetries} failed: ${error.message}. Retrying in ${delay}ms...`);
    })
  };

  return retryService.executeWithRetry(operation, options);
}

/**
 * Create a resilient operation wrapper
 * @param {string} serviceName - Service name for configuration
 * @param {Function} operation - Operation to wrap
 * @param {Function} fallback - Optional fallback function
 * @returns {Function} - Wrapped resilient operation
 */
function createResilientOperation(serviceName, operation, fallback = null) {
  return async (...args) => {
    try {
      return await executeWithServiceRetry(serviceName, () => operation(...args));
    } catch (error) {
      if (fallback) {
        console.warn(`[${serviceName}] Operation failed, using fallback: ${error.message}`);
        return await fallback(error, ...args);
      }
      throw error;
    }
  };
}

/**
 * Batch operation with individual error handling
 * @param {Array} operations - Array of async operations
 * @param {Object} options - Batch options
 * @returns {Promise<Array>} - Results array with success/error objects
 */
async function executeBatch(operations, options = {}) {
  const {
    concurrency = 3,
    continueOnError = true,
    timeout = 30000
  } = options;

  const results = [];
  const batches = [];

  // Split operations into batches
  for (let i = 0; i < operations.length; i += concurrency) {
    batches.push(operations.slice(i, i + concurrency));
  }

  for (const batch of batches) {
    const batchPromises = batch.map(async (operation, index) => {
      const globalIndex = batches.indexOf(batch) * concurrency + index;

      try {
        const result = await Promise.race([
          operation(),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Operation timeout')), timeout)
          )
        ]);

        return { success: true, result, index: globalIndex };
      } catch (error) {
        if (!continueOnError) {
          throw error;
        }
        return { success: false, error, index: globalIndex };
      }
    });

    const batchResults = await Promise.all(batchPromises);
    results.push(...batchResults);
  }

  return results.sort((a, b) => a.index - b.index);
}

module.exports = {
  RetryService,
  executeWithServiceRetry,
  createResilientOperation,
  executeBatch,
  retryConfigs
};