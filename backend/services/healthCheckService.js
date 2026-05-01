const axios = require('axios');
const { ethers } = require('ethers');

/**
 * Health Check Service
 * Monitors external dependencies and system health
 */

class HealthCheckService {
  constructor() {
    this.services = new Map();
    this.checkInterval = 30000; // 30 seconds
    this.maxRetries = 3;
    this.retryDelay = 5000; // 5 seconds

    // Initialize service status
    this.initializeServices();

    // Start periodic health checks
    this.startHealthChecks();
  }

  initializeServices() {
    this.services.set('ipfs', {
      name: 'IPFS Gateway',
      url: process.env.IPFS_GATEWAY || 'https://ipfs.io/ipfs/',
      status: 'unknown',
      lastCheck: null,
      responseTime: null,
      consecutiveFailures: 0,
      maxConsecutiveFailures: 5
    });

    this.services.set('blockchain', {
      name: 'Blockchain Network',
      url: process.env.BLOCKCHAIN_RPC_URL || 'http://127.0.0.1:8545',
      status: 'unknown',
      lastCheck: null,
      responseTime: null,
      consecutiveFailures: 0,
      maxConsecutiveFailures: 3
    });

    this.services.set('database', {
      name: 'Database',
      status: 'operational', // Assuming local storage is always available
      lastCheck: new Date(),
      responseTime: 0,
      consecutiveFailures: 0,
      maxConsecutiveFailures: 0
    });
  }

  async checkIPFSHealth() {
    const service = this.services.get('ipfs');
    const startTime = Date.now();

    try {
      // Test with a known small IPFS hash
      const testHash = 'QmQqzMTavQgT4f4T5v6P6bHtKvKaC8kEi9M8Z1Yqk7f2j';
      const response = await axios.get(`${service.url}${testHash}`, {
        timeout: 10000, // 10 second timeout
        validateStatus: (status) => status < 500
      });

      const responseTime = Date.now() - startTime;
      service.status = 'operational';
      service.lastCheck = new Date();
      service.responseTime = responseTime;
      service.consecutiveFailures = 0;

      return {
        status: 'operational',
        responseTime,
        message: 'IPFS gateway is accessible'
      };

    } catch (error) {
      const responseTime = Date.now() - startTime;
      service.consecutiveFailures++;
      service.lastCheck = new Date();
      service.responseTime = responseTime;

      if (service.consecutiveFailures >= service.maxConsecutiveFailures) {
        service.status = 'degraded';
      }

      return {
        status: service.consecutiveFailures >= service.maxConsecutiveFailures ? 'degraded' : 'operational',
        responseTime,
        error: error.message,
        message: `IPFS gateway check failed: ${error.message}`
      };
    }
  }

  async checkBlockchainHealth() {
    const service = this.services.get('blockchain');
    const startTime = Date.now();

    try {
      const provider = new ethers.JsonRpcProvider(service.url);
      const network = await provider.getNetwork();
      const blockNumber = await provider.getBlockNumber();

      const responseTime = Date.now() - startTime;
      service.status = 'operational';
      service.lastCheck = new Date();
      service.responseTime = responseTime;
      service.consecutiveFailures = 0;

      return {
        status: 'operational',
        responseTime,
        network: network.name,
        blockNumber,
        message: `Blockchain network ${network.name} is accessible`
      };

    } catch (error) {
      const responseTime = Date.now() - startTime;
      service.consecutiveFailures++;
      service.lastCheck = new Date();
      service.responseTime = responseTime;

      if (service.consecutiveFailures >= service.maxConsecutiveFailures) {
        service.status = 'down';
      }

      return {
        status: service.consecutiveFailures >= service.maxConsecutiveFailures ? 'down' : 'operational',
        responseTime,
        error: error.message,
        message: `Blockchain network check failed: ${error.message}`
      };
    }
  }

  async checkDatabaseHealth() {
    const service = this.services.get('database');
    const startTime = Date.now();

    try {
      // For now, we assume local storage/file system is always available
      // In a real database scenario, we'd test connection here
      const responseTime = Date.now() - startTime;

      service.status = 'operational';
      service.lastCheck = new Date();
      service.responseTime = responseTime;
      service.consecutiveFailures = 0;

      return {
        status: 'operational',
        responseTime,
        message: 'Database/storage is accessible'
      };

    } catch (error) {
      const responseTime = Date.now() - startTime;
      service.consecutiveFailures++;
      service.lastCheck = new Date();
      service.responseTime = responseTime;

      return {
        status: 'degraded',
        responseTime,
        error: error.message,
        message: `Database check failed: ${error.message}`
      };
    }
  }

  async performHealthChecks() {
    const results = {};

    // Run all health checks in parallel
    const checks = await Promise.allSettled([
      this.checkIPFSHealth(),
      this.checkBlockchainHealth(),
      this.checkDatabaseHealth()
    ]);

    results.ipfs = checks[0].status === 'fulfilled' ? checks[0].value : { status: 'error', error: checks[0].reason };
    results.blockchain = checks[1].status === 'fulfilled' ? checks[1].value : { status: 'error', error: checks[1].reason };
    results.database = checks[2].status === 'fulfilled' ? checks[2].value : { status: 'error', error: checks[2].reason };

    return results;
  }

  startHealthChecks() {
    setInterval(async () => {
      try {
        await this.performHealthChecks();
      } catch (error) {
        console.error('Health check error:', error);
      }
    }, this.checkInterval);
  }

  getServiceStatus(serviceName) {
    return this.services.get(serviceName) || null;
  }

  getAllServiceStatuses() {
    const statuses = {};
    for (const [name, service] of this.services) {
      statuses[name] = {
        name: service.name,
        status: service.status,
        lastCheck: service.lastCheck,
        responseTime: service.responseTime,
        consecutiveFailures: service.consecutiveFailures
      };
    }
    return statuses;
  }

  isServiceOperational(serviceName) {
    const service = this.services.get(serviceName);
    return service && service.status === 'operational';
  }

  getOverallHealth() {
    const statuses = this.getAllServiceStatuses();
    const services = Object.values(statuses);

    const operational = services.filter(s => s.status === 'operational').length;
    const degraded = services.filter(s => s.status === 'degraded').length;
    const down = services.filter(s => s.status === 'down').length;

    let overallStatus = 'operational';
    if (down > 0) {
      overallStatus = 'degraded';
    }
    if (down > 1 || (down === 1 && degraded > 0)) {
      overallStatus = 'critical';
    }

    return {
      status: overallStatus,
      services: statuses,
      summary: {
        total: services.length,
        operational,
        degraded,
        down
      }
    };
  }
}

// Create singleton instance
const healthCheckService = new HealthCheckService();

module.exports = healthCheckService;