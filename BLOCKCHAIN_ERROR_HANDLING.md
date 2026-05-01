# Blockchain Error Handling & Production-Ready Guide

## Overview

This guide documents the production-ready error handling system for the DID Registry blockchain integration.

## Error Handling Architecture

### Custom Error Hierarchy

```
BlockchainError (Base)
├── ValidationError (400)
├── ContractError (500)
├── NetworkError (503)
├── TransactionError (500)
├── ConfigurationError (500)
├── GasEstimationError (500)
└── TimeoutError (504)
```

Each error includes:
- **HTTP Status Code**: Appropriate HTTP response code
- **Error Code**: Machine-readable error identifier
- **Message**: User-friendly error message
- **Original Error**: Stack trace for debugging

### Usage Example

```javascript
const { ValidationError, NetworkError } = require('./utils/blockchainErrors');

try {
  // Operation that may fail
  validatePublicKey(publicKey);
} catch (error) {
  if (error instanceof ValidationError) {
    // Handle validation errors (400)
    res.status(400).json({ error: error.message });
  } else if (error instanceof NetworkError) {
    // Handle network errors (503)
    res.status(503).json({ error: 'Service temporarily unavailable' });
  }
}
```

## Input Validation

### Comprehensive Validators

Located in `backend/utils/blockchainValidation.js`:

```javascript
// DID Format Validation
validateDIDFormat('did:ethr:0x123...')
// ✓ Checks regex pattern
// ✓ Validates length (max 256 chars)
// ✓ Throws ValidationError if invalid

// Public Key Validation (32 bytes)
validatePublicKey('0xabc...def')
// ✓ Supports hex string or Uint8Array
// ✓ Ensures exactly 32 bytes (64 hex chars)
// ✓ Validates hex format
// ✓ Returns zero-padded bytes32

// Address Validation
validateAddress('0x742d35Cc6634C0532925a3b844Bc9e7595f42bE4')
// ✓ Validates Ethereum address format
// ✓ Returns checksummed address
// ✓ Prevents invalid addresses

// Array Validation
validateDIDArray(['did:ethr:0x1', 'did:ethr:0x2'])
// ✓ Max 100 items per batch
// ✓ Individual DID format validation
// ✓ Empty array detection
```

## Retry Logic & Resilience

### Automatic Retry Mechanism

The `DIDRegistryService` includes exponential backoff retry logic:

```javascript
async registerDID(did, publicKey, signer) {
  // Retries up to 3 times with exponential backoff
  // Delay: 1s, 2s, 4s between attempts
  const result = await this.retry(
    () => contractWithSigner.registerDID(did, publicKeyBytes32),
    'registerDID'
  );
}
```

**Configuration:**
- `maxRetries`: 3 (configurable via `MAX_RETRIES` env var)
- `retryDelay`: 1000ms (configurable via `RETRY_DELAY` env var)
- Exponential backoff: `delay = baseDelay * 2^(attempt-1)`
- Validation errors are NOT retried

### Timeout Handling

All operations have timeout protection:

```javascript
// Default: 30 seconds (configurable)
const timeout = config.timeout || 30000;

await Promise.race([
  operation(),
  new Promise((_, reject) =>
    setTimeout(() => reject(new TimeoutError(
      `Operation timed out after ${timeout}ms`,
      operationName
    )), timeout)
  )
]);
```

## Configuration Management

### Blockchain Configuration

Located in `backend/config/blockchain.js`:

```javascript
const config = getBlockchainConfig();

// Validates all configuration on initialization:
// ✓ RPC URL format and accessibility
// ✓ Contract address validity
// ✓ Private key format (if provided)
// ✓ Gas limits and timeouts
// ✓ Retry settings
```

**Environment Variables:**

```bash
# Required
BLOCKCHAIN_RPC_URL=http://localhost:8545
DID_REGISTRY_ADDRESS=0x5FbDB2...

# Optional
PRIVATE_KEY=0xac0974bec...
BLOCKCHAIN_NETWORK=hardhat
GAS_LIMIT=500000
GAS_PRICE=1                    # in Gwei
BLOCKCHAIN_TIMEOUT=30000       # in ms
MAX_RETRIES=3
RETRY_DELAY=1000              # in ms
```

**Configuration Validation:**

```javascript
try {
  const config = getBlockchainConfig();
  // ✓ All parameters validated
  // ✓ Secure auth token hiding in logs
  // ✓ Network connection tested
} catch (error) {
  if (error instanceof ConfigurationError) {
    // Handle config issues before starting server
  }
}
```

## Enhanced Logging

### Logger Levels

Located in `backend/utils/logger.js`:

```javascript
const logger = getLogger();

logger.error('Operation failed', error, { did: 'did:ethr:0x...' });
logger.warn('Retry attempt failed', { attempt: 2 });
logger.info('DID registered successfully', { transactionHash: '0x...' });
logger.debug('Calling contract function', { args: [...] });
logger.trace('Detailed execution trace', { data: {...} });
```

**Log Outputs:**
- Console: Color-coded, formatted messages
- File: JSON-structured logs (optional via `LOG_TO_FILE=true`)
- Automatic rotation when files exceed 10MB
- Combined and level-specific log files

### Sensitive Data Protection

```javascript
// RPC URLs with auth tokens are masked
logger.info('Config loaded', { 
  rpcUrl: 'http://localhost:8545' // masked in logs
});

// Private keys are never logged
logger.info('Signer created', { 
  address: '0x...' // address logged, not key
});
```

## API Error Responses

### Standardized Response Format

**Success Response:**
```json
{
  "success": true,
  "data": {
    "did": "did:ethr:0x...",
    "transactionHash": "0x...",
    "blockNumber": 12345
  },
  "message": "DID registered successfully"
}
```

