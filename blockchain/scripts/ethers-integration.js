const { ethers } = require("ethers");

// Load compiled contract artifacts
const DIDRegistryArtifact = require("../artifacts/contracts/DIDRegistry.sol/DIDRegistry.json");
const DIDRegistryABI = DIDRegistryArtifact.abi;
const DIDRegistryBytecode = DIDRegistryArtifact.bytecode;

// Production-ready configuration
const CONFIG = {
  // Network configuration
  NETWORK_URL: process.env.NETWORK_URL || "http://127.0.0.1:8545",
  CHAIN_ID: parseInt(process.env.CHAIN_ID || "31337"), // Hardhat default

  // Contract deployment settings
  GAS_MULTIPLIER: 1.2, // 20% buffer for gas estimation
  CONFIRMATIONS: parseInt(process.env.CONFIRMATIONS || "1"),

  // Retry configuration
  MAX_RETRIES: 3,
  RETRY_DELAY: 1000, // ms

  // Timeout settings
  CONNECTION_TIMEOUT: 30000, // 30 seconds
  TRANSACTION_TIMEOUT: 120000, // 2 minutes
};

// Utility function for retrying operations
async function withRetry(operation, maxRetries = CONFIG.MAX_RETRIES, delay = CONFIG.RETRY_DELAY) {
  let lastError;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      console.warn(`⚠️  Attempt ${attempt}/${maxRetries} failed: ${error.message}`);

      if (attempt < maxRetries) {
        console.log(`⏳ Retrying in ${delay}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay));
        delay *= 2; // Exponential backoff
      }
    }
  }

  throw new Error(`Operation failed after ${maxRetries} attempts. Last error: ${lastError.message}`);
}

// Production-ready provider setup with connection validation
async function setupProvider() {
  console.log("🔗 Setting up blockchain connection...");

  const provider = new ethers.JsonRpcProvider(CONFIG.NETWORK_URL, undefined, {
    timeout: CONFIG.CONNECTION_TIMEOUT,
  });

  // Validate connection
  try {
    const network = await provider.getNetwork();
    console.log(`✅ Connected to network: ${network.name} (Chain ID: ${network.chainId})`);

    if (network.chainId !== CONFIG.CHAIN_ID) {
      throw new Error(`Chain ID mismatch. Expected ${CONFIG.CHAIN_ID}, got ${network.chainId}`);
    }

    return provider;
  } catch (error) {
    throw new Error(`Failed to connect to blockchain network: ${error.message}`);
  }
}

async function main() {
  console.log("🚀 DID Registry Ethers.js Integration Demo (Production-Ready)\n");

  let provider, signer, didRegistry;

  try {
    // 1. Setup ethers provider and signer with retry logic
    console.log("1️⃣ Setting up ethers provider and signer...");

    provider = await withRetry(setupProvider);

    // Get signer with validation
    signer = await withRetry(async () => {
      const signer = await provider.getSigner();
      const address = await signer.getAddress();
      const balance = await provider.getBalance(address);

      console.log(`✅ Using signer: ${address}`);
      console.log(`✅ Signer balance: ${ethers.formatEther(balance)} ETH`);

      if (balance === 0n) {
        throw new Error("Signer has no ETH balance. Please fund the account.");
      }

      return signer;
    });

    // 2. Deploy the DID Registry contract with error handling
    console.log("\n2️⃣ Deploying DID Registry contract...");

    didRegistry = await withRetry(async () => {
      const factory = new ethers.ContractFactory(
        DIDRegistryABI,
        DIDRegistryBytecode,
        signer
      );

      const contract = await factory.deploy();
      console.log(`⏳ Deploying contract... Transaction: ${contract.deploymentTransaction().hash}`);

      // Wait for deployment with timeout
      await Promise.race([
        contract.waitForDeployment(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Deployment timeout")), CONFIG.TRANSACTION_TIMEOUT)
        )
      ]);

      const address = await contract.getAddress();
      console.log(`✅ DID Registry contract deployed at: ${address}`);
      return contract;
    });

    // 3. Register a DID with comprehensive error handling
    console.log("\n3️⃣ Registering a DID...");

    await withRetry(async () => {
      const signerAddress = await signer.getAddress();
      const sampleDID = `did:ethr:${signerAddress.toLowerCase()}`;

      // Generate a proper public key (in production, this would come from crypto operations)
      const samplePublicKey = ethers.zeroPadValue(
        ethers.keccak256(ethers.toUtf8Bytes(`public-key-${Date.now()}`)),
        32
      );

      console.log(`📝 Registering DID: ${sampleDID}`);
      console.log(`🔑 Public Key: ${samplePublicKey}`);

      // Estimate gas with error handling
      let estimatedGas;
      try {
        estimatedGas = await didRegistry.registerDID.estimateGas(sampleDID, samplePublicKey);
        console.log(`⛽ Estimated gas: ${estimatedGas.toString()}`);
      } catch (estimateError) {
        console.warn(`⚠️  Gas estimation failed: ${estimateError.message}`);
        console.log(`⛽ Using default gas limit: 500000`);
        estimatedGas = 500000n;
      }

      // Register the DID with gas buffer and timeout
      const gasLimit = (estimatedGas * BigInt(Math.floor(CONFIG.GAS_MULTIPLIER * 100))) / 100n;

      const registerTx = await didRegistry.registerDID(sampleDID, samplePublicKey, {
        gasLimit,
        timeout: CONFIG.TRANSACTION_TIMEOUT
      });

      console.log(`⏳ Transaction submitted: ${registerTx.hash}`);

      // Wait for confirmation with specified number of confirmations
      const registerReceipt = await registerTx.wait(CONFIG.CONFIRMATIONS);
      console.log(`✅ DID registered! Gas used: ${registerReceipt.gasUsed}`);
      console.log(`📊 Block number: ${registerReceipt.blockNumber}`);

      return registerReceipt;
    });

    // 4. Fetch DID data with error handling
    console.log("\n4️⃣ Fetching DID data...");

    await withRetry(async () => {
      const signerAddress = await signer.getAddress();
      const sampleDID = `did:ethr:${signerAddress.toLowerCase()}`;

      // Verify DID exists
      const isValid = await didRegistry.verifyDID(sampleDID);
      console.log(`🔍 DID Verification: ${isValid ? '✅ Valid' : '❌ Invalid'}`);

      if (isValid) {
        // Get public key
        const publicKey = await didRegistry.getPublicKey(sampleDID);
        console.log(`🔑 Public Key: ${publicKey}`);

        // Get owner address
        const owner = await didRegistry.getOwner(sampleDID);
        console.log(`👤 Owner Address: ${owner}`);

        // Get complete DID document
        const didDocument = await didRegistry.getDIDDocument(sampleDID);
        console.log(`📄 DID Document:`);
        console.log(`   Owner: ${didDocument[0]}`);
        console.log(`   Created: ${new Date(Number(didDocument[1]) * 1000).toISOString()}`);
        console.log(`   Updated: ${new Date(Number(didDocument[2]) * 1000).toISOString()}`);
        console.log(`   Active: ${didDocument[3]}`);
        console.log(`   DID Hash: ${didDocument[4]}`);
        console.log(`   Public Key: ${didDocument[5]}`);
      } else {
        console.log(`⚠️  DID not found or invalid`);
      }

      return true;
    });

    console.log("\n🎉 All operations completed successfully!");
    console.log("\n📋 Summary:");
    console.log("- ✅ Contract deployed");
    console.log("- ✅ DID registered");
    console.log("- ✅ Data retrieved successfully");

  } catch (error) {
    console.error(`\n❌ Integration test failed: ${error.message}`);

    // Provide helpful debugging information
    if (error.code === 'NETWORK_ERROR') {
      console.error("💡 Suggestion: Check if Hardhat network is running (npx hardhat node)");
    } else if (error.code === 'INSUFFICIENT_FUNDS') {
      console.error("💡 Suggestion: Fund the signer account with ETH");
    } else if (error.code === 'CALL_EXCEPTION') {
      console.error("💡 Suggestion: Check contract logic and input parameters");
    }

    throw error;
  }
}

// Graceful error handling and cleanup
process.on('SIGINT', () => {
  console.log('\n⚠️  Received SIGINT, shutting down gracefully...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n⚠️  Received SIGTERM, shutting down gracefully...');
  process.exit(0);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

process.on('uncaughtException', (error) => {
  console.error('❌ Uncaught Exception:', error);
  process.exit(1);
});

// Run the integration test
if (require.main === module) {
  main()
    .then(() => {
      console.log('\n🏁 Integration test completed successfully!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n💥 Integration test failed:', error.message);
      console.error('\n🔍 Full error details:', error);
      process.exit(1);
    });
}

module.exports = { main, CONFIG, withRetry, setupProvider };