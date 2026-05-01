// Example usage of DIDRegistry and CredentialIssuer contracts
// This script demonstrates the key functionality

const { ethers } = require("hardhat");

async function main() {
  console.log("🚀 Demonstrating DID Registry and Credential Issuer\n");

  // Get signers
  const [deployer, user1, issuer] = await ethers.getSigners();

  // Deploy DIDRegistry
  console.log("📝 Deploying DIDRegistry...");
  const DIDRegistry = await ethers.getContractFactory("DIDRegistry");
  const didRegistry = await DIDRegistry.deploy();
  await didRegistry.waitForDeployment();
  console.log("✅ DIDRegistry deployed to:", await didRegistry.getAddress());

  // Deploy CredentialIssuer
  console.log("\n📝 Deploying CredentialIssuer...");
  const CredentialIssuer = await ethers.getContractFactory("CredentialIssuer");
  const credentialIssuer = await CredentialIssuer.deploy(await didRegistry.getAddress());
  await credentialIssuer.waitForDeployment();
  console.log("✅ CredentialIssuer deployed to:", await credentialIssuer.getAddress());

  // Register a DID for user1
  console.log("\n👤 Registering DID for user1...");
  const userDID = "did:ethr:" + user1.address.toLowerCase();
  const userPublicKey = ethers.zeroPadValue("0xa665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3", 32);

  await didRegistry.connect(user1).registerDID(userDID, userPublicKey);
  console.log("✅ DID registered:", userDID);

  // Register a DID for issuer
  console.log("\n🏢 Registering DID for issuer...");
  const issuerDID = "did:ethr:" + issuer.address.toLowerCase();
  const issuerPublicKey = ethers.zeroPadValue("0xb665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae4", 32);

  await didRegistry.connect(issuer).registerDID(issuerDID, issuerPublicKey);
  console.log("✅ DID registered:", issuerDID);

  // Authorize the issuer
  console.log("\n🔐 Authorizing issuer to create credentials...");
  await credentialIssuer.addAuthorizedIssuer(issuer.address);
  console.log("✅ Issuer authorized");

  // Verify DIDs
  console.log("\n🔍 Verifying DIDs...");
  const userDIDValid = await didRegistry.verifyDID(userDID);
  const issuerDIDValid = await didRegistry.verifyDID(issuerDID);
  console.log("User DID valid:", userDIDValid);
  console.log("Issuer DID valid:", issuerDIDValid);

  // Issue a credential
  console.log("\n📜 Issuing credential...");
  const credentialId = "cred-001";
  const expirationDate = Math.floor(Date.now() / 1000) + (365 * 24 * 60 * 60); // 1 year from now
  const credentialHash = ethers.zeroPadValue("0x" + "a".repeat(64), 32); // Mock hash as bytes32

  await credentialIssuer.connect(issuer).issueCredential(
    credentialId,
    userDID,
    issuerDID,
    "UniversityDegree",
    expirationDate,
    credentialHash
  );
  console.log("✅ Credential issued:", credentialId);

  // Verify the credential
  console.log("\n✅ Verifying credential...");
  const [isValid, credIssuer, subject, isExpired, isRevoked] = await credentialIssuer.verifyCredential(credentialId);
  console.log("Credential valid:", isValid);
  console.log("Issuer:", credIssuer);
  console.log("Subject:", subject);
  console.log("Expired:", isExpired);
  console.log("Revoked:", isRevoked);

  // Get DID document
  console.log("\n📄 Getting DID document for user...");
  const didDocument = await didRegistry.getDIDDocument(userDID);
  console.log("DID Hash:", didDocument.didHash);
  console.log("Public Key:", didDocument.publicKey);
  console.log("Owner:", didDocument.owner);
  console.log("Active:", didDocument.isActive);

  // Get original DID string
  console.log("\n📄 Getting original DID string...");
  const didHash = ethers.keccak256(ethers.toUtf8Bytes(userDID));
  const originalDID = await didRegistry.getDIDString(didHash);
  console.log("Original DID:", originalDID);

  // Test batch verification
  console.log("\n📊 Testing batch verification...");
  const batchResults = await didRegistry.batchVerifyDID([userDID, issuerDID, "nonexistent"]);
  console.log("Batch results:", batchResults);

  console.log("\n🎉 DID Registry demonstration complete!");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});