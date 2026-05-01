const express = require('express');
const cors = require('cors');
const path = require('path');

// In-memory storage to replace Redis
const storage = {
  dids: new Map(), // Store DIDs
  credentials: new Map(), // Store credentials
  verifications: new Map() // Store verification results
};

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(cors());

// Simple DID generation function
function generateDID() {
  const id = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
  return `did:key:${id}`;
}

// API Routes

// POST /api/create-did
app.post('/api/create-did', (req, res) => {
  try {
    const { method = 'key' } = req.body || {};

    const did = generateDID();
    const didData = {
      did,
      method,
      publicKey: `ed25519-public-key-${Math.random().toString(36).substring(2, 15)}`,
      privateKey: `ed25519-private-key-${Math.random().toString(36).substring(2, 15)}`,
      createdAt: new Date().toISOString()
    };

    // Store in memory
    storage.dids.set(did, didData);

    res.status(201).json({
      did: didData.did,
      method: didData.method,
      publicKey: didData.publicKey,
      privateKey: didData.privateKey,
      createdAt: didData.createdAt
    });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to create DID',
      details: error.message
    });
  }
});

// POST /api/issue-credential
app.post('/api/issue-credential', (req, res) => {
  try {
    const { type, issuer, recipientDID, credential } = req.body;

    if (!type || !issuer || !recipientDID || !credential) {
      return res.status(400).json({
        error: 'type, issuer, recipientDID, and credential are required'
      });
    }

    const credentialId = `cred-${Math.random().toString(36).substring(2, 15)}`;
    const credentialData = {
      id: credentialId,
      type,
      issuer,
      recipientDID,
      credential,
      issuanceDate: new Date().toISOString(),
      proof: {
        type: 'Ed25519Signature2020',
        created: new Date().toISOString(),
        proofPurpose: 'assertionMethod',
        verificationMethod: recipientDID,
        signatureValue: `signature-${Math.random().toString(36).substring(2, 15)}`
      }
    };

    // Store in memory
    storage.credentials.set(credentialId, credentialData);

    res.status(201).json({
      message: 'Credential issued successfully',
      credential: credentialData
    });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to issue credential',
      details: error.message
    });
  }
});

// POST /api/verify-credential
app.post('/api/verify-credential', (req, res) => {
  try {
    const { credential, publicKey } = req.body;

    if (!credential) {
      return res.status(400).json({
        error: 'Credential is required'
      });
    }

    // Simple verification logic - check if credential exists in storage
    let isValid = false;
    let foundCredential = null;

    // Check if it's a credential object with ID
    if (credential.id) {
      foundCredential = storage.credentials.get(credential.id);
      isValid = foundCredential !== undefined;
    } else {
      // Check if any stored credential matches the provided data
      for (const [id, storedCred] of storage.credentials) {
        if (JSON.stringify(storedCred.credential) === JSON.stringify(credential)) {
          foundCredential = storedCred;
          isValid = true;
          break;
        }
      }
    }

    // Additional validation
    if (isValid && foundCredential) {
      // Check if DID exists
      const didExists = storage.dids.has(foundCredential.recipientDID);
      if (!didExists) {
        isValid = false;
      }
    }

    res.status(200).json({
      valid: isValid,
      credential: foundCredential,
      verifiedAt: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to verify credential',
      details: error.message
    });
  }
});

// Serve the frontend HTML
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/dist/index.html'));
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    storage: {
      dids: storage.dids.size,
      credentials: storage.credentials.size,
      verifications: storage.verifications.size
    }
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 DID Backend server running on http://localhost:${PORT}`);
  console.log(`📊 In-memory storage initialized`);
  console.log(`🔗 Frontend served at http://localhost:${PORT}`);
});

module.exports = app;