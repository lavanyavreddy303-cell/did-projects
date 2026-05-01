class Credential {
  constructor({ id, title, type, issuer, recipientDID, description, issuanceDate, expiryDate, proof }) {
    this.id = id;
    this.title = title;
    this.type = type;
    this.issuer = issuer;
    this.recipientDID = recipientDID;
    this.description = description;
    this.issuanceDate = issuanceDate;
    this.expiryDate = expiryDate;
    this.proof = proof;
  }
}

module.exports = {
  Credential
};
