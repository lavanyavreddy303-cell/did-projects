// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "./DIDRegistry.sol";

contract CredentialIssuer {
    DIDRegistry public didRegistry;

    struct VerifiableCredential {
        string id;
        string issuer;
        string subject;
        string credentialType;
        uint256 issuanceDate;
        uint256 expirationDate;
        bytes32 credentialHash;  // Changed to bytes32 for gas efficiency
        bool isRevoked;
    }

    mapping(string => VerifiableCredential) public credentials;
    mapping(address => bool) public authorizedIssuers;

    // Custom errors for gas efficiency
    error NotAuthorizedIssuer();
    error InvalidDID();
    error CredentialAlreadyExists();
    error CredentialDoesNotExist();

    event CredentialIssued(string indexed credentialId, string indexed subjectDID, string issuerDID);
    event CredentialRevoked(string indexed credentialId, string reason);

    constructor(address _didRegistryAddress) {
        didRegistry = DIDRegistry(_didRegistryAddress);
        authorizedIssuers[msg.sender] = true; // Deployer is authorized
    }

    modifier onlyAuthorizedIssuer() {
        if (!authorizedIssuers[msg.sender]) revert NotAuthorizedIssuer();
        _;
    }

    modifier validDID(string memory _did) {
        if (!didRegistry.verifyDID(_did)) revert InvalidDID();
        _;
    }

    function issueCredential(
        string memory _credentialId,
        string memory _subjectDID,
        string memory _issuerDID,
        string memory _credentialType,
        uint256 _expirationDate,
        bytes32 _credentialHash  // Changed to bytes32
    ) external onlyAuthorizedIssuer validDID(_subjectDID) validDID(_issuerDID) {
        if (bytes(credentials[_credentialId].id).length > 0) revert CredentialAlreadyExists();

        VerifiableCredential memory newCredential = VerifiableCredential({
            id: _credentialId,
            issuer: _issuerDID,
            subject: _subjectDID,
            credentialType: _credentialType,
            issuanceDate: block.timestamp,
            expirationDate: _expirationDate,
            credentialHash: _credentialHash,
            isRevoked: false
        });

        credentials[_credentialId] = newCredential;

        emit CredentialIssued(_credentialId, _subjectDID, _issuerDID);
    }

    function revokeCredential(string memory _credentialId, string memory _reason)
        external
        onlyAuthorizedIssuer
    {
        if (bytes(credentials[_credentialId].id).length == 0) revert CredentialDoesNotExist();
        if (credentials[_credentialId].isRevoked) revert("Credential already revoked");

        credentials[_credentialId].isRevoked = true;

        emit CredentialRevoked(_credentialId, _reason);
    }

    function verifyCredential(string memory _credentialId)
        external
        view
        returns (bool isValid, string memory issuer, string memory subject, bool isExpired, bool isRevoked)
    {
        VerifiableCredential memory credential = credentials[_credentialId];

        if (bytes(credential.id).length == 0) {
            return (false, "", "", false, false);
        }

        bool didsValid = didRegistry.verifyDID(credential.issuer) && didRegistry.verifyDID(credential.subject);
        bool expired = block.timestamp > credential.expirationDate;

        return (
            didsValid && !expired && !credential.isRevoked,
            credential.issuer,
            credential.subject,
            expired,
            credential.isRevoked
        );
    }

    function addAuthorizedIssuer(address _issuer) external onlyAuthorizedIssuer {
        authorizedIssuers[_issuer] = true;
    }

    function removeAuthorizedIssuer(address _issuer) external onlyAuthorizedIssuer {
        require(_issuer != msg.sender, "Cannot remove yourself");
        authorizedIssuers[_issuer] = false;
    }

    // Batch verification for gas efficiency
    function batchVerifyCredentials(string[] memory _credentialIds)
        external
        view
        returns (bool[] memory validResults)
    {
        uint256 length = _credentialIds.length;
        validResults = new bool[](length);

        for (uint256 i = 0; i < length; ) {
            (validResults[i], , , , ) = this.verifyCredential(_credentialIds[i]);
            unchecked { ++i; } // Gas optimization
        }
    }
}