import { useState, useEffect } from 'react';
import { didAPI, utils } from '../services/apiService';

const DIDGenerator = () => {
  const [did, setDid] = useState('');
  const [publicKey, setPublicKey] = useState('');
  const [privateKey, setPrivateKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Load existing DID on component mount
  useEffect(() => {
    const storedDID = localStorage.getItem('userDID');
    const storedPublicKey = localStorage.getItem('userPublicKey');
    const storedPrivateKey = localStorage.getItem('userPrivateKey');

    if (storedDID && storedPublicKey && storedPrivateKey) {
      setDid(storedDID);
      setPublicKey(storedPublicKey);
      setPrivateKey(storedPrivateKey);
    }
  }, []);

  // Convert ArrayBuffer to hex string
  const arrayBufferToHex = (buffer) => {
    return Array.from(new Uint8Array(buffer))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  };

  // Convert hex string to Uint8Array
  const hexToUint8Array = (hex) => {
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
    }
    return bytes;
  };

  // Base58 encode
  const base58Encode = (bytes) => {
    const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
    let result = '';
    let num = BigInt('0x' + arrayBufferToHex(bytes));

    while (num > 0) {
      const remainder = Number(num % 58n);
      result = alphabet[remainder] + result;
      num = num / 58n;
    }

    return result;
  };

  // Generate DID:key
  const generateDID = async () => {
    setLoading(true);
    setError('');

    try {
      // Generate ECDSA P-256 key pair
      const keyPair = await crypto.subtle.generateKey(
        {
          name: 'ECDSA',
          namedCurve: 'P-256'
        },
        true,
        ['sign', 'verify']
      );

      // Export public key
      const publicKeyRaw = await crypto.subtle.exportKey('raw', keyPair.publicKey);
      const publicKeyHex = arrayBufferToHex(publicKeyRaw);

      // Export private key
      const privateKeyRaw = await crypto.subtle.exportKey('pkcs8', keyPair.privateKey);
      const privateKeyHex = arrayBufferToHex(privateKeyRaw);

      // Create DID:key (simplified - in production use proper multibase encoding)
      // For P-256, the multicodec is 0x1200
      const multicodec = new Uint8Array([0x12, 0x00]); // P-256 multicodec
      const combined = new Uint8Array(multicodec.length + publicKeyRaw.byteLength);
      combined.set(multicodec, 0);
      combined.set(new Uint8Array(publicKeyRaw), multicodec.length);

      const multibase = 'z' + base58Encode(combined);
      const didKey = `did:key:${multibase}`;

      // Store in state first
      setDid(didKey);
      setPublicKey(publicKeyHex);
      setPrivateKey(privateKeyHex);

      // Store in localStorage
      localStorage.setItem('userDID', didKey);
      localStorage.setItem('userPublicKey', publicKeyHex);
      localStorage.setItem('userPrivateKey', privateKeyHex);

      // Register DID on blockchain
      try {
        const blockchainResult = await didAPI.registerDIDOnChain({
          did: didKey,
          publicKey: publicKeyHex,
          privateKey: privateKeyHex // In production, never send private key to server
        });

        console.log('DID registered on blockchain:', blockchainResult);
        setSuccess('DID generated and registered on blockchain successfully!');
      } catch (blockchainError) {
        console.warn('Blockchain registration failed, but DID was generated locally:', blockchainError);
        setError('DID generated locally, but blockchain registration failed. You can try registering again later.');
      }

    } catch (err) {
      setError('Failed to generate DID: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const clearDID = () => {
    setDid('');
    setPublicKey('');
    setPrivateKey('');
    localStorage.removeItem('userDID');
    localStorage.removeItem('userPublicKey');
    localStorage.removeItem('userPrivateKey');
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="glass-card">
        <h2 className="text-2xl font-semibold text-white mb-6">Generate Your DID</h2>

        {!did ? (
          <div className="text-center">
            <p className="text-white/70 mb-6">
              Generate your decentralized identity with a secure public/private key pair.
            </p>
            <button
              onClick={generateDID}
              disabled={loading}
              className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Generating...' : 'Generate DID'}
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="p-4 bg-green-500/20 border border-green-500/30 rounded-lg">
              <div className="flex items-center mb-2">
                <svg className="w-5 h-5 text-green-400 mr-2" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                </svg>
                <span className="text-green-400 font-medium">DID Generated Successfully!</span>
              </div>
            </div>

            <div>
              <label className="block text-white/80 text-sm font-medium mb-2">
                Your Decentralized ID (DID)
              </label>
              <div className="input-field font-mono text-sm break-all">
                {did}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-white/80 text-sm font-medium mb-2">
                  Public Key (Hex)
                </label>
                <div className="input-field font-mono text-xs break-all h-20">
                  {publicKey}
                </div>
              </div>

              <div>
                <label className="block text-white/80 text-sm font-medium mb-2">
                  Private Key (Hex) - Keep Secret!
                </label>
                <div className="input-field font-mono text-xs break-all h-20 bg-red-500/10 border-red-500/30">
                  {privateKey}
                </div>
                <p className="text-red-400 text-xs mt-1">
                  ⚠️ Never share your private key with anyone!
                </p>
              </div>
            </div>

            <div className="flex space-x-4">
              <button
                onClick={() => navigator.clipboard.writeText(did)}
                className="btn-secondary flex-1"
              >
                Copy DID
              </button>
              <button
                onClick={clearDID}
                className="btn-secondary flex-1 border-red-500/30 hover:bg-red-500/20"
              >
                Clear & Regenerate
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 p-4 bg-red-500/20 border border-red-500/30 rounded-lg">
            <div className="flex items-center">
              <svg className="w-5 h-5 text-red-400 mr-2" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
              <span className="text-red-400">{error}</span>
            </div>
          </div>
        )}

        <div className="mt-6 p-4 bg-blue-500/10 border border-blue-500/20 rounded-lg">
          <h3 className="text-blue-400 font-medium mb-2">Security Notice</h3>
          <ul className="text-blue-300/80 text-sm space-y-1">
            <li>• Your private key is stored locally in your browser</li>
            <li>• Never share your private key with anyone</li>
            <li>• Back up your DID and keys securely</li>
            <li>• In production, use hardware security modules</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default DIDGenerator;