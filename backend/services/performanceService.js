const crypto = require('crypto');

// Performance monitoring utilities
class PerformanceMonitor {
  constructor() {
    this.metrics = {
      requests: 0,
      responseTime: [],
      errors: 0,
      cacheHits: 0,
      cacheMisses: 0
    };
    this.startTime = Date.now();
  }

  recordRequest(responseTime) {
    this.metrics.requests++;
    this.metrics.responseTime.push(responseTime);

    // Keep only last 1000 response times for memory efficiency
    if (this.metrics.responseTime.length > 1000) {
      this.metrics.responseTime.shift();
    }
  }

  recordError() {
    this.metrics.errors++;
  }

  recordCacheHit() {
    this.metrics.cacheHits++;
  }

  recordCacheMiss() {
    this.metrics.cacheMisses++;
  }

  getMetrics() {
    const totalResponseTime = this.metrics.responseTime.reduce((sum, time) => sum + time, 0);
    const avgResponseTime = this.metrics.responseTime.length > 0
      ? totalResponseTime / this.metrics.responseTime.length
      : 0;

    const cacheHitRate = this.metrics.cacheHits + this.metrics.cacheMisses > 0
      ? (this.metrics.cacheHits / (this.metrics.cacheHits + this.metrics.cacheMisses)) * 100
      : 0;

    return {
      uptime: Date.now() - this.startTime,
      totalRequests: this.metrics.requests,
      averageResponseTime: Math.round(avgResponseTime * 100) / 100,
      errorRate: this.metrics.requests > 0 ? (this.metrics.errors / this.metrics.requests) * 100 : 0,
      cacheHitRate: Math.round(cacheHitRate * 100) / 100,
      cacheHits: this.metrics.cacheHits,
      cacheMisses: this.metrics.cacheMisses,
      memoryUsage: process.memoryUsage(),
      cpuUsage: process.cpuUsage()
    };
  }

  reset() {
    this.metrics = {
      requests: 0,
      responseTime: [],
      errors: 0,
      cacheHits: 0,
      cacheMisses: 0
    };
    this.startTime = Date.now();
  }
}

// Create singleton instance
const monitor = new PerformanceMonitor();

// Middleware to track request performance
const performanceMiddleware = (req, res, next) => {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    monitor.recordRequest(duration);

    if (res.statusCode >= 400) {
      monitor.recordError();
    }
  });

  next();
};

// Cache performance tracking
const trackCacheHit = () => monitor.recordCacheHit();
const trackCacheMiss = () => monitor.recordCacheMiss();

module.exports = {
  PerformanceMonitor,
  monitor,
  performanceMiddleware,
  trackCacheHit,
  trackCacheMiss
};