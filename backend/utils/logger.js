/**
 * Enhanced Logger for Blockchain Operations
 */

const fs = require('fs');
const path = require('path');

const LOG_LEVELS = {
  ERROR: 0,
  WARN: 1,
  INFO: 2,
  DEBUG: 3,
  TRACE: 4
};

const LOG_COLORS = {
  ERROR: '\x1b[31m', // Red
  WARN: '\x1b[33m',  // Yellow
  INFO: '\x1b[32m',  // Green
  DEBUG: '\x1b[36m', // Cyan
  TRACE: '\x1b[35m', // Magenta
  RESET: '\x1b[0m'
};

class BlockchainLogger {
  constructor(options = {}) {
    this.level = LOG_LEVELS[options.level || 'INFO'];
    this.enableConsole = options.enableConsole !== false;
    this.enableFile = options.enableFile || false;
    this.logDir = options.logDir || './logs';
    this.maxFileSize = options.maxFileSize || 10 * 1024 * 1024; // 10MB
    this.context = options.context || 'DID-System';

    if (this.enableFile) {
      this.ensureLogDirectory();
    }
  }

  ensureLogDirectory() {
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }
  }

  getTimestamp() {
    return new Date().toISOString();
  }

  formatMessage(level, message, meta = {}) {
    const timestamp = this.getTimestamp();
    const metaStr = Object.keys(meta).length > 0 ? JSON.stringify(meta) : '';

    return {
      timestamp,
      level,
      context: this.context,
      message,
      meta: metaStr,
      fullMessage: `[${timestamp}] [${level}] [${this.context}] ${message} ${metaStr}`
    };
  }

  shouldLog(level) {
    return LOG_LEVELS[level] <= this.level;
  }

  logToConsole(level, formatted) {
    if (!this.enableConsole) return;

    const color = LOG_COLORS[level];
    const reset = LOG_COLORS.RESET;
    console.log(`${color}${formatted.fullMessage}${reset}`);
  }

  logToFile(level, formatted) {
    if (!this.enableFile) return;

    const logFile = path.join(this.logDir, `${level.toLowerCase()}.log`);
    const combinedLogFile = path.join(this.logDir, 'combined.log');

    // Check file size before writing
    if (fs.existsSync(logFile) && fs.statSync(logFile).size > this.maxFileSize) {
      const backupFile = `${logFile}.${Date.now()}.backup`;
      fs.renameSync(logFile, backupFile);
    }

    fs.appendFileSync(logFile, formatted.fullMessage + '\n', { encoding: 'utf8' });
    fs.appendFileSync(combinedLogFile, formatted.fullMessage + '\n', { encoding: 'utf8' });
  }

  log(level, message, meta = {}) {
    if (!this.shouldLog(level)) return;

    const formatted = this.formatMessage(level, message, meta);
    this.logToConsole(level, formatted);
    this.logToFile(level, formatted);

    return formatted;
  }

  error(message, error = null, meta = {}) {
    const errorMeta = {
      ...meta,
      ...(error && {
        error: error.message,
        stack: error.stack,
        code: error.code,
        statusCode: error.statusCode
      })
    };

    return this.log('ERROR', message, errorMeta);
  }

  warn(message, meta = {}) {
    return this.log('WARN', message, meta);
  }

  info(message, meta = {}) {
    return this.log('INFO', message, meta);
  }

  debug(message, meta = {}) {
    return this.log('DEBUG', message, meta);
  }

  trace(message, meta = {}) {
    return this.log('TRACE', message, meta);
  }

  // Blockchain-specific logging
  logTransaction(transactionHash, status, meta = {}) {
    const message = `Transaction ${transactionHash} - ${status}`;
    return this.info(message, { transactionHash, ...meta });
  }

  logDIDOperation(operation, did, status, meta = {}) {
    const message = `DID ${operation}: ${did} - ${status}`;
    return this.info(message, { did, operation, ...meta });
  }

  logContractCall(functionName, args, status, result = null, meta = {}) {
    const message = `Contract call ${functionName} - ${status}`;
    return this.debug(message, {
      function: functionName,
      args: JSON.stringify(args),
      result: result ? JSON.stringify(result) : null,
      ...meta
    });
  }

  logNetworkEvent(event, details = {}) {
    const message = `Network event: ${event}`;
    return this.info(message, { event, ...details });
  }
}

// Create singleton instance
let loggerInstance = null;

function getLogger(options = {}) {
  if (!loggerInstance) {
    const level = process.env.LOG_LEVEL || 'INFO';
    const enableFile = process.env.LOG_TO_FILE === 'true';

    loggerInstance = new BlockchainLogger({
      level,
      enableConsole: true,
      enableFile,
      context: 'BlockchainDID'
    });
  }

  return loggerInstance;
}

function createLogger(name, options = {}) {
  const logger = new BlockchainLogger({
    context: name,
    ...options
  });

  return logger;
}

module.exports = {
  BlockchainLogger,
  getLogger,
  createLogger,
  LOG_LEVELS,
  LOG_COLORS
};