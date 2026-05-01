const { ethers } = require("hardhat");

async function main() {
  console.log("🚀 DID Registry Ethers.js Integration Demo\n");

  try {
    // Get signers
    const [deployer, user1, user2] = await ethers.getSigners();
    console.log(`✅ Using deployer account: ${deployer.address}`);
    console.log(`✅ Account balance: ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} ETH\n`);

    // 1. Deploy the DID Registry contract
    console.log("1️⃣ Deploying DID Registry contract...");

    const DIDRegistry = await ethers.getContractFactory("DIDRegistry");
    const didRegistry = await DIDRegistry.deploy();

    await didRegistry.waitForDeployment();
    const contractAddress = await didRegistry.getAddress();

    console.log(`✅ DID Registry deployed at: ${contractAddress}`);
    console.log(`⛽ Deployment gas used: ${(await didRegistry.deploymentTransaction().wait()).gasUsed}\n`);

    // 2. Register a DID for user1
    console.log("2️⃣ Registering DID for user1...");

    const user1DID = `did:ethr:${user1.address.toLowerCase()}`;
    const user1PublicKey = ethers.zeroPadValue(
      "0xa665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3",
      32
    );

    console.log(`👤 User1 Address: ${user1.address}`);
    console.log(`📝 DID: ${user1DID}`);
    console.log(`🔑 Public Key: ${user1PublicKey}`);

    const registerTx = await didRegistry.connect(user1).registerDID(user1DID, user1PublicKey);
    const registerReceipt = await registerTx.wait();

    console.log(`✅ DID registered! Transaction: ${registerTx.hash}`);
    console.log(`⛽ Gas used: ${registerReceipt.gasUsed}\n`);

    // 3. Register a DID for user2
    console.log("3️⃣ Registering DID for user2...");

    const user2DID = `did:ethr:${user2.address.toLowerCase()}`;
    const user2PublicKey = ethers.zeroPadValue(
      "0xb665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae4",
      32
    );

    console.log(`👤 User2 Address: ${user2.address}`);
    console.log(`📝 DID: ${user2DID}`);
    console.log(`🔑 Public Key: ${user2PublicKey}`);

    const registerTx2 = await didRegistry.connect(user2).registerDID(user2DID, user2PublicKey);
    const registerReceipt2 = await registerTx2.wait();

    console.log(`✅ DID registered! Transaction: ${registerTx2.hash}`);
    console.log(`⛽ Gas used: ${registerReceipt2.gasUsed}\n`);

    // 4. Fetch DID data for user1
    console.log("4️⃣ Fetching DID data for user1...");

    // Verify DID
    const isValid = await didRegistry.verifyDID(user1DID);
    console.log(`🔍 DID Verification: ${isValid ? '✅ Valid' : '❌ Invalid'}`);

    // Get public key
    const publicKey = await didRegistry.getPublicKey(user1DID);
    console.log(`🔑 Public Key: ${publicKey}`);
    console.log(`🔍 Public Key matches: ${publicKey === user1PublicKey ? '✅ Yes' : '❌ No'}`);

    // Get owner address
    const owner = await didRegistry.getOwner(user1DID);
    console.log(`👤 Owner Address: ${owner}`);
    console.log(`🔍 Owner matches user1: ${owner.toLowerCase() === user1.address.toLowerCase() ? '✅ Yes' : '❌ No'}`);

    // Get complete DID document
    const didDocument = await didRegistry.getDIDDocument(user1DID);
    console.log(`📄 Complete DID Document:`);
    console.log(`   - Owner: ${didDocument.owner}`);
    console.log(`   - Created At: ${new Date(Number(didDocument.createdAt) * 1000).toLocaleString()}`);
    console.log(`   - Updated At: ${new Date(Number(didDocument.updatedAt) * 1000).toLocaleString()}`);
    console.log(`   - Is Active: ${didDocument.isActive}`);
    console.log(`   - DID Hash: ${didDocument.didHash}`);
    console.log(`   - Public Key: ${didDocument.publicKey}`);

    // Get original DID string from hash
    const originalDID = await didRegistry.getDIDString(didDocument.didHash);
    console.log(`📝 Original DID String: ${originalDID}`);
    console.log(`🔍 DID matches: ${originalDID === user1DID ? '✅ Yes' : '❌ No'}\n`);

    // 5. Test batch verification
    console.log("5️⃣ Testing batch verification...");

    const didsToVerify = [user1DID, user2DID, "did:ethr:0xnonexistent"];
    console.log(`📊 Batch verifying ${didsToVerify.length} DIDs...`);

    const batchResults = await didRegistry.batchVerifyDID(didsToVerify);
    console.log("Batch verification results:");
    didsToVerify.forEach((did, index) => {
      console.log(`   ${did}: ${batchResults[index] ? '✅ Valid' : '❌ Invalid'}`);
    });

    console.log();

    // 6. Demonstrate DID update
    console.log("6️⃣ Updating public key for user1...");

    const newPublicKey = ethers.zeroPadValue(
      "0xc665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae5",
      32
    );

    const updateTx = await didRegistry.connect(user1).updatePublicKey(user1DID, newPublicKey);
    const updateReceipt = await updateTx.wait();

    console.log(`✅ Public key updated! Transaction: ${updateTx.hash}`);
    console.log(`⛽ Gas used: ${updateReceipt.gasUsed}`);

    // Verify the update
    const updatedKey = await didRegistry.getPublicKey(user1DID);
    console.log(`🔑 New Public Key: ${updatedKey}`);
    console.log(`🔍 Key updated correctly: ${updatedKey === newPublicKey ? '✅ Yes' : '❌ No'}\n`);

    // 7. Demonstrate emergency controls
    console.log("7️⃣ Testing emergency controls...");

    // Pause contract
    const pauseTx = await didRegistry.pause();
    await pauseTx.wait();
    console.log("⏸️ Contract paused");

    // Try to register DID while paused (should fail)
    try {
      await didRegistry.connect(user1).registerDID("did:ethr:0xpaused", newPublicKey);
      console.log("❌ Should have failed - contract is paused");
    } catch (error) {
      console.log("✅ Correctly prevented operation while paused");
    }

    // Unpause contract
    const unpauseTx = await didRegistry.unpause();
    await unpauseTx.wait();
    console.log("▶️ Contract unpaused\n");

    // 8. Event monitoring
    console.log("8️⃣ Event monitoring...");

    // Get past events
    const registeredEvents = await didRegistry.queryFilter("DIDRegistered");
    console.log(`📊 Total DID registrations: ${registeredEvents.length}`);

    registeredEvents.forEach((event, index) => {
      console.log(`   ${index + 1}. Owner: ${event.args.owner}, DID Hash: ${event.args.didHash}`);
    });

    console.log("\n🎯 Ethers.js Integration Complete!");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log("✅ Contract deployment with ethers.js");
    console.log("✅ DID registration with proper parameters");
    console.log("✅ DID data fetching and verification");
    console.log("✅ Batch operations demonstration");
    console.log("✅ Contract updates and emergency controls");
    console.log("✅ Event monitoring and querying");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

    console.log("📋 Contract Address:", contractAddress);
    console.log("💡 Use this address in your frontend to interact with the contract!");

  } catch (error) {
    console.error("❌ Error:", error.message);
    console.error("Stack:", error.stack);

    if (error.message.includes("network")) {
      console.log("\n💡 Make sure Hardhat node is running:");
      console.log("   npx hardhat node");
    }
  }
}

module.exports = { main };

// Run if called directly
if (require.main === module) {
  main().catch(console.error);
}