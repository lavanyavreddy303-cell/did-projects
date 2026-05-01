/**
 * Secure Key Management Service
 * Handles cryptographic keys with enhanced security
 */

import CryptoJS from 'crypto-js';

class KeyManager {
  constructor() {
    this.encryptionKey = import.meta.env.VITE_ENCRYPTION_KEY || 'default-dev-key-change-in-production';
    this.storagePrefix = 'secure_did_';
  }

  /**
   * Generate a new Ed25519 key pair
   */
  async generateKeyPair() {
    try {
      const keyPair = await crypto.subtle.generateKey(
        {
          name: 'Ed25519',
          namedCurve: 'Ed25519',
        },
        true, // extractable
        ['sign', 'verify']
      );

      const publicKeyRaw = await crypto.subtle.exportKey('raw', keyPair.publicKey);
      const privateKeyRaw = await crypto.subtle.exportKey('pkcs8', keyPair.privateKey);

      return {
        publicKey: this.arrayBufferToHex(publicKeyRaw),
        privateKey: this.arrayBufferToHex(privateKeyRaw),
        keyPair: keyPair
      };
    } catch (error) {
      console.error('Key generation failed:', error);
      throw new Error('Failed to generate cryptographic keys');
    }
  }

  /**
   * Securely store a key with encryption
   */
  storeKey(keyId, keyData, options = {}) {
    try {
      const encrypted = CryptoJS.AES.encrypt(
        JSON.stringify(keyData),
        this.encryptionKey
      ).toString();

      const storageKey = `${this.storagePrefix}${keyId}`;
      const storageData = {
        data: encrypted,
        timestamp: Date.now(),
        version: '1.0',
        ...options
      };

      // Use sessionStorage for sensitive keys (cleared on tab close)
      if (options.sessionOnly) {
        sessionStorage.setItem(storageKey, JSON.stringify(storageData));
      } else {
        // Use encrypted localStorage for less sensitive data
        localStorage.setItem(storageKey, JSON.stringify(storageData));
      }

      return true;
    } catch (error) {
      console.error('Key storage failed:', error);
      return false;
    }
  }

  /**
   * Retrieve and decrypt a stored key
   */
  retrieveKey(keyId) {
    try {
      const storageKey = `${this.storagePrefix}${keyId}`;
      let storedData = sessionStorage.getItem(storageKey) || localStorage.getItem(storageKey);

      if (!storedData) {
        return null;
      }

      storedData = JSON.parse(storedData);

      // Check if key has expired
      if (storedData.expiresAt && Date.now() > storedData.expiresAt) {
        this.deleteKey(keyId);
        return null;
      }

      const decrypted = CryptoJS.AES.decrypt(storedData.data, this.encryptionKey);
      const keyData = JSON.parse(decrypted.toString(CryptoJS.enc.Utf8));

      return keyData;
    } catch (error) {
      console.error('Key retrieval failed:', error);
      return null;
    }
  }

  /**
   * Delete a stored key
   */
  deleteKey(keyId) {
    try {
      const storageKey = `${this.storagePrefix}${keyId}`;
      sessionStorage.removeItem(storageKey);
      localStorage.removeItem(storageKey);
      return true;
    } catch (error) {
      console.error('Key deletion failed:', error);
      return false;
    }
  }

  /**
   * Clear all stored keys
   */
  clearAllKeys() {
    try {
      // Clear session storage keys
      Object.keys(sessionStorage).forEach(key => {
        if (key.startsWith(this.storagePrefix)) {
          sessionStorage.removeItem(key);
        }
      });

      // Clear local storage keys
      Object.keys(localStorage).forEach(key => {
        if (key.startsWith(this.storagePrefix)) {
          localStorage.removeItem(key);
        }
      });

      return true;
    } catch (error) {
      console.error('Clear all keys failed:', error);
      return false;
    }
  }

  /**
   * Sign data with a private key
   */
  async signData(data, privateKeyHex) {
    try {
      const privateKeyArray = this.hexToArrayBuffer(privateKeyHex);

      const privateKey = await crypto.subtle.importKey(
        'pkcs8',
        privateKeyArray,
        {
          name: 'Ed25519',
          namedCurve: 'Ed25519',
        },
        false,
        ['sign']
      );

      const dataArray = new TextEncoder().encode(JSON.stringify(data));
      const signature = await crypto.subtle.sign('Ed25519', privateKey, dataArray);

      return this.arrayBufferToHex(signature);
    } catch (error) {
      console.error('Data signing failed:', error);
      throw new Error('Failed to sign data');
    }
  }

  /**
   * Verify data signature with a public key
   */
  async verifySignature(data, signatureHex, publicKeyHex) {
    try {
      const publicKeyArray = this.hexToArrayBuffer(publicKeyHex);
      const signatureArray = this.hexToArrayBuffer(signatureHex);

      const publicKey = await crypto.subtle.importKey(
        'raw',
        publicKeyArray,
        {
          name: 'Ed25519',
          namedCurve: 'Ed25519',
        },
        false,
        ['verify']
      );

      const dataArray = new TextEncoder().encode(JSON.stringify(data));
      const isValid = await crypto.subtle.verify('Ed25519', publicKey, signatureArray, dataArray);

      return isValid;
    } catch (error) {
      console.error('Signature verification failed:', error);
      return false;
    }
  }

  /**
   * Utility: Convert ArrayBuffer to hex string
   */
  arrayBufferToHex(buffer) {
    return Array.from(new Uint8Array(buffer))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }

  /**
   * Utility: Convert hex string to ArrayBuffer
   */
  hexToArrayBuffer(hex) {
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
    }
    return bytes.buffer;
  }

  /**
   * Generate a secure random string
   */
  generateSecureRandom(length = 32) {
    const array = new Uint8Array(length);
    crypto.getRandomValues(array);
    return this.arrayBufferToHex(array);
  }

  /**
   * Hash data using SHA-256
   */
  async hashData(data) {
    try {
      const dataArray = new TextEncoder().encode(JSON.stringify(data));
      const hashBuffer = await crypto.subtle.digest('SHA-256', dataArray);
      return this.arrayBufferToHex(hashBuffer);
    } catch (error) {
      console.error('Data hashing failed:', error);
      throw new Error('Failed to hash data');
    }
  }
}

const keyManager = new KeyManager();

export default keyManager;