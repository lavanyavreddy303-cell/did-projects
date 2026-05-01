import Navbar from '../components/Navbar';
import DIDGenerator from '../components/DIDGenerator';

const RegisterIdentity = () => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <Navbar />
      
      <div className="pt-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-12">
            <h1 className="text-4xl md:text-6xl font-bold text-white mb-4">
              Register Your
              <span className="bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent"> Digital Identity</span>
            </h1>
            <p className="text-xl text-white/70 max-w-2xl mx-auto">
              Create your decentralized identity and join the future of digital trust and verification.
            </p>
          </div>

          <DIDGenerator />

          <div className="mt-12 glass-card max-w-2xl mx-auto">
            <h2 className="text-2xl font-semibold text-white mb-6">Identity Information</h2>
            
            <form className="space-y-6">
              <div>
                <label className="block text-white/80 text-sm font-medium mb-2">
                  Full Name
                </label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="Enter your full name"
                />
              </div>
              
              <div>
                <label className="block text-white/80 text-sm font-medium mb-2">
                  Email Address
                </label>
                <input
                  type="email"
                  className="input-field"
                  placeholder="Enter your email"
                />
              </div>
              
              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="terms"
                  className="h-4 w-4 text-blue-600 bg-white/10 border-white/20 rounded focus:ring-blue-500"
                />
                <label htmlFor="terms" className="ml-2 text-sm text-white/70">
                  I agree to the terms and conditions
                </label>
              </div>
              
              <button type="submit" className="w-full btn-primary">
                Complete Registration
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RegisterIdentity;