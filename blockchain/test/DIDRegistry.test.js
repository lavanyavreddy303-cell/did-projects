const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("DIDRegistry", function () {
  let didRegistry;
  let owner, addr1, addr2;
  let sampleDID;
  let samplePublicKey;

  beforeEach(async function () {
    const DIDRegistry = await ethers.getContractFactory("DIDRegistry");
    didRegistry = await DIDRegistry.deploy();
    await didRegistry.waitForDeployment();

    [owner, addr1, addr2] = await ethers.getSigners();
    sampleDID = "did:ethr:0x742d35Cc6634C0532925a3b844Bc454e4438f44e";
    // Convert hex string to bytes32
    samplePublicKey = ethers.zeroPadValue("0xa665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3", 32);
  });

  describe("Emergency Controls", function () {
    it("Should allow admin to pause and unpause", async function () {
      await didRegistry.pause();
      expect(await didRegistry.paused()).to.equal(true);

      await didRegistry.unpause();
      expect(await didRegistry.paused()).to.equal(false);
    });

    it("Should not allow non-admin to pause", async function () {
      await expect(didRegistry.connect(addr1).pause()).to.be.revertedWith("Only admin");
    });

    it("Should prevent operations when paused", async function () {
      await didRegistry.pause();
      await expect(didRegistry.registerDID(sampleDID, samplePublicKey)).to.be.revertedWith("Contract paused");
    });
  });

  describe("DID Registration", function () {
    it("Should register a DID with public key", async function () {
      const didHash = ethers.keccak256(ethers.toUtf8Bytes(sampleDID));
      await expect(didRegistry.registerDID(sampleDID, samplePublicKey))
        .to.emit(didRegistry, "DIDRegistered")
        .withArgs(owner.address, didHash);

      const didDocument = await didRegistry.getDIDDocument(sampleDID);
      expect(didDocument.owner).to.equal(owner.address);
      expect(didDocument.publicKey).to.equal(samplePublicKey);
      expect(didDocument.isActive).to.equal(true);
    });

    it("Should not allow registering empty DID", async function () {
      await expect(didRegistry.registerDID("", samplePublicKey)).to.be.revertedWithCustomError(didRegistry, "InvalidDID");
    });

    it("Should not allow registering with zero public key", async function () {
      const zeroKey = ethers.zeroPadValue("0x", 32);
      await expect(didRegistry.registerDID(sampleDID, zeroKey)).to.be.revertedWithCustomError(didRegistry, "InvalidPublicKey");
    });

    it("Should not allow registering duplicate DID", async function () {
      await didRegistry.registerDID(sampleDID, samplePublicKey);
      await expect(didRegistry.registerDID(sampleDID, samplePublicKey)).to.be.revertedWithCustomError(didRegistry, "DIDAlreadyExists");
    });

    it("Should not allow one address to register multiple DIDs", async function () {
      await didRegistry.registerDID(sampleDID, samplePublicKey);
      const anotherDID = "did:ethr:0x742d35Cc6634C0532925a3b844Bc454e4438f44f";
      await expect(didRegistry.registerDID(anotherDID, samplePublicKey)).to.be.revertedWithCustomError(didRegistry, "AddressAlreadyHasDID");
    });
  });

  describe("Public Key Management", function () {
    beforeEach(async function () {
      await didRegistry.registerDID(sampleDID, samplePublicKey);
    });

    it("Should update public key", async function () {
      const newPublicKey = ethers.zeroPadValue("0xb665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae4", 32);
      const didHash = ethers.keccak256(ethers.toUtf8Bytes(sampleDID));

      await expect(didRegistry.updatePublicKey(sampleDID, newPublicKey))
        .to.emit(didRegistry, "DIDUpdated")
        .withArgs(owner.address, didHash);

      expect(await didRegistry.getPublicKey(sampleDID)).to.equal(newPublicKey);
    });

    it("Should not allow non-owner to update public key", async function () {
      const newPublicKey = ethers.zeroPadValue("0xb665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae4", 32);
      await expect(didRegistry.connect(addr1).updatePublicKey(sampleDID, newPublicKey)).to.be.revertedWithCustomError(didRegistry, "NotDIDOwner");
    });

    it("Should not allow updating public key for non-existent DID", async function () {
      const nonExistentDID = "did:ethr:0x999";
      const newPublicKey = ethers.zeroPadValue("0xb665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae4", 32);
      await expect(didRegistry.updatePublicKey(nonExistentDID, newPublicKey)).to.be.revertedWithCustomError(didRegistry, "DIDDoesNotExist");
    });
  });

  describe("DID Verification", function () {
    it("Should verify existing active DID", async function () {
      await didRegistry.registerDID(sampleDID, samplePublicKey);
      expect(await didRegistry.verifyDID(sampleDID)).to.equal(true);
    });

    it("Should not verify non-existent DID", async function () {
      expect(await didRegistry.verifyDID("did:ethr:0x999")).to.equal(false);
    });

    it("Should not verify deactivated DID", async function () {
      await didRegistry.registerDID(sampleDID, samplePublicKey);
      await didRegistry.deactivateDID(sampleDID);
      expect(await didRegistry.verifyDID(sampleDID)).to.equal(false);
    });

    it("Should emit verification event", async function () {
      await didRegistry.registerDID(sampleDID, samplePublicKey);
      const didHash = ethers.keccak256(ethers.toUtf8Bytes(sampleDID));
      await expect(didRegistry.verifyDIDWithEvent(sampleDID))
        .to.emit(didRegistry, "DIDVerified")
        .withArgs(didHash, owner.address, true);
    });

    it("Should batch verify multiple DIDs", async function () {
      const did1 = "did:ethr:0x111";
      const did2 = "did:ethr:0x222";
      const pubKey1 = ethers.zeroPadValue("0xa665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3", 32);
      const pubKey2 = ethers.zeroPadValue("0xb665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae4", 32);

      await didRegistry.registerDID(did1, pubKey1);
      await didRegistry.registerDID(did2, pubKey2);

      const results = await didRegistry.batchVerifyDID([did1, did2, "nonexistent"]);
      expect(results[0]).to.equal(true);
      expect(results[1]).to.equal(true);
      expect(results[2]).to.equal(false);
    });
  });

  describe("DID Deactivation", function () {
    beforeEach(async function () {
      await didRegistry.registerDID(sampleDID, samplePublicKey);
    });

    it("Should deactivate DID", async function () {
      const didHash = ethers.keccak256(ethers.toUtf8Bytes(sampleDID));
      await expect(didRegistry.deactivateDID(sampleDID))
        .to.emit(didRegistry, "DIDDeactivated")
        .withArgs(owner.address, didHash);

      const didDocument = await didRegistry.getDIDDocument(sampleDID);
      expect(didDocument.isActive).to.equal(false);
    });

    it("Should not allow non-owner to deactivate DID", async function () {
      await expect(didRegistry.connect(addr1).deactivateDID(sampleDID)).to.be.revertedWithCustomError(didRegistry, "NotDIDOwner");
    });
  });

  describe("Data Retrieval", function () {
    beforeEach(async function () {
      await didRegistry.registerDID(sampleDID, samplePublicKey);
    });

    it("Should get public key", async function () {
      expect(await didRegistry.getPublicKey(sampleDID)).to.equal(samplePublicKey);
    });

    it("Should get owner address", async function () {
      expect(await didRegistry.getOwner(sampleDID)).to.equal(owner.address);
    });

    it("Should get complete DID document", async function () {
      const didDocument = await didRegistry.getDIDDocument(sampleDID);
      expect(didDocument.owner).to.equal(owner.address);
      expect(didDocument.publicKey).to.equal(samplePublicKey);
      expect(didDocument.isActive).to.equal(true);
    });

    it("Should get DID document by owner", async function () {
      const didDocument = await didRegistry.getDIDDocumentByOwner(owner.address);
      expect(didDocument.owner).to.equal(owner.address);
    });

    it("Should get DID string from hash", async function () {
      const didHash = ethers.keccak256(ethers.toUtf8Bytes(sampleDID));
      expect(await didRegistry.getDIDString(didHash)).to.equal(sampleDID);
    });

    it("Should not get data for non-existent DID", async function () {
      await expect(didRegistry.getPublicKey("did:ethr:0x999")).to.be.revertedWithCustomError(didRegistry, "DIDDoesNotExist");
    });
  });

  describe("Multiple Users", function () {
    it("Should handle multiple users with different DIDs", async function () {
      const did1 = "did:ethr:0x111";
      const did2 = "did:ethr:0x222";
      const pubKey1 = ethers.zeroPadValue("0xa665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3", 32);
      const pubKey2 = ethers.zeroPadValue("0xb665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae4", 32);

      await didRegistry.registerDID(did1, pubKey1);
      await didRegistry.connect(addr1).registerDID(did2, pubKey2);

      expect(await didRegistry.getOwner(did1)).to.equal(owner.address);
      expect(await didRegistry.getOwner(did2)).to.equal(addr1.address);
      expect(await didRegistry.getPublicKey(did1)).to.equal(pubKey1);
      expect(await didRegistry.getPublicKey(did2)).to.equal(pubKey2);
    });
  });

  describe("Admin Functions", function () {
    it("Should allow admin transfer", async function () {
      await didRegistry.transferAdmin(addr1.address);
      expect(await didRegistry.admin()).to.equal(addr1.address);

      // New admin can pause
      await didRegistry.connect(addr1).pause();
      expect(await didRegistry.paused()).to.equal(true);
    });

    it("Should not allow transfer to zero address", async function () {
      await expect(didRegistry.transferAdmin(ethers.ZeroAddress)).to.be.revertedWith("Invalid admin");
    });
  });
});