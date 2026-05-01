import { useState } from 'react';
import { ShieldCheck, UserPlus, CheckCircle2, Search } from 'lucide-react';
import Navbar from '../components/Navbar';

const mockIdentities = [
  { id: 'did:example:alice', name: 'Alice Johnson', status: 'Active', issued: '2025-09-12' },
  { id: 'did:example:bob', name: 'Bob Lee', status: 'Pending', issued: '2025-10-01' },
  { id: 'did:example:carla', name: 'Carla Kim', status: 'Active', issued: '2025-08-19' },
  { id: 'did:example:devin', name: 'Devin Park', status: 'Revoked', issued: '2025-07-28' },
];

const Dashboard = () => {
  const [activeSection, setActiveSection] = useState('manage');
  const [credentialInput, setCredentialInput] = useState('');
  const [verifyResult, setVerifyResult] = useState(null);

  const handleVerify = () => {
    if (!credentialInput.trim()) {
      setVerifyResult({ success: false, message: 'Enter a credential ID to verify.' });
      return;
    }

    const success = credentialInput.toLowerCase().includes('valid');
    setVerifyResult({
      success,
      message: success
        ? 'Credential verified successfully. ✅'
        : 'Unable to verify credential. Please check the ID and try again.',
    });
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Navbar />
      <main className="pt-24 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">
          <section className="glass-card border border-white/10 bg-slate-900/80 shadow-2xl shadow-indigo-500/10 p-8 backdrop-blur-xl">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="text-sm uppercase tracking-[0.3em] text-indigo-300/80 mb-3">Interactive Dashboard</p>
                <h1 className="text-4xl sm:text-5xl font-semibold text-white">Welcome back.</h1>
                <p className="mt-3 max-w-2xl text-slate-300">
                  Choose a section below to manage identities or verify credentials without leaving the page.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch gap-4">
                <button
                  type="button"
                  onClick={() => setActiveSection('manage')}
                  className={`inline-flex items-center justify-center gap-2 rounded-3xl px-8 py-4 text-lg font-semibold transition-all duration-300 ${
                    activeSection === 'manage'
                      ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/30'
                      : 'bg-white/5 text-slate-100 hover:bg-white/10'
                  }`}
                >
                  <UserPlus className="h-5 w-5" />
                  Manage Identities
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('verify')}
                  className={`inline-flex items-center justify-center gap-2 rounded-3xl px-8 py-4 text-lg font-semibold transition-all duration-300 ${
                    activeSection === 'verify'
                      ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/30'
                      : 'bg-white/5 text-slate-100 hover:bg-white/10'
                  }`}
                >
                  <ShieldCheck className="h-5 w-5" />
                  Verify Credentials
                </button>
              </div>
            </div>
          </section>

          <section className="mt-8 grid gap-6 lg:grid-cols-[2fr_1fr]">
            <div className="glass-card rounded-3xl border border-white/10 bg-slate-900/80 p-6 shadow-xl shadow-slate-950/30">
              {activeSection === 'manage' ? (
                <div>
                  <div className="mb-6 flex items-center gap-3 text-slate-100">
                    <div className="flex h-12 w-12 items-center justify-center rounded-3xl bg-indigo-500/15 text-indigo-300">
                      <UserPlus className="h-6 w-6" />
                    </div>
                    <div>
                      <h2 className="text-2xl font-semibold">Manage Identities</h2>
                      <p className="text-slate-400">View sample DID records and their current status.</p>
                    </div>
                  </div>
                  <div className="space-y-4">
                    {mockIdentities.map((identity) => (
                      <div
                        key={identity.id}
                        className="rounded-3xl border border-white/10 bg-slate-950/80 p-5 transition duration-300 hover:-translate-y-1 hover:border-indigo-500/20 hover:bg-slate-900"
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="text-sm text-slate-400">Identifier</p>
                            <p className="font-medium text-white">{identity.id}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm text-slate-400">Owner</p>
                            <p className="font-medium text-white">{identity.name}</p>
                          </div>
                          <div
                            className={`rounded-full px-3 py-1 text-sm font-semibold ${
                              identity.status === 'Active'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : identity.status === 'Pending'
                                ? 'bg-yellow-500/15 text-amber-300'
                                : 'bg-rose-500/15 text-rose-300'
                            }`}
                          >
                            {identity.status}
                          </div>
                        </div>
                        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <p className="text-sm text-slate-400">Issued</p>
                          <p className="text-sm text-slate-300">{identity.issued}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div>
                  <div className="mb-6 flex items-center gap-3 text-slate-100">
                    <div className="flex h-12 w-12 items-center justify-center rounded-3xl bg-emerald-500/15 text-emerald-300">
                      <ShieldCheck className="h-6 w-6" />
                    </div>
                    <div>
                      <h2 className="text-2xl font-semibold">Verify Credentials</h2>
                      <p className="text-slate-400">Enter a credential ID and verify its authenticity instantly.</p>
                    </div>
                  </div>
                  <div className="space-y-5">
                    <div className="space-y-2">
                      <label className="block text-sm font-medium text-slate-300">Credential ID</label>
                      <input
                        value={credentialInput}
                        onChange={(event) => setCredentialInput(event.target.value)}
                        placeholder="Enter credential identifier"
                        className="w-full rounded-3xl border border-white/10 bg-slate-950/90 px-4 py-4 text-slate-100 outline-none transition duration-200 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/20"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleVerify}
                      className="inline-flex items-center justify-center gap-2 rounded-3xl bg-indigo-500 px-6 py-4 text-base font-semibold text-white transition duration-300 hover:bg-indigo-400"
                    >
                      <Search className="h-5 w-5" />
                      Verify
                    </button>

                    {verifyResult && (
                      <div
                        className={`rounded-3xl border px-5 py-4 text-sm ${verifyResult.success ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200' : 'border-rose-500/30 bg-rose-500/10 text-rose-200'}`}
                      >
                        {verifyResult.message}
                      </div>
                    )}

                    <div className="rounded-3xl border border-white/10 bg-slate-950/80 p-4 text-slate-400">
                      <p className="font-medium text-slate-200 mb-2">Example IDs</p>
                      <ul className="space-y-2 text-sm">
                        <li className="flex items-center gap-2">• <span className="text-slate-300">valid-credential-001</span></li>
                        <li className="flex items-center gap-2">• <span className="text-slate-300">valid-credential-xyz</span></li>
                        <li className="flex items-center gap-2">• <span className="text-slate-300">invalid-credential-123</span></li>
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <aside className="space-y-6 rounded-3xl border border-white/10 bg-slate-900/80 p-6 shadow-xl shadow-slate-950/20">
              <div className="flex items-center gap-3 text-slate-100">
                <div className="flex h-12 w-12 items-center justify-center rounded-3xl bg-indigo-500/15 text-indigo-300">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-sm uppercase tracking-[0.3em] text-slate-400">Quick Actions</p>
                  <h3 className="text-xl font-semibold text-white">Run fast checks</h3>
                </div>
              </div>
              <div className="space-y-4 text-slate-300">
                <div className="rounded-3xl bg-slate-950/60 p-4">
                  <p className="font-medium text-white">Instant preview</p>
                  <p className="text-sm text-slate-400">Switch sections instantly from the same dashboard view.</p>
                </div>
                <div className="rounded-3xl bg-slate-950/60 p-4">
                  <p className="font-medium text-white">Responsive design</p>
                  <p className="text-sm text-slate-400">Buttons and cards adapt for mobile, tablet, and desktop.</p>
                </div>
                <div className="rounded-3xl bg-slate-950/60 p-4">
                  <p className="font-medium text-white">Dark theme</p>
                  <p className="text-sm text-slate-400">Clean low-contrast UI with smooth hover animations.</p>
                </div>
              </div>
            </aside>
          </section>
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
