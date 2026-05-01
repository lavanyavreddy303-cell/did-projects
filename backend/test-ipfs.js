const { uploadJSONToIPFS, retrieveJSONFromIPFS, isValidIPFSHash } = require('./services/ipfsService');

/**
 * Test IPFS functionality
 */
async function testIPFS() {
  console.log('🧪 Testing IPFS Integration...\n');

  try {
    // Test data
    const testCredential = {
      id: 'test-credential-123',
      title: 'Test Credential',
      type: 'Certificate',
      issuer: 'Test University',
      recipientDID: 'did:ethr:0x742d35Cc6634C0532925a3b844Bc454e4438f44e',
      issuanceDate: new Date().toISOString(),
      description: 'This is a test credential for IPFS integration'
    };

    console.log('📤 Uploading test credential to IPFS...');
    const uploadResult = await uploadJSONToIPFS(testCredential, 'test-credential.json');

    console.log('✅ Upload successful!');
    console.log('📋 IPFS Hash:', uploadResult);
    console.log('🔗 IPFS URL:', `ipfs://${uploadResult}`);
    console.log('🌐 Gateway URL:', `https://ipfs.io/ipfs/${uploadResult}\n`);

    // Validate hash
    console.log('🔍 Validating IPFS hash...');
    const isValid = isValidIPFSHash(uploadResult);
    console.log('✅ Hash is valid:', isValid, '\n');

    // Retrieve the credential
    console.log('📥 Retrieving credential from IPFS...');
    const retrievedCredential = await retrieveJSONFromIPFS(uploadResult);

    console.log('✅ Retrieval successful!');
    console.log('📄 Retrieved credential:');
    console.log(JSON.stringify(retrievedCredential, null, 2));

    // Verify data integrity
    const isDataIntact = JSON.stringify(testCredential) === JSON.stringify(retrievedCredential.credential || retrievedCredential);
    console.log('\n🔒 Data integrity check:', isDataIntact ? '✅ PASSED' : '❌ FAILED');

    console.log('\n🎉 IPFS integration test completed successfully!');

  } catch (error) {
    console.error('❌ IPFS test failed:', error.message);
    console.error('Full error:', error);
    process.exit(1);
  }
}

// Run test if called directly
if (require.main === module) {
  testIPFS().catch(console.error);
}

module.exports = { testIPFS };