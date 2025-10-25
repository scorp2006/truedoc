import React, { useState, useRef } from 'react';
import { storage, db, auth } from '../config/firebase';
import { ref, uploadBytes, deleteObject } from 'firebase/storage';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { runQualityChecks } from '../utils/imageQuality';
import { Upload, CheckCircle, AlertCircle, Camera, FileText } from 'lucide-react';
import './DocumentUpload.css';

const DOCUMENT_TYPES = [
  { value: 'passport', label: 'Passport', requiresSelfie: true },
  { value: 'nationalId', label: 'National ID', requiresSelfie: true },
  { value: 'driverLicense', label: 'Driver License', requiresSelfie: true },
  { value: 'utilityBill', label: 'Utility Bill', requiresSelfie: false }
];

const DocumentUpload = ({ onVerificationStart }) => {
  const [docType, setDocType] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [selfieFile, setSelfieFile] = useState(null);
  const [selfiePreview, setSelfiePreview] = useState(null);
  const [consent, setConsent] = useState(false);
  const [checking, setChecking] = useState(false);
  const [qualityResults, setQualityResults] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const fileInputRef = useRef(null);
  const selfieInputRef = useRef(null);

  const selectedDocType = DOCUMENT_TYPES.find(d => d.value === docType);

  const handleFileSelect = async (e) => {
    const selectedFile = e.target.files[0];
    if (!selectedFile) return;

    setFile(selectedFile);
    setPreview(URL.createObjectURL(selectedFile));
    setQualityResults(null);
    setError('');

    // Run quality checks
    setChecking(true);
    try {
      const results = await runQualityChecks(selectedFile);
      setQualityResults(results);

      if (!results.passed) {
        setError(results.messages.join('. '));
      }
    } catch (err) {
      console.error('Quality check error:', err);
      setError('Failed to analyze image quality');
    } finally {
      setChecking(false);
    }
  };

  const handleSelfieSelect = (e) => {
    const selectedFile = e.target.files[0];
    if (!selectedFile) return;

    setSelfieFile(selectedFile);
    setSelfiePreview(URL.createObjectURL(selectedFile));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!file || !docType || !consent) {
      setError('Please complete all required fields');
      return;
    }

    if (selectedDocType.requiresSelfie && !selfieFile) {
      setError('Selfie is required for this document type');
      return;
    }

    if (qualityResults && !qualityResults.passed) {
      setError('Please fix image quality issues before submitting');
      return;
    }

    setUploading(true);
    setError('');

    try {
      const user = auth.currentUser;
      if (!user) {
        throw new Error('Please sign in to continue');
      }

      const jobId = `${user.uid}_${Date.now()}`;

      // Upload document image
      const docRef = ref(storage, `uploads/${user.uid}/${jobId}/${docType}_original.jpg`);
      await uploadBytes(docRef, file);

      // Upload selfie if required
      let selfieRef = null;
      if (selfieFile) {
        selfieRef = ref(storage, `uploads/${user.uid}/${jobId}/selfie.jpg`);
        await uploadBytes(selfieRef, selfieFile);
      }

      // Create Firestore verification record
      const verificationData = {
        userId: user.uid,
        jobId,
        docType,
        status: 'pending',
        requiresSelfie: selectedDocType.requiresSelfie,
        hasSelfie: !!selfieFile,
        consentTimestamp: serverTimestamp(),
        createdAt: serverTimestamp(),
        checks: {
          clientQuality: {
            status: 'passed',
            timestamp: serverTimestamp()
          }
        }
      };

      const docRefDb = await addDoc(collection(db, 'verifications'), verificationData);

      // Clear form
      setFile(null);
      setPreview(null);
      setSelfieFile(null);
      setSelfiePreview(null);
      setDocType('');
      setConsent(false);
      setQualityResults(null);

      // Notify parent component
      onVerificationStart({ jobId, verificationId: docRefDb.id });

    } catch (err) {
      console.error('Upload error:', err);
      setError(err.message || 'Failed to upload document. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const canSubmit = docType && file && consent &&
    (!selectedDocType?.requiresSelfie || selfieFile) &&
    qualityResults?.passed &&
    !uploading;

  return (
    <div className="document-upload">
      <div className="upload-header">
        <FileText size={32} className="header-icon" />
        <h2>Document Verification</h2>
        <p>Upload your document for instant verification</p>
      </div>

      <form onSubmit={handleSubmit} className="upload-form">
        {/* Document Type Selection */}
        <div className="form-group">
          <label>Document Type *</label>
          <select
            value={docType}
            onChange={(e) => setDocType(e.target.value)}
            className="form-select"
            disabled={uploading}
          >
            <option value="">Select document type...</option>
            {DOCUMENT_TYPES.map(type => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </div>

        {/* Requirements Checklist */}
        {docType && (
          <div className="requirements-box">
            <h4>Requirements Checklist:</h4>
            <ul>
              <li><CheckCircle size={16} /> Clear, high-resolution photo (min 800x600)</li>
              <li><CheckCircle size={16} /> No glare or shadows</li>
              <li><CheckCircle size={16} /> All corners visible</li>
              <li><CheckCircle size={16} /> Text is readable</li>
              <li><CheckCircle size={16} /> Original unedited photo</li>
              {selectedDocType?.requiresSelfie && (
                <li><CheckCircle size={16} /> Selfie photo required</li>
              )}
            </ul>
          </div>
        )}

        {/* Document Upload */}
        {docType && (
          <div className="form-group">
            <label>Upload Document *</label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileSelect}
              className="file-input"
              disabled={uploading}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="upload-button"
              disabled={uploading}
            >
              <Upload size={20} />
              {file ? 'Change Document' : 'Choose File'}
            </button>

            {preview && (
              <div className="preview-container">
                <img src={preview} alt="Document preview" className="preview-image" />

                {checking && (
                  <div className="checking-overlay">
                    <div className="spinner"></div>
                    <p>Analyzing image quality...</p>
                  </div>
                )}

                {qualityResults && (
                  <div className={`quality-results ${qualityResults.passed ? 'success' : 'error'}`}>
                    {qualityResults.passed ? (
                      <>
                        <CheckCircle size={20} />
                        <span>Image quality: Good</span>
                      </>
                    ) : (
                      <>
                        <AlertCircle size={20} />
                        <div>
                          {qualityResults.messages.map((msg, idx) => (
                            <p key={idx}>{msg}</p>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {qualityResults?.warnings?.length > 0 && (
                  <div className="quality-warnings">
                    {qualityResults.warnings.map((warning, idx) => (
                      <p key={idx}>⚠️ {warning}</p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Selfie Upload */}
        {selectedDocType?.requiresSelfie && file && qualityResults?.passed && (
          <div className="form-group">
            <label>Upload Selfie *</label>
            <p className="helper-text">Take a clear photo of your face for verification</p>
            <input
              ref={selfieInputRef}
              type="file"
              accept="image/*"
              capture="user"
              onChange={handleSelfieSelect}
              className="file-input"
              disabled={uploading}
            />
            <button
              type="button"
              onClick={() => selfieInputRef.current?.click()}
              className="upload-button selfie-button"
              disabled={uploading}
            >
              <Camera size={20} />
              {selfieFile ? 'Retake Selfie' : 'Take Selfie'}
            </button>

            {selfiePreview && (
              <div className="preview-container selfie-preview">
                <img src={selfiePreview} alt="Selfie preview" className="preview-image" />
              </div>
            )}
          </div>
        )}

        {/* Consent */}
        {file && qualityResults?.passed && (!selectedDocType?.requiresSelfie || selfieFile) && (
          <div className="form-group consent-group">
            <label className="consent-label">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                disabled={uploading}
              />
              <span>
                I consent to temporary processing of this document for verification.
                Image will be securely deleted after verification.
              </span>
            </label>
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="error-message">
            <AlertCircle size={20} />
            <span>{error}</span>
          </div>
        )}

        {/* Submit Button */}
        <button
          type="submit"
          className="submit-button"
          disabled={!canSubmit}
        >
          {uploading ? (
            <>
              <div className="spinner-small"></div>
              Processing...
            </>
          ) : (
            <>
              <CheckCircle size={20} />
              Verify Document
            </>
          )}
        </button>
      </form>
    </div>
  );
};

export default DocumentUpload;
