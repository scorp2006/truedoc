import React, { useState, useEffect } from 'react';
import { auth } from './config/firebase';
import { signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import DocumentUpload from './components/DocumentUpload';
import VerificationStatus from './components/VerificationStatus';
import AdminDashboard from './components/AdminDashboard';
import { Shield, CheckCircle, XCircle, AlertTriangle, User } from 'lucide-react';
import './App.css';

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState('upload'); // 'upload', 'status', 'admin'
  const [currentVerification, setCurrentVerification] = useState(null);
  const [verificationResult, setVerificationResult] = useState(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setUser(user);
        setLoading(false);
      } else {
        // Sign in anonymously
        signInAnonymously(auth)
          .then((result) => {
            setUser(result.user);
            setLoading(false);
          })
          .catch((error) => {
            console.error('Auth error:', error);
            setLoading(false);
          });
      }
    });

    return () => unsubscribe();
  }, []);

  const handleVerificationStart = (verification) => {
    setCurrentVerification(verification);
    setView('status');
    setVerificationResult(null);
  };

  const handleVerificationComplete = (status, data) => {
    setVerificationResult({ status, data });
  };

  const handleStartNew = () => {
    setView('upload');
    setCurrentVerification(null);
    setVerificationResult(null);
  };

  if (loading) {
    return (
      <div className="app-loading">
        <div className="spinner-large"></div>
        <p>Loading...</p>
      </div>
    );
  }

  return (
    <div className="app">
      {/* Header */}
      <header className="app-header">
        <div className="header-content">
          <div className="logo">
            <Shield size={32} />
            <h1>TrueDoc</h1>
          </div>

          <nav className="nav-tabs">
            <button
              className={view === 'upload' || view === 'status' ? 'active' : ''}
              onClick={() => setView('upload')}
            >
              Verify Document
            </button>
            <button
              className={view === 'admin' ? 'active' : ''}
              onClick={() => setView('admin')}
            >
              Admin Dashboard
            </button>
          </nav>

          <div className="user-info">
            <User size={20} />
            <span>{user?.uid?.slice(-6) || 'Guest'}</span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="app-main">
        {view === 'admin' ? (
          <AdminDashboard />
        ) : view === 'status' && currentVerification ? (
          <div className="verification-container">
            <VerificationStatus
              verificationId={currentVerification.verificationId}
              onComplete={handleVerificationComplete}
            />

            {verificationResult && (
              <div className="result-card">
                {verificationResult.status === 'success' && (
                  <div className="result-content success">
                    <CheckCircle size={48} />
                    <h2>Verification Successful!</h2>
                    <p>Your document has been verified successfully.</p>
                    <p className="privacy-note">
                      Your document images have been securely deleted.
                    </p>
                  </div>
                )}

                {verificationResult.status === 'failed' && (
                  <div className="result-content error">
                    <XCircle size={48} />
                    <h2>Verification Failed</h2>
                    <p>{verificationResult.data?.reason || 'Please try again with a clearer image.'}</p>
                  </div>
                )}

                {verificationResult.status === 'review' && (
                  <div className="result-content warning">
                    <AlertTriangle size={48} />
                    <h2>Manual Review Required</h2>
                    <p>Your document requires manual review by our team.</p>
                    <p>We'll notify you within 24 hours.</p>
                  </div>
                )}

                <button className="btn-primary" onClick={handleStartNew}>
                  Start New Verification
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="upload-container">
            <DocumentUpload onVerificationStart={handleVerificationStart} />

            {/* Features Section */}
            <div className="features-grid">
              <div className="feature-card">
                <div className="feature-icon">
                  <Shield size={24} />
                </div>
                <h3>Privacy First</h3>
                <p>Documents are deleted immediately after verification</p>
              </div>

              <div className="feature-card">
                <div className="feature-icon">
                  <CheckCircle size={24} />
                </div>
                <h3>Instant Results</h3>
                <p>Get verification results in under 30 seconds</p>
              </div>

              <div className="feature-card">
                <div className="feature-icon">
                  <AlertTriangle size={24} />
                </div>
                <h3>Fraud Detection</h3>
                <p>AI-powered checks for document authenticity</p>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="app-footer">
        <p>Powered by TrueDoc - AI Document Verification System</p>
        <p className="footer-note">
          Your privacy is our priority. All documents are processed securely and deleted after verification.
        </p>
      </footer>
    </div>
  );
}

export default App;
