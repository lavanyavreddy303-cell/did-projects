import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import RegisterIdentity from './pages/RegisterIdentity';
import UploadCredential from './pages/UploadCredential';
import ViewCredentials from './pages/ViewCredentials';
import VerifyIdentity from './pages/VerifyIdentity';
import Dashboard from './pages/Dashboard';

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/register" element={<RegisterIdentity />} />
        <Route path="/upload" element={<UploadCredential />} />
        <Route path="/credentials" element={<ViewCredentials />} />
        <Route path="/verify" element={<VerifyIdentity />} />
        <Route path="/dashboard" element={<Dashboard />} />
      </Routes>
    </Router>
  );
}

export default App;