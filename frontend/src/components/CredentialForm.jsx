import { useState, useEffect } from 'react';
import { credentialAPI, utils } from '../services/apiService';

const CredentialForm = ({ onCredentialAdded }) => {
  const [formData, setFormData] = useState({
    title: '',
    type: '',
    issuer: '',
    description: '',
    issueDate: '',
    expiryDate: '',
    recipientDID: ''
  });
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [formErrors, setFormErrors] = useState({});
  const [isDragging, setIsDragging] = useState(false);
  const [storeOnIPFS, setStoreOnIPFS] = useState(true);
  const [uploadedFileIPFS, setUploadedFileIPFS] = useState(null);

  // Clear messages after 5 seconds
  useEffect(() => {
    if (error || success) {
      const timer = setTimeout(() => {
        setError('');
        setSuccess('');
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [error, success]);

  // Validate DID format
  const validateDID = (did) => {
    if (!did) return true; // Optional field
    const didRegex = /^did:[a-z0-9]+:.+/i;
    return didRegex.test(did);
  };

  // Validate form data
  const validateForm = () => {
    const errors = {};

    if (!formData.title.trim()) {
      errors.title = 'Credential title is required';
    } else if (formData.title.length < 3) {
      errors.title = 'Title must be at least 3 characters';
    }

    if (!formData.type) {
      errors.type = 'Please select a credential type';
    }

    if (!formData.issuer.trim()) {
      errors.issuer = 'Issuer is required';
    } else if (formData.issuer.length < 2) {
      errors.issuer = 'Issuer name must be at least 2 characters';
    }

    if (formData.description && formData.description.length > 500) {
      errors.description = 'Description must be less than 500 characters';
    }

    if (formData.issueDate && formData.expiryDate) {
      const issueDate = new Date(formData.issueDate);
      const expiryDate = new Date(formData.expiryDate);
      if (issueDate >= expiryDate) {
        errors.expiryDate = 'Expiry date must be after issue date';
      }
    }

    if (formData.recipientDID && !validateDID(formData.recipientDID)) {
      errors.recipientDID = 'Invalid DID format. Should be like: did:key:...';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));

    // Clear field-specific error when user starts typing
    if (formErrors[name]) {
      setFormErrors(prev => ({
        ...prev,
        [name]: ''
      }));
    }
  };

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    handleFileSelection(selectedFile);
  };

  const handleFileSelection = (selectedFile) => {
    if (!selectedFile) {
      setFile(null);
      setError('');
      return;
    }

    // Validate file type
    if (selectedFile.type !== 'application/json') {
      setError('Please select a valid JSON file (.json)');
      setFile(null);
      return;
    }

    // Validate file size (10MB limit)
    if (selectedFile.size > 10 * 1024 * 1024) {
      setError('File size must be less than 10MB');
      setFile(null);
      return;
    }

    setFile(selectedFile);
    setError('');
  };

  // Drag and drop handlers
  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);

    const droppedFile = e.dataTransfer.files[0];
    handleFileSelection(droppedFile);
  };

  const handleFileUpload = async () => {
    if (!file) {
      setError('Please select a file first');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');
    setUploadedFileIPFS(null);

    try {
      // First upload file to IPFS if enabled
      let fileIPFSResult = null;
      if (storeOnIPFS) {
        try {
          fileIPFSResult = await credentialAPI.uploadCredentialFile(file, {
            title: credentialData.title,
            type: credentialData.type
          });
          setUploadedFileIPFS(fileIPFSResult.file);
        } catch (ipfsError) {
          console.warn('File IPFS upload failed:', ipfsError);
          // Continue with credential processing
        }
      }

      // Process the credential file
      const text = await file.text();
      let credentialData;

      try {
        credentialData = JSON.parse(text);
      } catch (parseError) {
        throw new Error('Invalid JSON format. Please check your file.');
      }

      // Validate required fields
      if (!credentialData.title || typeof credentialData.title !== 'string') {
        throw new Error('Credential must have a valid title');
      }
      if (!credentialData.type || typeof credentialData.type !== 'string') {
        throw new Error('Credential must have a valid type');
      }
      if (!credentialData.issuer || typeof credentialData.issuer !== 'string') {
        throw new Error('Credential must have a valid issuer');
      }

      // Validate DID if present
      if (credentialData.recipientDID && !validateDID(credentialData.recipientDID)) {
        throw new Error('Invalid DID format in the credential file');
      }

      // Create credential object
      const credential = {
        id: Date.now().toString(),
        ...credentialData,
        status: 'Uploaded',
        uploadDate: new Date().toISOString(),
        ...(fileIPFSResult && { fileIPFS: fileIPFSResult }),
        ipfsStored: !!fileIPFSResult
      };

      // If storing credential on IPFS and not already done via file upload
      if (storeOnIPFS && !credential.ipfsHash) {
        try {
          const result = await credentialAPI.uploadCredentialToIPFS(credentialData);
          credential.ipfsHash = result.credential.ipfsHash;
          credential.ipfsUrl = result.credential.ipfsUrl;
        } catch (ipfsError) {
          console.warn('Credential IPFS upload failed:', ipfsError);
        }
      }

      // Save to localStorage
      const existingCredentials = JSON.parse(localStorage.getItem('userCredentials') || '[]');
      existingCredentials.push(credential);
      localStorage.setItem('userCredentials', JSON.stringify(existingCredentials));

      onCredentialAdded(credential);
      setFile(null);
      setSuccess(fileIPFSResult ?
        'Credential and file uploaded to IPFS successfully!' :
        'Credential uploaded successfully!');
      // Reset file input
      document.getElementById('file-upload').value = '';

    } catch (err) {
      setError(err.message || 'Failed to process file');
    } finally {
      setLoading(false);
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) {
      setError('Please fix the errors in the form');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      let credentialData = {
        id: Date.now().toString(),
        ...formData,
        status: 'Created',
        uploadDate: new Date().toISOString()
      };

      // If storing on IPFS, upload to backend first
      if (storeOnIPFS) {
        try {
          const result = await credentialAPI.issueCredentialWithIPFS({
            title: formData.title,
            type: formData.type,
            issuer: formData.issuer,
            recipientDID: formData.recipientDID,
            description: formData.description,
            expiryDate: formData.expiryDate,
            issuanceDate: formData.issueDate || new Date().toISOString()
          });

          credentialData.ipfsHash = result.credential.ipfsHash;
          credentialData.ipfsUrl = result.credential.ipfsUrl;
        } catch (ipfsError) {
          console.warn('IPFS upload failed:', ipfsError);
          // Continue without IPFS
        }
      }

      // Save to localStorage
      const existingCredentials = JSON.parse(localStorage.getItem('userCredentials') || '[]');
      existingCredentials.push(credentialData);
      localStorage.setItem('userCredentials', JSON.stringify(existingCredentials));

      onCredentialAdded(credentialData);
      setSuccess(storeOnIPFS && credentialData.ipfsHash ?
        'Credential created and stored on IPFS!' :
        'Credential created successfully!');

      // Reset form
      setFormData({
        title: '',
        type: '',
        issuer: '',
        description: '',
        issueDate: '',
        expiryDate: '',
        recipientDID: ''
      });
      setFormErrors({});

    } catch (err) {
      setError('Failed to create credential: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Manual Entry Form */}
      <div className="glass-card">
        <h3 className="text-xl font-semibold text-white mb-6">Create Credential Manually</h3>

        <form onSubmit={handleManualSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-white/80 text-sm font-medium mb-2">
                Credential Title *
              </label>
              <input
                type="text"
                name="title"
                value={formData.title}
                onChange={handleInputChange}
                className={`input-field ${formErrors.title ? 'border-red-500/50 focus:border-red-500' : ''}`}
                placeholder="e.g., Bachelor's Degree"
                required
              />
              {formErrors.title && (
                <p className="text-red-400 text-xs mt-1">{formErrors.title}</p>
              )}
            </div>

            <div>
              <label className="block text-white/80 text-sm font-medium mb-2">
                Credential Type *
              </label>
              <select
                name="type"
                value={formData.type}
                onChange={handleInputChange}
                className={`input-field ${formErrors.type ? 'border-red-500/50 focus:border-red-500' : ''}`}
                required
              >
                <option value="">Select type</option>
                <option value="Diploma">Diploma</option>
                <option value="Certificate">Certificate</option>
                <option value="License">License</option>
                <option value="Badge">Badge</option>
                <option value="Award">Award</option>
              </select>
              {formErrors.type && (
                <p className="text-red-400 text-xs mt-1">{formErrors.type}</p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-white/80 text-sm font-medium mb-2">
              Issuer *
            </label>
            <input
              type="text"
              name="issuer"
              value={formData.issuer}
              onChange={handleInputChange}
              className={`input-field ${formErrors.issuer ? 'border-red-500/50 focus:border-red-500' : ''}`}
              placeholder="e.g., University of Technology"
              required
            />
            {formErrors.issuer && (
              <p className="text-red-400 text-xs mt-1">{formErrors.issuer}</p>
            )}
          </div>

          <div>
            <label className="block text-white/80 text-sm font-medium mb-2">
              Description
            </label>
            <textarea
              name="description"
              value={formData.description}
              onChange={handleInputChange}
              rows="3"
              className={`input-field resize-none ${formErrors.description ? 'border-red-500/50 focus:border-red-500' : ''}`}
              placeholder="Describe the credential details..."
            />
            {formErrors.description && (
              <p className="text-red-400 text-xs mt-1">{formErrors.description}</p>
            )}
            <p className="text-white/50 text-xs mt-1">
              {formData.description.length}/500 characters
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-white/80 text-sm font-medium mb-2">
                Issue Date
              </label>
              <input
                type="date"
                name="issueDate"
                value={formData.issueDate}
                onChange={handleInputChange}
                className="input-field"
              />
            </div>

            <div>
              <label className="block text-white/80 text-sm font-medium mb-2">
                Expiry Date
              </label>
              <input
                type="date"
                name="expiryDate"
                value={formData.expiryDate}
                onChange={handleInputChange}
                className={`input-field ${formErrors.expiryDate ? 'border-red-500/50 focus:border-red-500' : ''}`}
              />
              {formErrors.expiryDate && (
                <p className="text-red-400 text-xs mt-1">{formErrors.expiryDate}</p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-white/80 text-sm font-medium mb-2">
              Recipient DID
            </label>
            <input
              type="text"
              name="recipientDID"
              value={formData.recipientDID}
              onChange={handleInputChange}
              className={`input-field ${formErrors.recipientDID ? 'border-red-500/50 focus:border-red-500' : ''}`}
              placeholder="did:key:z..."
            />
            {formErrors.recipientDID && (
              <p className="text-red-400 text-xs mt-1">{formErrors.recipientDID}</p>
            )}
            <p className="text-white/50 text-xs mt-1">
              Optional: Decentralized Identifier for the recipient
            </p>
          </div>

          {/* IPFS Storage Option */}
          <div className="flex items-center space-x-3 p-4 bg-white/5 rounded-lg border border-white/10">
            <input
              type="checkbox"
              id="storeOnIPFS"
              checked={storeOnIPFS}
              onChange={(e) => setStoreOnIPFS(e.target.checked)}
              className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500 focus:ring-2"
            />
            <label htmlFor="storeOnIPFS" className="text-white/80 text-sm font-medium">
              Store on IPFS (Decentralized Storage)
            </label>
            <div className="ml-auto text-xs text-white/50">
              🌐 Decentralized • 📄 Permanent • 🔒 Secure
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full btn-primary disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none transition-all duration-200"
          >
            {loading ? (
              <div className="flex items-center justify-center">
                <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Creating...
              </div>
            ) : (
              `Create Credential${storeOnIPFS ? ' & Store on IPFS' : ''}`
            )}
          </button>
        </form>
      </div>

      {/* File Upload Section */}
      <div className="glass-card">
        <h3 className="text-xl font-semibold text-white mb-6">Upload Credential JSON</h3>

        <div className="space-y-4">
          <div>
            <label className="block text-white/80 text-sm font-medium mb-2">
              Select JSON File
            </label>
            <div
              className={`mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-dashed rounded-lg transition-all duration-200 ${
                isDragging
                  ? 'border-blue-400 bg-blue-500/10'
                  : file
                  ? 'border-green-400 bg-green-500/5'
                  : 'border-white/20 hover:border-white/40'
              }`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <div className="space-y-1 text-center">
                <svg className={`mx-auto h-12 w-12 transition-colors duration-200 ${
                  file ? 'text-green-400' : 'text-white/50'
                }`} stroke="currentColor" fill="none" viewBox="0 0 48 48">
                  <path d="M28 8H12a4 4 0 00-4 4v20m32-12v8m0 0v8a4 4 0 01-4 4H12a4 4 0 01-4-4v-4m32-4l-3.172-3.172a4 4 0 00-5.656 0L28 28M8 32l9.172-9.172a4 4 0 015.656 0L28 28m0 0l4 4m4-24h8m-4-4v8m-12 4h.02" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <div className="flex text-sm text-white/70">
                  <label htmlFor="file-upload" className="relative cursor-pointer rounded-md font-medium text-blue-400 hover:text-blue-300 transition-colors duration-200">
                    <span>Upload a JSON file</span>
                    <input
                      id="file-upload"
                      name="file-upload"
                      type="file"
                      accept=".json"
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                  </label>
                  <p className="pl-1">or drag and drop</p>
                </div>
                <p className="text-xs text-white/50">JSON files up to 10MB</p>
                {file && (
                  <div className="mt-2 p-2 bg-green-500/20 rounded border border-green-500/30">
                    <p className="text-sm text-green-400">Selected: {file.name}</p>
                    <p className="text-xs text-green-300">Size: {(file.size / 1024).toFixed(1)} KB</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <button
            onClick={handleFileUpload}
            disabled={!file || loading}
            className="w-full btn-primary disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none transition-all duration-200"
          >
            {loading ? (
              <div className="flex items-center justify-center">
                <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Uploading...
              </div>
            ) : (
              'Upload Credential'
            )}
          </button>
        </div>
      </div>

      {/* Success/Error Messages */}
      {error && (
        <div className="p-4 bg-red-500/20 border border-red-500/30 rounded-lg animate-in slide-in-from-top-2 duration-300">
          <div className="flex items-center">
            <svg className="w-5 h-5 text-red-400 mr-2 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            <span className="text-red-400 text-sm">{error}</span>
          </div>
        </div>
      )}

      {success && (
        <div className="p-4 bg-green-500/20 border border-green-500/30 rounded-lg animate-in slide-in-from-top-2 duration-300">
          <div className="flex items-center">
            <svg className="w-5 h-5 text-green-400 mr-2 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
            <span className="text-green-400 text-sm">{success}</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default CredentialForm;