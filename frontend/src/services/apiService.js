/**
 * API Service for DID Project
 * Handles all communication between frontend and backend
 */

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

/**
 * Generic API request handler with error handling
 */
const apiRequest = async (endpoint, options = {}) => {
  const url = `${API_BASE_URL}${endpoint}`;

  const config = {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  };

  try {
    const response = await fetch(url, config);

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ message: 'Unknown error' }));
      throw new Error(errorData.message || `HTTP ${response.status}: ${response.statusText}`);
    }

    return await response.json();
  } catch (error) {
    console.error(`API request failed: ${endpoint}`, error);
    throw error;
  }
};

/**
 * DID Operations
 */
export const didAPI = {
  /**
   * Create a new DID
   */
  createDID: async (didData) => {
    return apiRequest('/create-did', {
      method: 'POST',
      body: JSON.stringify(didData),
    });
  },

  /**
   * Validate a DID
   */
  validateDID: async (did) => {
    return apiRequest('/validate-did', {
      method: 'POST',
      body: JSON.stringify({ did }),
    });
  },

  /**
   * Register DID on blockchain
   */
  registerDIDOnChain: async (didData) => {
    return apiRequest('/register-did-blockchain', {
      method: 'POST',
      body: JSON.stringify(didData),
    });
  },

  /**
   * Verify DID on blockchain
   */
  verifyDIDOnChain: async (did) => {
    return apiRequest('/verify-did-blockchain', {
      method: 'POST',
      body: JSON.stringify({ did }),
    });
  },

  /**
   * Get DID document
   */
  getDIDDocument: async (did) => {
    return apiRequest(`/did-document/${encodeURIComponent(did)}`);
  },

  /**
   * Update DID on blockchain
   */
  updateDIDOnChain: async (updateData) => {
    return apiRequest('/update-did-blockchain', {
      method: 'PUT',
      body: JSON.stringify(updateData),
    });
  },
};

/**
 * Credential Operations
 */
export const credentialAPI = {
  /**
   * Issue a credential
   */
  issueCredential: async (credentialData) => {
    return apiRequest('/issue-credential', {
      method: 'POST',
      body: JSON.stringify(credentialData),
    });
  },

  /**
   * Verify a credential
   */
  verifyCredential: async (credentialData) => {
    return apiRequest('/verify-credential', {
      method: 'POST',
      body: JSON.stringify(credentialData),
    });
  },

  /**
   * Issue credential with IPFS storage
   */
  issueCredentialWithIPFS: async (credentialData) => {
    return apiRequest('/issue-credential-ipfs', {
      method: 'POST',
      body: JSON.stringify(credentialData),
    });
  },

  /**
   * Upload credential to IPFS
   */
  uploadCredentialToIPFS: async (credentialData) => {
    return apiRequest('/upload-credential-ipfs', {
      method: 'POST',
      body: JSON.stringify(credentialData),
    });
  },

  /**
   * Upload credential file
   */
  uploadCredentialFile: async (file, metadata = {}) => {
    const formData = new FormData();
    formData.append('file', file);

    // Add metadata
    Object.keys(metadata).forEach(key => {
      formData.append(key, metadata[key]);
    });

    return apiRequest('/upload-credential-file', {
      method: 'POST',
      headers: {}, // Let browser set content-type for FormData
      body: formData,
    });
  },

  /**
   * Retrieve credential from IPFS
   */
  retrieveCredentialFromIPFS: async (ipfsHash) => {
    return apiRequest(`/credential-ipfs/${ipfsHash}`);
  },
};

/**
 * Health Check Operations
 */
export const healthAPI = {
  /**
   * Get overall health status
   */
  getHealth: async () => {
    return apiRequest('/health');
  },

  /**
   * Get service health details
   */
  getServiceHealth: async () => {
    return apiRequest('/health/services');
  },

  /**
   * Get circuit breaker status
   */
  getCircuitBreakerStatus: async () => {
    return apiRequest('/health/circuit-breakers');
  },
};

/**
 * Utility functions
 */
export const utils = {
  /**
   * Check if API is available
   */
  checkAPIConnection: async () => {
    try {
      await healthAPI.getHealth();
      return true;
    } catch (error) {
      console.error('API connection check failed:', error);
      return false;
    }
  },

  /**
   * Format API errors for display
   */
  formatAPIError: (error) => {
    if (error.message.includes('Failed to fetch')) {
      return 'Unable to connect to the server. Please check your internet connection.';
    }

    if (error.message.includes('HTTP 5')) {
      return 'Server error. Please try again later.';
    }

    if (error.message.includes('HTTP 4')) {
      return 'Request error. Please check your input and try again.';
    }

    return error.message || 'An unexpected error occurred.';
  },
};

export default {
  didAPI,
  credentialAPI,
  healthAPI,
  utils,
};