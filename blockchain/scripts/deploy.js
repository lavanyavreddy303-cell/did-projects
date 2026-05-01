const { ethers } = require("hardhat");

async function main() {
  console.log("Deploying DID Registry contract...");

  const DIDRegistry = await ethers.getContractFactory("DIDRegistry");
  const didRegistry = await DIDRegistry.deploy();

  await didRegistry.waitForDeployment();

  console.log("DIDRegistry deployed to:", await didRegistry.getAddress());
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});