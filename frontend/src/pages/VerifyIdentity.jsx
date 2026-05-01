import Navbar from '../components/Navbar';

const VerifyIdentity = () => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <Navbar />
      
      <div className="pt-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-12">
            <h1 className="text-4xl md:text-6xl font-bold text-white mb-4">
              Verify
              <span className="bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent"> Identity</span>
            </h1>
            <p className="text-xl text-white/70 max-w-2xl mx-auto">
              Verify decentralized identities and validate credentials using blockchain technology.
            </p>
          </div>

          <div className="glass-card max-w-2xl mx-auto">
            <h2 className="text-2xl font-semibold text-white mb-6">Identity Verification</h2>
            
            <form className="space-y-6">
              <div>
                <label className="block text-white/80 text-sm font-medium mb-2">
                  DID to Verify
                </label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="Enter DID (e.g., did:key:z...)"
                />
              </div>
              
              <div>
                <label className="block text-white/80 text-sm font-medium mb-2">
                  Credential Hash (Optional)
                </label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="Enter credential hash for verification"
                />
              </div>

              <button type="submit" className="w-full btn-primary">
                Verify Identity
              </button>
            </form>

            <div className="mt-8 pt-8 border-t border-white/10">
              <h3 className="text-lg font-semibold text-white mb-4">Verification Status</h3>
              <p className="text-white/70 text-sm">
                Submit a DID above to verify its authenticity on the blockchain.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default VerifyIdentity;