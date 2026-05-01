const axios = require('axios');
const crypto = require('crypto');
const { executeWithCircuitBreaker } = require('./circuitBreakerService');
const { executeWithServiceRetry } = require('./retryService');
const healthCheckService = require('./healthCheckService');
const { getLogger } = require('../utils/logger');

const logger = getLogger('IPFSService');

const IPFS_CONFIG = {
  gateways: [
    'https://ipfs.io/ipfs/',
    'https://gateway.pinata.cloud/ipfs/',
    'https://cloudflare-ipfs.com/ipfs/',
    'https://dweb.link/ipfs/'
  ],
  api: process.env.IPFS_API || 'https://ipfs.infura.io:5001/api/v0',
  timeout: parseInt(process.env.IPFS_TIMEOUT || '30000', 10),
  maxRetries: parseInt(process.env.IPFS_MAX_RETRIES || '3', 10),
  retryDelay: parseInt(process.env.IPFS_RETRY_DELAY || '1000', 10),
  maxFileSize: parseInt(process.env.IPFS_MAX_FILE_SIZE || String(50 * 1024 * 1024), 10),
  enableEncryption: process.env.IPFS_ENCRYPTION === 'true',
  encryptionKey: process.env.IPFS_ENCRYPTION_KEY
};

class ConnectionPool {
  constructor(size = 10) {
    this.size = size;
    this.queue = [];
    this.active = 0;
  }

  async acquire() {
    if (this.active < this.size) {
      this.active += 1;
      return this.release.bind(this);
    }

    return new Promise((resolve) => {
      this.queue.push(resolve);
    });
  }

  release() {
    this.active = Math.max(0, this.active - 1);
    if (this.queue.length > 0) {
      const next = this.queue.shift();
      this.active += 1;
      next(this.release.bind(this));
    }
  }

  getStats() {
    return {
      maxSize: this.size,
      active: this.active,
      queued: this.queue.length,
      available: Math.max(0, this.size - this.active)
    };
  }
}

const connectionPool = new ConnectionPool(10);

class IPFSService {
  constructor(config = {}) {
    this.config = { ...IPFS_CONFIG, ...config };
    this.currentGateway = 0;
  }

  getGateway() {
    return this.config.gateways[this.currentGateway];
  }

  rotateGateway() {
    this.currentGateway = (this.currentGateway + 1) % this.config.gateways.length;
    return this.getGateway();
  }

  normalizePayload(payload) {
    if (Buffer.isBuffer(payload)) {
      return payload;
    }

    if (payload instanceof Uint8Array) {
      return Buffer.from(payload);
    }

    if (typeof payload === 'string') {
      return Buffer.from(payload, 'utf8');
    }

    if (typeof payload === 'object' && payload !== null) {
      return Buffer.from(JSON.stringify(payload, null, 2), 'utf8');
    }

    throw new Error('Unsupported payload type for IPFS upload');
  }

  encryptData(buffer) {
    if (!this.config.encryptionKey) {
      throw new Error('IPFS encryption key is not configured');
    }

    const iv = crypto.randomBytes(12);
    const key = crypto.scryptSync(this.config.encryptionKey, 'ipfs-salt', 32);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
    const authTag = cipher.getAuthTag();

    return Buffer.concat([iv, authTag, encrypted]);
  }

  decryptData(buffer) {
    if (!this.config.encryptionKey) {
      throw new Error('IPFS encryption key is not configured');
    }

    const iv = buffer.slice(0, 12);
    const authTag = buffer.slice(12, 28);
    const encrypted = buffer.slice(28);
    const key = crypto.scryptSync(this.config.encryptionKey, 'ipfs-salt', 32);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);

