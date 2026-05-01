const express = require('express');
const multer = require('multer');
const { body, param, query } = require('express-validator');
const { createDID, validateDID } = require('../controllers/didController');
const {
  issueCredential,
  verifyCredential,
  uploadCredentialToIPFS,
  retrieveCredentialFromIPFS,
  uploadCredentialFile,
  issueCredentialWithIPFS
} = require('../controllers/credentialController');
const {
  registerDIDOnChain,
  verifyDIDOnChain,
  getDIDDocument,
  updateDIDOnChain
} = require('../controllers/blockchainController');
const healthCheckService = require('../services/healthCheckService');
const { getCircuitBreakerStatus } = require('../services/circuitBreakerService');
const validateRequest = require('../middleware/validateRequest');

const router = express.Router();

const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      'application/json',
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/gif',
      'text/plain',
      'text/csv'
    ];

    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only JSON, PDF, images, and text files are allowed.'), false);
    }
  }
});

const requireCredentialObject = body('credential')
  .exists().withMessage('credential is required')
  .custom((value) => typeof value === 'object' && value !== null)
  .withMessage('credential must be a JSON object');

const requireDid = body('did')
  .exists().withMessage('did is required')
  .isString().withMessage('did must be a string')
  .notEmpty().withMessage('did cannot be empty');

const requirePublicKey = body('publicKey')
  .exists().withMessage('publicKey is required')
  .isString().withMessage('publicKey must be a string');

const requireNewPublicKey = body('newPublicKey')
  .exists().withMessage('newPublicKey is required')
  .isString().withMessage('newPublicKey must be a string');

const requireIpfsHash = param('ipfsHash')
  .exists().withMessage('ipfsHash is required')
  .isString().withMessage('ipfsHash must be a string');

const requireDidParam = param('did')
  .exists().withMessage('did is required')
  .isString().withMessage('did must be a string');

// Health
router.get('/health', async (req, res) => {
  try {
    const health = await healthCheckService.getOverallHealth();
    const statusCode = health.status === 'operational' ? 200 : 503;

    res.status(statusCode).json({
      status: health.status,
      services: health.services,
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: process.env.npm_package_version || '1.0.0'
    });
  } catch (error) {
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: error.message
    });
  }
});

router.get('/health/services', async (req, res) => {
  try {
    const health = await healthCheckService.getOverallHealth();
    res.json({
      services: health.services,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to get service health',
      timestamp: new Date().toISOString()
    });
  }
});

router.get('/health/circuit-breakers', (req, res) => {
  try {
    const circuitBreakerStatus = getCircuitBreakerStatus();
    res.json({
      circuitBreakers: circuitBreakerStatus,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to get circuit breaker status',
      timestamp: new Date().toISOString()
    });
  }
});

// DID operations
router.post('/create-did', [body('method').optional().isString()], validateRequest, createDID);
router.post('/validate-did', [requireDid], validateRequest, validateDID);

// Credential operations
router.post('/issue-credential', [
  body('type').exists().withMessage('type is required'),
  body('issuer').exists().withMessage('issuer is required'),
  body('recipientDID').exists().withMessage('recipientDID is required'),
  requireCredentialObject
], validateRequest, issueCredential);

router.post('/verify-credential', [
  body('credential').custom((value) => typeof value === 'object' && value !== null).withMessage('credential must be an object'),
  body('publicKey').optional().isString().withMessage('publicKey must be a string')
], validateRequest, verifyCredential);

router.post('/issue-credential-ipfs', [
  requireCredentialObject,
  query('storeOnIPFS').optional().isIn(['true', 'false']).withMessage('storeOnIPFS must be true or false')
], validateRequest, issueCredentialWithIPFS);

router.post('/upload-credential-ipfs', [requireCredentialObject], validateRequest, uploadCredentialToIPFS);
router.post('/upload-credential-file', upload.single('file'), uploadCredentialFile);
router.get('/credential-ipfs/:ipfsHash', [requireIpfsHash], validateRequest, retrieveCredentialFromIPFS);

// Blockchain operations
router.post('/register-did-blockchain', [requireDid, requirePublicKey], validateRequest, registerDIDOnChain);
router.post('/verify-did-blockchain', [requireDid], validateRequest, verifyDIDOnChain);
router.get('/did-document/:did', [requireDidParam], validateRequest, getDIDDocument);
router.put('/update-did-blockchain', [requireDid, requireNewPublicKey], validateRequest, updateDIDOnChain);

module.exports = router;
