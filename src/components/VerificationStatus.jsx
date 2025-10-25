import React, { useEffect, useState } from 'react';
import { db } from '../config/firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import { CheckCircle, XCircle, Clock, AlertTriangle, Loader } from 'lucide-react';
import './VerificationStatus.css';

const STAGES = [
  { key: 'pending', label: 'Submitted', icon: Clock },
  { key: 'ocr', label: 'OCR Processing', icon: Loader },
  { key: 'dataValidation', label: 'Data Validation', icon: Loader },
  { key: 'fraudDetection', label: 'Fraud Check', icon: Loader },
  { key: 'consistency', label: 'Face Matching', icon: Loader },
  { key: 'complete', label: 'Complete', icon: CheckCircle }
];

const VerificationStatus = ({ verificationId, onComplete }) => {
  const [verification, setVerification] = useState(null);
  const [loading, setLoading] = useState(true);
  const [currentStage, setCurrentStage] = useState(0);

  useEffect(() => {
    if (!verificationId) return;

    const unsubscribe = onSnapshot(
      doc(db, 'verifications', verificationId),
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          setVerification(data);
          setLoading(false);

          // Update current stage based on status
          if (data.status === 'successful') {
            setCurrentStage(STAGES.length - 1);
            if (onComplete) {
              setTimeout(() => onComplete('success', data), 2000);
            }
          } else if (data.status === 'failed') {
            if (onComplete) {
              setTimeout(() => onComplete('failed', data), 2000);
            }
          } else if (data.status === 'review') {
            if (onComplete) {
              setTimeout(() => onComplete('review', data), 2000);
            }
          } else {
            // Calculate stage based on completed checks
            const checks = data.checks || {};
            let stage = 1; // Start after "Submitted"

            if (checks.ocr?.status === 'done') stage = 2;
            if (checks.dataValidation?.status === 'passed') stage = 3;
            if (checks.fraudDetection?.status === 'passed') stage = 4;
            if (checks.consistency?.status === 'passed') stage = 5;

            setCurrentStage(stage);
          }
        }
      },
      (error) => {
        console.error('Error listening to verification:', error);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [verificationId, onComplete]);

  if (loading) {
    return (
      <div className="verification-status loading">
        <Loader size={40} className="spinner-icon" />
        <p>Loading verification status...</p>
      </div>
    );
  }

  if (!verification) {
    return (
      <div className="verification-status error">
        <XCircle size={40} />
        <p>Verification not found</p>
      </div>
    );
  }

  const getStageStatus = (index) => {
    if (verification.status === 'failed') {
      return index < currentStage ? 'completed' : index === currentStage ? 'failed' : 'pending';
    }
    if (index < currentStage) return 'completed';
    if (index === currentStage) return 'active';
    return 'pending';
  };

  return (
    <div className="verification-status">
      <div className="status-header">
        <h2>Verification in Progress</h2>
        <p>Please wait while we verify your document...</p>
      </div>

      {/* Progress Bar */}
      <div className="progress-container">
        <div
          className="progress-bar"
          style={{
            width: `${(currentStage / (STAGES.length - 1)) * 100}%`
          }}
        />
      </div>

      {/* Stages */}
      <div className="stages-container">
        {STAGES.map((stage, index) => {
          const status = getStageStatus(index);
          const Icon = stage.icon;

          return (
            <div
              key={stage.key}
              className={`stage ${status}`}
            >
              <div className="stage-icon">
                {status === 'completed' ? (
                  <CheckCircle size={24} />
                ) : status === 'failed' ? (
                  <XCircle size={24} />
                ) : status === 'active' ? (
                  <Loader size={24} className="spinner-icon" />
                ) : (
                  <Clock size={24} />
                )}
              </div>
              <div className="stage-label">{stage.label}</div>
              {status === 'active' && (
                <div className="stage-pulse"></div>
              )}
            </div>
          );
        })}
      </div>

      {/* Status Messages */}
      {verification.status === 'processing' && (
        <div className="status-message info">
          <Loader size={20} className="spinner-icon" />
          <span>Processing your document... This usually takes less than 30 seconds.</span>
        </div>
      )}

      {verification.status === 'review' && (
        <div className="status-message warning">
          <AlertTriangle size={20} />
          <div>
            <strong>Manual Review Required</strong>
            <p>{verification.reason || 'Your document requires manual review. Our team will verify it within 24 hours.'}</p>
          </div>
        </div>
      )}

      {verification.status === 'successful' && (
        <div className="status-message success">
          <CheckCircle size={20} />
          <div>
            <strong>Verification Successful!</strong>
            <p>Your document has been verified successfully. You may proceed.</p>
          </div>
        </div>
      )}

      {verification.status === 'failed' && (
        <div className="status-message error">
          <XCircle size={20} />
          <div>
            <strong>Verification Failed</strong>
            <p>{verification.reason || 'We could not verify your document. Please try again with a clearer image.'}</p>
          </div>
        </div>
      )}

      {/* Image Deletion Confirmation */}
      {verification.checks?.imageDeleted?.status === 'done' && (
        <div className="deletion-notice">
          <CheckCircle size={16} />
          <span>Your document has been securely deleted</span>
        </div>
      )}
    </div>
  );
};

export default VerificationStatus;
