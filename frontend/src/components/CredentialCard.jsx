import { useState, useEffect } from 'react';

const CredentialCard = ({ credential, onDelete }) => {
  const [showDetails, setShowDetails] = useState(false);

  const getStatusColor = (status) => {
    switch (status) {
      case 'Verified':
        return 'bg-green-500/20 text-green-400 border-green-500/30';
      case 'Pending':
        return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30';
      case 'Created':
      case 'Uploaded':
        return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
      default:
        return 'bg-gray-500/20 text-gray-400 border-gray-500/30';
    }
  };

  const getTypeIcon = (type) => {
    switch (type?.toLowerCase()) {
      case 'diploma':
        return '🎓';
      case 'certificate':
        return '🏆';
      case 'license':
        return '📋';
      case 'badge':
        return '🏅';
      case 'award':
        return '⭐';
      default:
        return '📄';
    }
  };

  return (
    <div className="glass-card group hover:scale-105 transition-transform duration-300">
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center">
          <span className="text-2xl mr-3">{getTypeIcon(credential.type)}</span>
          <div>
            <h3 className="text-lg font-semibold text-white group-hover:text-blue-300 transition-colors">
              {credential.title}
            </h3>
            <p className="text-white/70 text-sm">{credential.issuer}</p>
          </div>
        </div>
        <div className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(credential.status)}`}>
          {credential.status}
        </div>
      </div>

      {credential.description && (
        <p className="text-white/80 text-sm mb-4 line-clamp-2">
          {credential.description}
        </p>
      )}

      <div className="flex items-center justify-between text-xs text-white/50 mb-4">
        <span>Issued: {credential.issueDate ? new Date(credential.issueDate).toLocaleDateString() : 'N/A'}</span>
        {credential.expiryDate && (
          <span>Expires: {new Date(credential.expiryDate).toLocaleDateString()}</span>
        )}
        {credential.ipfsStored && (
          <span className="text-blue-400 font-medium">🌐 IPFS</span>
        )}
      </div>

      <div className="flex space-x-2">
        <button
          onClick={() => setShowDetails(!showDetails)}
          className="flex-1 btn-secondary text-sm"
        >
          {showDetails ? 'Hide Details' : 'View Details'}
        </button>
        <button
          onClick={() => navigator.clipboard.writeText(JSON.stringify(credential, null, 2))}
          className="btn-secondary text-sm px-3"
          title="Copy as JSON"
        >
          📋
        </button>
        <button
          onClick={() => onDelete(credential.id)}
          className="btn-secondary text-sm px-3 border-red-500/30 hover:bg-red-500/20"
          title="Delete credential"
        >
          🗑️
        </button>
      </div>

      {showDetails && (
        <div className="mt-4 p-4 bg-white/5 rounded-lg">
          <h4 className="text-white font-medium mb-3">Credential Details</h4>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-white/70">ID:</span>
              <span className="text-white font-mono text-xs">{credential.id}</span>
            </div>
            {credential.recipientDID && (
              <div className="flex justify-between">
                <span className="text-white/70">Recipient DID:</span>
                <span className="text-white font-mono text-xs break-all">{credential.recipientDID}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-white/70">Upload Date:</span>
              <span className="text-white">{new Date(credential.uploadDate).toLocaleString()}</span>
            </div>
            {credential.expiryDate && (
              <div className="flex justify-between">
                <span className="text-white/70">Status:</span>
                <span className={`font-medium ${
                  new Date(credential.expiryDate) < new Date() ? 'text-red-400' : 'text-green-400'
                }`}>
                  {new Date(credential.expiryDate) < new Date() ? 'Expired' : 'Active'}
                </span>
              </div>
            )}
            {credential.ipfsHash && (
              <div className="flex justify-between items-center">
                <span className="text-white/70">IPFS Hash:</span>
                <a
                  href={`https://ipfs.io/ipfs/${credential.ipfsHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-400 hover:text-blue-300 font-mono text-xs underline"
                  title="View on IPFS"
                >
                  {credential.ipfsHash.substring(0, 12)}...
                </a>
              </div>
            )}
            {credential.fileIPFS && (
              <div className="flex justify-between items-center">
                <span className="text-white/70">File on IPFS:</span>
                <a
                  href={`https://ipfs.io/ipfs/${credential.fileIPFS.ipfsHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-green-400 hover:text-green-300 font-mono text-xs underline"
                  title="View file on IPFS"
                >
                  {credential.fileIPFS.filename}
                </a>
              </div>
            )}
            {credential.ipfsStored && (
              <div className="flex justify-between">
                <span className="text-white/70">Storage:</span>
                <span className="text-blue-400 font-medium">Decentralized (IPFS)</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default CredentialCard;