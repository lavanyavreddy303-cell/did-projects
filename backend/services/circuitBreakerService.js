/**
 * Circuit Breaker Pattern Implementation
 * Prevents cascading failures by temporarily stopping calls to failing services
 */

class CircuitBreaker {
  constructor(options = {}) {
    this.failureThreshold = options.failureThreshold || 5;
    this.recoveryTimeout = options.recoveryTimeout || 60000; // 1 minute
    this.monitoringPeriod = options.monitoringPeriod || 10000; // 10 seconds

    this.state = 'CLOSED'; // CLOSED, OPEN, HALF_OPEN
    this.failureCount = 0;
    this.lastFailureTime = null;
    this.successCount = 0;
    this.nextAttemptTime = null;

    // Metrics
    this.metrics = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      rejectedRequests: 0,
      lastStateChange: new Date()
    };
  }

  async execute(operation, fallback = null) {
    this.metrics.totalRequests++;

    if (this.state === 'OPEN') {
      if (Date.now() < this.nextAttemptTime) {
        this.metrics.rejectedRequests++;
        if (fallback) {
          console.warn(`Circuit breaker OPEN, using fallback for operation`);
          return await fallback();
        }
        throw new Error('Circuit breaker is OPEN - service temporarily unavailable');
      } else {
        this.state = 'HALF_OPEN';
        this.metrics.lastStateChange = new Date();
        console.log('Circuit breaker moving to HALF_OPEN state');
      }
    }

    try {
      const result = await operation();
      this.onSuccess();
      this.metrics.successfulRequests++;
      return result;

    } catch (error) {
      this.onFailure();
      this.metrics.failedRequests++;

      if (this.state === 'HALF_OPEN') {
        this.state = 'OPEN';
        this.nextAttemptTime = Date.now() + this.recoveryTimeout;
        this.metrics.lastStateChange = new Date();
        console.log('Circuit breaker moving back to OPEN state after failure in HALF_OPEN');
      }

      if (fallback) {
        console.warn(`Operation failed, using fallback: ${error.message}`);
        return await fallback();
      }

      throw error;
    }
  }

  onSuccess() {
    this.failureCount = 0;

    if (this.state === 'HALF_OPEN') {
      this.successCount++;
      if (this.successCount >= 3) { // Require 3 consecutive successes
        this.state = 'CLOSED';
        this.successCount = 0;
        this.metrics.lastStateChange = new Date();
        console.log('Circuit breaker moving to CLOSED state after successful operations');
      }
    }
  }

  onFailure() {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.state === 'CLOSED' && this.failureCount >= this.failureThreshold) {
      this.state = 'OPEN';
      this.nextAttemptTime = Date.now() + this.recoveryTimeout;
      this.metrics.lastStateChange = new Date();
      console.log(`Circuit breaker moving to OPEN state after ${this.failureCount} failures`);
    }
  }

  getState() {
    return {
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
      nextAttemptTime: this.nextAttemptTime,
      timeUntilRetry: this.nextAttemptTime ? Math.max(0, this.nextAttemptTime - Date.now()) : 0,
      metrics: this.metrics
    };
  }

  reset() {
    this.state = 'CLOSED';
    this.failureCount = 0;
    this.successCount = 0;
    this.nextAttemptTime = null;
    this.metrics.lastStateChange = new Date();
    console.log('Circuit breaker manually reset to CLOSED state');
  }
}

/**
 * Service-specific circuit breakers
 */
const circuitBreakers = {
  ipfs: new CircuitBreaker({
    failureThreshold: 3,
    recoveryTimeout: 30000, // 30 seconds
    monitoringPeriod: 15000
  }),

  blockchain: new CircuitBreaker({
    failureThreshold: 5,
    recoveryTimeout: 60000, // 1 minute
    monitoringPeriod: 30000
  }),

  externalAPI: new CircuitBreaker({
    failureThreshold: 3,
    recoveryTimeout: 45000, // 45 seconds
    monitoringPeriod: 20000
  })
};

/**
 * Execute operation with circuit breaker protection
 * @param {string} serviceName - Name of the service
 * @param {Function} operation - Async operation to execute
 * @param {Function} fallback - Optional fallback function
 * @returns {Promise} - Operation result or fallback result
 */
async function executeWithCircuitBreaker(serviceName, operation, fallback = null) {
  const breaker = circuitBreakers[serviceName];

  if (!breaker) {
    console.warn(`No circuit breaker defined for service: ${serviceName}`);
    return await operation();
  }

  return await breaker.execute(operation, fallback);
}

/**
 * Get circuit breaker status for all services
 * @returns {Object} - Status of all circuit breakers
 */
function getCircuitBreakerStatus() {
  const status = {};
  for (const [serviceName, breaker] of Object.entries(circuitBreakers)) {
    status[serviceName] = breaker.getState();
  }
  return status;
}

/**
 * Reset circuit breaker for a specific service
 * @param {string} serviceName - Name of the service
 */
function resetCircuitBreaker(serviceName) {
  const breaker = circuitBreakers[serviceName];
  if (breaker) {
    breaker.reset();
  } else {
    throw new Error(`No circuit breaker found for service: ${serviceName}`);
  }
}

module.exports = {
  CircuitBreaker,
  executeWithCircuitBreaker,
  getCircuitBreakerStatus,
  resetCircuitBreaker,
  circuitBreakers
};