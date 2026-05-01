import { useState, useEffect } from 'react';
import Navbar from '../components/Navbar';
import CredentialForm from '../components/CredentialForm';
import CredentialCard from '../components/CredentialCard';

const UploadCredential = () => {
  const [credentials, setCredentials] = useState([]);
  const [filter, setFilter] = useState('all');

  // Load credentials from localStorage on component mount
  useEffect(() => {
    const storedCredentials = JSON.parse(localStorage.getItem('userCredentials') || '[]');
    setCredentials(storedCredentials);
  }, []);

  // Handle new credential addition
  const handleCredentialAdded = (newCredential) => {
    setCredentials(prev => [...prev, newCredential]);
  };

  // Handle credential deletion
  const handleDeleteCredential = (credentialId) => {
    const updatedCredentials = credentials.filter(cred => cred.id !== credentialId);
    setCredentials(updatedCredentials);
    localStorage.setItem('userCredentials', JSON.stringify(updatedCredentials));
  };

  // Filter credentials based on status
  const filteredCredentials = credentials.filter(cred => {
    if (filter === 'all') return true;
    return cred.status.toLowerCase() === filter;
  });

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <Navbar />

      <div className="pt-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <h1 className="text-4xl md:text-6xl font-bold text-white mb-4">
              Upload
              <span className="bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent"> Credential</span>
            </h1>
            <p className="text-xl text-white/70 max-w-2xl mx-auto">
              Issue verifiable credentials to users in your network.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Credential Form */}
            <div className="lg:col-span-1">
              <CredentialForm onCredentialAdded={handleCredentialAdded} />
            </div>

            {/* Credentials Display */}
            <div className="lg:col-span-2">
              <div className="glass-card">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-semibold text-white">Your Credentials</h2>
                  <div className="flex items-center space-x-2">
                    <label className="text-white/80 text-sm">Filter:</label>
                    <select
                      value={filter}
                      onChange={(e) => setFilter(e.target.value)}
                      className="input-field text-sm py-2 px-3 w-32"
                    >
                      <option value="all">All</option>
                      <option value="verified">Verified</option>
                      <option value="pending">Pending</option>
                      <option value="created">Created</option>
                      <option value="uploaded">Uploaded</option>
                    </select>
                  </div>
                </div>

                {filteredCredentials.length === 0 ? (
                  <div className="text-center py-12">
                    <div className="w-16 h-16 bg-white/10 rounded-full flex items-center justify-center mx-auto mb-4">
                      <svg className="w-8 h-8 text-white/50" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                    </div>
                    <h3 className="text-lg font-medium text-white mb-2">No credentials yet</h3>
                    <p className="text-white/70 text-sm">
                      Create or upload your first credential to get started.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredCredentials.map((credential) => (
                      <CredentialCard
                        key={credential.id}
                        credential={credential}
                        onDelete={handleDeleteCredential}
                      />
                    ))}
                  </div>
                )}

                {filteredCredentials.length > 0 && (
                  <div className="mt-6 text-center">
                    <p className="text-white/70 text-sm">
                      Showing {filteredCredentials.length} of {credentials.length} credentials
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default UploadCredential;