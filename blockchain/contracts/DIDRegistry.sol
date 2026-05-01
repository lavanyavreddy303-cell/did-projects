// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/// @title Decentralized Identity Registry
/// @notice A gas-optimized and secure DID registry contract
/// @dev Uses bytes32 for fixed-size data and optimized struct packing
contract DIDRegistry {
    // Custom errors for gas efficiency (cheaper than require strings)
    error DIDAlreadyExists();
    error DIDDoesNotExist();
    error DIDNotActive();
    error NotDIDOwner();
    error AddressAlreadyHasDID();
    error InvalidDID();
    error InvalidPublicKey();
    error NoDIDForAddress();

    // Emergency stop mechanism
    bool public paused;
    address public admin;

    // Optimized struct with better packing (bools and small types together)
    struct DIDDocument {
        address owner;
        uint40 createdAt;    // uint40 saves gas (sufficient for timestamps until 2040)
        uint40 updatedAt;    // uint40 saves gas
        bool isActive;
        bytes32 didHash;     // Hash of DID string for gas efficiency
        bytes32 publicKey;   // Fixed 32 bytes for Ed25519 public key
    }

    // Optimized mappings
    mapping(address => DIDDocument) public didDocuments;
    mapping(bytes32 => address) public didHashToAddress;  // Changed to bytes32
    mapping(bytes32 => string) public didHashToString;    // Store original DID strings

    // Events (optimized - removed expensive string emissions)
    event DIDRegistered(address indexed owner, bytes32 indexed didHash);
    event DIDUpdated(address indexed owner, bytes32 indexed didHash);
    event DIDDeactivated(address indexed owner, bytes32 indexed didHash);
    event DIDVerified(bytes32 indexed didHash, address indexed verifier, bool isValid);
    event EmergencyPaused(address indexed admin);
    event EmergencyUnpaused(address indexed admin);

    // Modifiers
    modifier onlyAdmin() {
        require(msg.sender == admin, "Only admin");
        _;
    }

    modifier whenNotPaused() {
        require(!paused, "Contract paused");
        _;
    }

    modifier onlyOwner(bytes32 _didHash) {
        if (didHashToAddress[_didHash] != msg.sender) revert NotDIDOwner();
        _;
    }

    modifier didNotExists(bytes32 _didHash) {
        if (didHashToAddress[_didHash] != address(0)) revert DIDAlreadyExists();
        _;
    }

    modifier didExistsAndActive(bytes32 _didHash) {
        if (didHashToAddress[_didHash] == address(0)) revert DIDDoesNotExist();
        if (!didDocuments[didHashToAddress[_didHash]].isActive) revert DIDNotActive();
        _;
    }

    constructor() {
        admin = msg.sender;
    }

    /// @notice Emergency pause for security
    function pause() external onlyAdmin {
        paused = true;
        emit EmergencyPaused(msg.sender);
    }

    /// @notice Unpause contract
    function unpause() external onlyAdmin {
        paused = false;
        emit EmergencyUnpaused(msg.sender);
    }

    /// @notice Transfer admin rights
    function transferAdmin(address newAdmin) external onlyAdmin {
        require(newAdmin != address(0), "Invalid admin");
        admin = newAdmin;
    }

    /**
     * @dev Register a new DID with public key
     * @param _did The DID string (e.g., "did:ethr:0x...")
     * @param _publicKey The Ed25519 public key as bytes32
     */
    function registerDID(string memory _did, bytes32 _publicKey)
        external
        whenNotPaused
        didNotExists(keccak256(bytes(_did)))
    {
        // Input validation
        if (bytes(_did).length == 0) revert InvalidDID();
        if (_publicKey == bytes32(0)) revert InvalidPublicKey();
        if (didDocuments[msg.sender].didHash != bytes32(0)) revert AddressAlreadyHasDID();

        bytes32 didHash = keccak256(bytes(_did));

        // Create optimized DID document
        DIDDocument memory newDID = DIDDocument({
            owner: msg.sender,
            createdAt: uint40(block.timestamp),
            updatedAt: uint40(block.timestamp),
            isActive: true,
            didHash: didHash,
            publicKey: _publicKey
        });

        // Single storage write operations
        didDocuments[msg.sender] = newDID;
        didHashToAddress[didHash] = msg.sender;
        didHashToString[didHash] = _did;

        emit DIDRegistered(msg.sender, didHash);
    }

    /**
     * @dev Update the public key for an existing DID
     * @param _did The DID to update
     * @param _newPublicKey The new Ed25519 public key as bytes32
     */
    function updatePublicKey(string memory _did, bytes32 _newPublicKey)
        external
        whenNotPaused
        onlyOwner(keccak256(bytes(_did)))
        didExistsAndActive(keccak256(bytes(_did)))
    {
        if (_newPublicKey == bytes32(0)) revert InvalidPublicKey();

        // Cache storage read
        DIDDocument storage doc = didDocuments[msg.sender];
        doc.publicKey = _newPublicKey;
        doc.updatedAt = uint40(block.timestamp);

        emit DIDUpdated(msg.sender, keccak256(bytes(_did)));
    }

    /**
     * @dev Deactivate a DID (soft delete)
     * @param _did The DID to deactivate
     */
    function deactivateDID(string memory _did)
        external
        whenNotPaused
        onlyOwner(keccak256(bytes(_did)))
        didExistsAndActive(keccak256(bytes(_did)))
    {
        // Cache storage read
        DIDDocument storage doc = didDocuments[msg.sender];
        doc.isActive = false;
        doc.updatedAt = uint40(block.timestamp);

        emit DIDDeactivated(msg.sender, keccak256(bytes(_did)));
    }

    /**
     * @dev Verify if a DID exists and is active
     * @param _did The DID to verify
     * @return bool True if DID exists and is active
     */
    function verifyDID(string memory _did) external view returns (bool) {
        bytes32 didHash = keccak256(bytes(_did));
        address owner = didHashToAddress[didHash];
        if (owner == address(0)) return false;
        return didDocuments[owner].isActive;
    }

    /**
     * @dev Get the public key for a DID
     * @param _did The DID to query
     * @return bytes32 The public key
     */
    function getPublicKey(string memory _did)
        external
        view
        didExistsAndActive(keccak256(bytes(_did)))
        returns (bytes32)
    {
        address owner = didHashToAddress[keccak256(bytes(_did))];
        return didDocuments[owner].publicKey;
    }

    /**
     * @dev Get the owner address for a DID
     * @param _did The DID to query
     * @return address The owner address
     */
    function getOwner(string memory _did)
        external
        view
        didExistsAndActive(keccak256(bytes(_did)))
        returns (address)
    {
        return didHashToAddress[keccak256(bytes(_did))];
    }

    /**
     * @dev Get complete DID document
     * @param _did The DID to query
     * @return DIDDocument The complete DID document
     */
    function getDIDDocument(string memory _did)
        external
        view
        didExistsAndActive(keccak256(bytes(_did)))
        returns (DIDDocument memory)
    {
        address owner = didHashToAddress[keccak256(bytes(_did))];
        return didDocuments[owner];
    }

    /**
     * @dev Get DID document by owner address
     * @param _owner The owner address
     * @return DIDDocument The DID document
     */
    function getDIDDocumentByOwner(address _owner)
        external
        view
        returns (DIDDocument memory)
    {
        if (didDocuments[_owner].didHash == bytes32(0)) revert NoDIDForAddress();
        return didDocuments[_owner];
    }

    /**
     * @dev Get original DID string from hash
     * @param _didHash The DID hash
     * @return string The original DID string
     */
    function getDIDString(bytes32 _didHash) external view returns (string memory) {
        return didHashToString[_didHash];
    }

    /**
     * @dev Verify DID and emit verification event (for off-chain verification)
     * @param _did The DID to verify
     */
    function verifyDIDWithEvent(string memory _did) external whenNotPaused {
        bool isValid = this.verifyDID(_did);
        emit DIDVerified(keccak256(bytes(_did)), msg.sender, isValid);
    }

    /**
     * @dev Batch verify multiple DIDs (gas efficient for multiple verifications)
     * @param _dids Array of DIDs to verify
     * @return bool[] Array of verification results
     */
    function batchVerifyDID(string[] memory _dids)
        external
        view
        returns (bool[] memory)
    {
        uint256 length = _dids.length;
        bool[] memory results = new bool[](length);

        for (uint256 i = 0; i < length; ) {
            results[i] = this.verifyDID(_dids[i]);
            unchecked { ++i; } // Gas optimization: unchecked increment
        }

        return results;
    }
}