**Error Response:**
```json
{
  "success": false,
  "error": "Invalid DID format",
  "code": "VALIDATION_ERROR",
  "details": "Expected format: did:method:identifier (development mode only)"
}
```

### HTTP Status Codes

| Code | Error Type | Meaning |
|------|-----------|---------|
| 400 | ValidationError | Invalid input parameters |
| 500 | ContractError | Smart contract operation failed |
| 503 | NetworkError | RPC/network issue, retry later |
| 504 | TimeoutError | Operation took too long |

## Gas Estimation & Optimization

### Automatic Gas Estimation

```javascript
try {
  const estimatedGas = await contract.registerDID.estimateGas(did, publicKey);
  const gasLimit = (estimatedGas * BigInt(110)) / BigInt(100); // +10% buffer
  
  const tx = await contract.registerDID(did, publicKey, { gasLimit });
} catch (error) {
  // Fallback to default if estimation fails
  const gasLimit = BigInt(500000);
  const tx = await contract.registerDID(did, publicKey, { gasLimit });
}
```

**Strategy:**
1. Estimate gas for the transaction
2. Add 10% buffer for safety
3. Use fallback default if estimation fails
4. Log estimation results for monitoring

## Transaction Confirmation

### Robust Confirmation Handling

```javascript
// Wait for confirmation with timeout protection
const receipt = await Promise.race([
  tx.wait(),
  new Promise((_, reject) =>
    setTimeout(() => reject(new TimeoutError(
      'Transaction confirmation timed out',
      'registerDID confirmation'
    )), this.timeout * 2)  // Double timeout for confirmation
  )
]);

if (!receipt) {
  throw new TransactionError('Transaction failed - no receipt', tx.hash);
}

// Log detailed transaction info
logger.info('Transaction confirmed', {
  transactionHash: tx.hash,
  blockNumber: receipt.blockNumber,
  gasUsed: receipt.gasUsed.toString(),
  status: receipt.status ? 'success' : 'failed'
});
```

## Best Practices

### 1. **Input Validation First**
```javascript
// ✓ Always validate inputs before operations
validateDIDFormat(did);
validatePublicKey(publicKey);
```

### 2. **Clear Error Messages**
```javascript
// ✓ Specific errors
throw new ValidationError('Public key must be exactly 32 bytes');

// ✗ Vague errors
throw new Error('Invalid key');
```

### 3. **Logging at Appropriate Levels**
```javascript
logger.info('High-level operation completed');        // Operation milestones
logger.debug('Function parameters and results');      // Detailed execution
logger.error('Failures that need attention');         // Errors only
```

### 4. **Configuration Over Hardcoding**
```javascript
// ✓ Configuration-driven
const timeout = config.timeout || 30000;
const maxRetries = config.maxRetries || 3;

// ✗ Hardcoded values
const timeout = 30000;
const maxRetries = 3;
```

### 5. **Graceful Degradation**
```javascript
// ✓ Fallback strategies
try {
  gasLimit = await estimateGas();
} catch (error) {
  gasLimit = DEFAULT_GAS_LIMIT; // Fallback
}

// Still proceed with operation
const tx = await contract.call({ gasLimit });
```

### 6. **Environment-Aware Error Details**
```javascript
// ✓ Production: Generic error messages
if (process.env.NODE_ENV === 'production') {
  res.json({ error: 'Operation failed' });
}

// Development: Detailed error info
else {
  res.json({ error: error.message, stack: error.stack });
}
```

## Monitoring & Alerts

### Key Metrics to Monitor

1. **Transaction Success Rate**
   ```javascript
   // Successful transactions / Total transactions
   metrics.transactionSuccessRate = (success / total) * 100;
   ```

2. **Average Confirmation Time**
   ```javascript
   // Time from submission to confirmation
   metrics.avgConfirmationTime = sum(confirmationTimes) / count;
   ```

3. **Retry Attempts**
   ```javascript
   // Track retry frequency for network issues
   metrics.retryRate = totalRetries / totalOperations;
   ```

4. **Gas Usage Patterns**
   ```javascript
   // Monitor for unusual gas consumption
   metrics.avgGasUsed = sum(gasUsed) / count;
   ```

### Alert Thresholds

- **Transaction Success Rate** < 95% → Investigate
- **Avg Confirmation Time** > 2x baseline → Network issues
- **Retry Rate** > 20% → Persistent network problems
- **Timeout Rate** > 5% → Increase timeout or investigate RPC

## Deployment Checklist

- [ ] All environment variables configured
- [ ] Private key stored securely (not in code)
- [ ] Contract address verified on correct network
- [ ] RPC endpoint tested and stable
- [ ] Logging enabled with file rotation
- [ ] Error monitoring configured
- [ ] Rate limiting enabled on API routes
- [ ] Timeout values appropriate for network
- [ ] Gas limits validated for contract operations
- [ ] Retry logic tested with network failures

## Troubleshooting

### Common Issues

**"BLOCKCHAIN_RPC_URL not configured"**
- Ensure `BLOCKCHAIN_RPC_URL` environment variable is set
- Check RPC URL format and accessibility

**"Transaction confirmation timed out"**
- Increase `BLOCKCHAIN_TIMEOUT` environment variable
- Check network conditions and RPC stability

**"Gas estimation failed, using default"**
- Normal behavior, fallback activated
- Monitor actual gas usage vs estimate

**"Operation failed after 3 attempts"**
- Check network connectivity
- Verify RPC endpoint stability
- Increase `MAX_RETRIES` if needed (with caution)

---

For production deployment, ensure all configurations are validated and monitoring is in place before going live.