    return Buffer.concat([decipher.update(encrypted), decipher.final()]);
  }

  createUploadPayload(data, filename) {
    const normalized = this.normalizePayload(data);
    if (normalized.length > this.config.maxFileSize) {
      throw new Error(`Payload exceeds maximum size of ${this.config.maxFileSize} bytes`);
    }

    const prepared = this.config.enableEncryption && this.config.encryptionKey
      ? this.encryptData(normalized)
      : normalized;

    const formData = new FormData();
    formData.set('file', new Blob([prepared]), filename || 'file');
    return formData;
  }

  async upload(data, options = {}) {
    const release = await connectionPool.acquire();
    try {
      if (!healthCheckService.isServiceOperational('ipfs')) {
        throw new Error('IPFS service is unavailable');
      }

      const formData = this.createUploadPayload(data, options.filename);
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), this.config.timeout);

      try {
        const response = await executeWithCircuitBreaker('ipfs', async () => {
          return await executeWithServiceRetry('ipfs', async () => {
            const uploadUrl = `${this.config.api}/add`;
            const result = await fetch(uploadUrl, {
              method: 'POST',
              body: formData,
              signal: controller.signal
            });

            if (!result.ok) {
              const text = await result.text();
              throw new Error(`IPFS upload failed: ${result.status} ${text}`);
            }

            const json = await result.json();
            if (!json || !json.Hash) {
              throw new Error('Invalid IPFS upload response');
            }

            return {
              cid: json.Hash,
              size: json.Size,
              encrypted: this.config.enableEncryption
            };
          });
        });

        return response;
      } finally {
        clearTimeout(timeoutHandle);
      }
    } finally {
      release();
    }
  }

  async retrieve(cid, options = {}) {
    const release = await connectionPool.acquire();
    try {
      if (!this.isValidHash(cid)) {
        throw new Error('Invalid IPFS hash');
      }

      if (!healthCheckService.isServiceOperational('ipfs')) {
        throw new Error('IPFS service is unavailable');
      }

      const responseType = options.responseType || 'arraybuffer';

      for (let attempt = 0; attempt < this.config.gateways.length; attempt += 1) {
        const gateway = this.getGateway();
        try {
          const response = await executeWithCircuitBreaker('ipfs', async () => {
            return await executeWithServiceRetry('ipfs', async () => {
              return await axios.get(`${gateway}${cid}`, {
                timeout: this.config.timeout,
                responseType,
                validateStatus: (status) => status < 500
              });
            });
          });

          let data = response.data;
          if (this.config.enableEncryption && this.config.encryptionKey) {
            data = this.decryptData(Buffer.from(data));
          }

          return {
            data,
            contentType: response.headers['content-type'],
            size: Number(response.headers['content-length'] || 0),
            gateway
          };
        } catch (error) {
          logger.warn(`IPFS gateway ${gateway} failed: ${error.message}`);
          this.rotateGateway();
          if (attempt === this.config.gateways.length - 1) {
            throw new Error(`All IPFS gateways failed for CID: ${cid}`);
          }
        }
      }
    } finally {
      release();
    }
  }

  isValidHash(hash) {
    if (!hash || typeof hash !== 'string') {
      return false;
    }

    const cidV0 = /^Qm[1-9A-HJ-NP-Za-km-z]{44}$/;
    const cidV1 = /^[bB][a-zA-Z0-9]{58}$/;

    return cidV0.test(hash) || cidV1.test(hash);
  }

  getStats() {
    return {
      gateway: this.getGateway(),
      gateways: this.config.gateways.length,
      pool: connectionPool.getStats(),
      encryptionEnabled: this.config.enableEncryption
    };
  }
}

const ipfsService = new IPFSService();

const uploadToIPFS = async (data, options = {}) => {
  const result = await ipfsService.upload(data, options);
  return result.cid;
};

const uploadFileToIPFS = async (fileBuffer, filename, contentType = 'application/octet-stream') => {
  if (!Buffer.isBuffer(fileBuffer) && !(fileBuffer instanceof Uint8Array)) {
    throw new Error('File buffer must be a Buffer or Uint8Array');
  }
  return uploadToIPFS(fileBuffer, { filename, contentType });
};

const uploadJSONToIPFS = async (jsonData, filename = 'data.json') => {
  if (typeof jsonData !== 'object' || jsonData === null) {
    throw new Error('JSON payload must be a valid object');
  }

  return uploadToIPFS(JSON.stringify(jsonData, null, 2), { filename, contentType: 'application/json' });
};

const retrieveFromIPFS = async (cid, options = {}) => {
  const result = await ipfsService.retrieve(cid, options);
  return result.data;
};

const retrieveJSONFromIPFS = async (cid) => {
  const data = await retrieveFromIPFS(cid, { responseType: 'arraybuffer' });
  const text = Buffer.from(data).toString('utf8');
  return JSON.parse(text);
};

const retrieveFileFromIPFS = async (cid) => {
  const data = await retrieveFromIPFS(cid, { responseType: 'arraybuffer' });
  return Buffer.from(data);
};

const getIPFSGatewayURL = (hash) => {
  if (!ipfsService.isValidHash(hash)) {
    throw new Error('Invalid IPFS hash');
  }
  return `${ipfsService.getGateway()}${hash}`;
};

const checkIPFSHealth = async () => {
  try {
    const testCID = 'QmQqzMTavQgT4f4T5v6P6b9XNA1quh1X1vZG6P8q7W1B';
    await ipfsService.retrieve(testCID, { responseType: 'text' });
    return { status: 'healthy', timestamp: new Date().toISOString() };
  } catch (error) {
    return { status: 'unhealthy', error: error.message };
  }
};

module.exports = {
  uploadToIPFS,
  uploadFileToIPFS,
  uploadJSONToIPFS,
  retrieveFromIPFS,
  retrieveJSONFromIPFS,
  retrieveFileFromIPFS,
  getIPFSGatewayURL,
  isValidIPFSHash: (hash) => ipfsService.isValidHash(hash),
  checkIPFSHealth,
  getIPFSStats: () => ipfsService.getStats()
};
