# Quick Start Guide - DID Project

## 🚀 Launch the Complete System in 3 Steps

### Step 1: Start Backend Server
```bash
cd backend
npm install  # First time only
npm start
```
✓ Backend runs on **http://localhost:3000**

### Step 2: Start Frontend Development Server
```bash
cd frontend
npm install  # First time only
npm run dev
```
✓ Frontend runs on **http://localhost:5173**

### Step 3: Open in Browser
Navigate to: **http://localhost:5173**

---

## 📋 System Workflow

### 1️⃣ **Create Your Digital Identity**
- Go to: **Register Identity** page
- Click "Generate DID" button
- Your DID will be generated and registered on blockchain
- Keys stored securely in local storage

### 2️⃣ **Issue a Credential**
- Go to: **Upload Credential** page
- Fill in credential details:
  - **Title**: Name of the credential
  - **Type**: Type of credential (e.g., Diploma, License)
  - **Issuer**: Organization issuing the credential
  - **Recipient DID**: (Optional) Who this credential is for
  - **Issue Date** & **Expiry Date**: Validity period
  - **Description**: Additional details

- Choose storage:
  - ☑️ Store on IPFS: For decentralized storage
  - ☑️ Upload File: Attach supporting documents

- Click "Submit Credential"

### 3️⃣ **Verify a Credential**
- Go to: **Verify Identity** page
- Enter:
  - Credential ID (from step 2) OR
  - DID to verify
- Click "Verify Now"

**Results show:**
- ✅ Credential Authenticity
- ✅ Issuer Validity  
- ✅ Blockchain Confirmation
- ✅ Expiration Status

---

## 🔍 What's Happening Behind the Scenes

```
User Action          Frontend               Backend              Blockchain/IPFS
─────────────────────────────────────────────────────────────────────────────

1. Generate DID   Browser generates    Registers on        Smart Contract
                  ECDSA keys          blockchain          stores DID + key

2. Issue Credential Signs with       Stores metadata     IPFS stores
                    private key      + Triggers IPFS    credential file
                                     upload

3. Verify         Calls API          Checks signature    Verifies on-chain
                                     + IPFS + Chain
```

---

## 📡 API Endpoints Quick Reference

| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | `/api/register-did-blockchain` | Register DID on blockchain |
| POST | `/api/verify-did-blockchain` | Verify DID exists |
| POST | `/api/issue-credential-ipfs` | Issue & store credential |
| POST | `/api/verify-credential` | Verify credential validity |
| GET | `/api/credential-ipfs/:hash` | Retrieve from IPFS |
| GET | `/api/health` | Check system health |

---

## 🛠️ Troubleshooting

### ❌ Backend won't start
```bash
# Check Node version
node --version  # Should be v18+

# Reinstall dependencies
rm -rf node_modules package-lock.json
npm install

# Try again
npm start
```

### ❌ Frontend can't connect to backend
```bash
# 1. Make sure backend is running on port 3000
# 2. Check frontend/.env has correct API URL
# 3. Restart frontend dev server
npm run dev
```

### ❌ Credential upload fails
- ✓ Check file size (max 10MB)
- ✓ Verify file format (JSON, PDF, images, text)
- ✓ Check backend logs for detailed error

### ❌ Blockchain operations timeout
- ✓ Check network connectivity
- ✓ Verify blockchain RPC URL in `.env`
- ✓ Ensure account has gas/funds

---

## 💾 Local Storage Structure

Your data is stored in browser's localStorage:

```javascript
// Access in browser console:
localStorage.getItem('userDID')         // Your DID
localStorage.getItem('userPublicKey')   // Your public key  
localStorage.getItem('userPrivateKey')  // Your private key ⚠️ KEEP SAFE
localStorage.getItem('userCredentials') // Your credentials
```

⚠️ **Security Note**: In production, use encrypted vaults instead of localStorage.

---

## 🔐 Key Concepts

### **DID (Decentralized Identifier)**
- Format: `did:key:z...`
- Globally unique identifier for your identity
- Based on ECDSA P-256 cryptography
- Registered immutably on blockchain

### **Verifiable Credential**
- Signed document proving claims
- Verified using issuer's public key
- Can store metadata on blockchain
- File stored on IPFS for permanence

### **Digital Signature**
- Proves credential hasn't been tampered with
- Uses private key to sign, public key to verify
- Cryptographically secure

---

## 📚 Example Workflow

### Create DID
```
User clicks "Generate DID"
    ↓
Browser generates ECDSA key pair
    ↓
Creates DID:key format
    ↓
Frontend sends to backend
    ↓
Backend registers on blockchain
    ↓
DID stored in localStorage
    ↓
✅ Ready to issue credentials
```

### Issue Credential
```
User fills credential form
    ↓
Clicks "Submit"
    ↓
Frontend signs with private key
    ↓
Backend receives signed credential
    ↓
Optionally uploads to IPFS
    ↓
Stores IPFS hash on blockchain
    ↓
✅ Credential issued & stored
```

### Verify Credential
```
User enters credential ID
    ↓
Frontend sends to backend
    ↓
Backend retrieves credential
    ↓
Verifies signature with public key
    ↓
Checks blockchain registration
    ↓
Retrieves file from IPFS if needed
    ↓
Shows verification results
    ↓
✅ Verified or ❌ Invalid
```

---

## 🎯 Next Steps

1. ✅ Generate your DID
2. ✅ Create a test credential
3. ✅ Verify the credential
4. ✅ Check the integration guide for advanced features
5. ✅ Deploy to testnet or mainnet

---

## 📞 Quick Help

| Question | Answer |
|----------|--------|
| Where is my DID? | Check browser console or `localStorage.getItem('userDID')` |
| Can I export my keys? | Yes, download from Settings (implement in future) |
| Is my data safe? | Yes, keys are cryptographically secured |
| Can I share credentials? | Yes, share IPFS hash or use QR code |
| How do I verify someone's credential? | Enter their DID or credential ID in Verify page |

---

**🎉 You're all set! Start creating decentralized identities now!**