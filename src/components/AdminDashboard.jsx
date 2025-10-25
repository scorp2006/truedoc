import React, { useEffect, useState } from 'react';
import { db, storage } from '../config/firebase';
import { collection, query, where, orderBy, onSnapshot, doc, updateDoc, addDoc, serverTimestamp } from 'firebase/firestore';
import { ref, getDownloadURL } from 'firebase/storage';
import { Filter, Search, CheckCircle, XCircle, RefreshCw, AlertCircle } from 'lucide-react';
import './AdminDashboard.css';

const AdminDashboard = () => {
  const [verifications, setVerifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [selectedVerification, setSelectedVerification] = useState(null);
  const [imageUrls, setImageUrls] = useState({});
  const [reviewNotes, setReviewNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let q;

    if (filter === 'all') {
      q = query(
        collection(db, 'verifications'),
        orderBy('createdAt', 'desc')
      );
    } else {
      q = query(
        collection(db, 'verifications'),
        where('status', '==', filter),
        orderBy('createdAt', 'desc')
      );
    }

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setVerifications(data);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [filter]);

  const loadImages = async (verification) => {
    try {
      const urls = {};

      // Load document image
      try {
        const docUrl = await getDownloadURL(
          ref(storage, `uploads/${verification.userId}/${verification.jobId}/${verification.docType}_original.jpg`)
        );
        urls.document = docUrl;
      } catch (err) {
        console.log('Document image not found or deleted');
      }

      // Load selfie if exists
      if (verification.hasSelfie) {
        try {
          const selfieUrl = await getDownloadURL(
            ref(storage, `uploads/${verification.userId}/${verification.jobId}/selfie.jpg`)
          );
          urls.selfie = selfieUrl;
        } catch (err) {
          console.log('Selfie not found or deleted');
        }
      }

      setImageUrls(urls);
    } catch (error) {
      console.error('Error loading images:', error);
    }
  };

  const handleViewDetails = (verification) => {
    setSelectedVerification(verification);
    setReviewNotes('');
    loadImages(verification);
  };

  const handleReview = async (action, customReason = '') => {
    if (!selectedVerification) return;

    if (!reviewNotes.trim() && action !== 'approve') {
      alert('Please add review notes');
      return;
    }

    setSubmitting(true);

    try {
      const updates = {
        status: action === 'approve' ? 'successful' : action === 'reject' ? 'failed' : 'review',
        reviewedAt: serverTimestamp(),
        reviewAction: action
      };

      if (action === 'reject' && customReason) {
        updates.reason = customReason;
      }

      // Update verification document
      await updateDoc(doc(db, 'verifications', selectedVerification.id), updates);

      // Create audit log
      await addDoc(collection(db, 'reviewActions'), {
        verificationId: selectedVerification.id,
        action,
        notes: reviewNotes,
        timestamp: serverTimestamp()
      });

      alert(`Verification ${action}d successfully`);
      setSelectedVerification(null);
      setReviewNotes('');
      setImageUrls({});
    } catch (error) {
      console.error('Review error:', error);
      alert('Failed to process review');
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return 'N/A';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  };

  const getStatusBadge = (status) => {
    const badges = {
      pending: { label: 'Pending', class: 'warning' },
      processing: { label: 'Processing', class: 'info' },
      successful: { label: 'Successful', class: 'success' },
      failed: { label: 'Failed', class: 'error' },
      review: { label: 'Review', class: 'warning' }
    };
    const badge = badges[status] || { label: status, class: 'default' };
    return <span className={`status-badge ${badge.class}`}>{badge.label}</span>;
  };

  const filteredCount = verifications.length;
  const reviewCount = verifications.filter(v => v.status === 'review' || v.status === 'failed').length;

  return (
    <div className="admin-dashboard">
      <div className="dashboard-header">
        <h1>Admin Review Dashboard</h1>
        <div className="header-stats">
          <div className="stat">
            <span className="stat-label">Total</span>
            <span className="stat-value">{filteredCount}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Need Review</span>
            <span className="stat-value highlight">{reviewCount}</span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="filters-bar">
        <div className="filter-buttons">
          <button
            className={filter === 'all' ? 'active' : ''}
            onClick={() => setFilter('all')}
          >
            All
          </button>
          <button
            className={filter === 'review' ? 'active' : ''}
            onClick={() => setFilter('review')}
          >
            Review
          </button>
          <button
            className={filter === 'failed' ? 'active' : ''}
            onClick={() => setFilter('failed')}
          >
            Failed
          </button>
          <button
            className={filter === 'successful' ? 'active' : ''}
            onClick={() => setFilter('successful')}
          >
            Successful
          </button>
        </div>
      </div>

      {/* Verifications Table */}
      <div className="table-container">
        {loading ? (
          <div className="loading-state">
            <div className="spinner"></div>
            <p>Loading verifications...</p>
          </div>
        ) : verifications.length === 0 ? (
          <div className="empty-state">
            <AlertCircle size={40} />
            <p>No verifications found</p>
          </div>
        ) : (
          <table className="verifications-table">
            <thead>
              <tr>
                <th>Job ID</th>
                <th>Document Type</th>
                <th>Status</th>
                <th>Submitted</th>
                <th>Reason</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {verifications.map(verification => (
                <tr key={verification.id}>
                  <td className="mono">{verification.jobId.slice(-8)}</td>
                  <td className="capitalize">{verification.docType}</td>
                  <td>{getStatusBadge(verification.status)}</td>
                  <td>{formatDate(verification.createdAt)}</td>
                  <td className="reason-cell">{verification.reason || '-'}</td>
                  <td>
                    <button
                      className="btn-view"
                      onClick={() => handleViewDetails(verification)}
                    >
                      View Details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Review Modal */}
      {selectedVerification && (
        <div className="modal-overlay" onClick={() => setSelectedVerification(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Review Verification</h2>
              <button className="close-btn" onClick={() => setSelectedVerification(null)}>×</button>
            </div>

            <div className="modal-body">
              {/* Verification Info */}
              <div className="info-section">
                <h3>Verification Details</h3>
                <div className="info-grid">
                  <div className="info-item">
                    <span className="label">Job ID:</span>
                    <span className="value mono">{selectedVerification.jobId}</span>
                  </div>
                  <div className="info-item">
                    <span className="label">Document Type:</span>
                    <span className="value capitalize">{selectedVerification.docType}</span>
                  </div>
                  <div className="info-item">
                    <span className="label">Status:</span>
                    {getStatusBadge(selectedVerification.status)}
                  </div>
                  <div className="info-item">
                    <span className="label">Submitted:</span>
                    <span className="value">{formatDate(selectedVerification.createdAt)}</span>
                  </div>
                </div>
              </div>

              {/* Images */}
              <div className="images-section">
                <h3>Images</h3>
                <div className="images-grid">
                  {imageUrls.document ? (
                    <div className="image-box">
                      <h4>Document</h4>
                      <img src={imageUrls.document} alt="Document" />
                    </div>
                  ) : (
                    <div className="image-box empty">
                      <p>Document image deleted</p>
                    </div>
                  )}

                  {selectedVerification.hasSelfie && (
                    imageUrls.selfie ? (
                      <div className="image-box">
                        <h4>Selfie</h4>
                        <img src={imageUrls.selfie} alt="Selfie" />
                      </div>
                    ) : (
                      <div className="image-box empty">
                        <p>Selfie image deleted</p>
                      </div>
                    )
                  )}
                </div>
              </div>

              {/* Checks Results */}
              {selectedVerification.checks && (
                <div className="checks-section">
                  <h3>Automated Checks</h3>
                  <div className="checks-list">
                    {Object.entries(selectedVerification.checks).map(([key, check]) => (
                      <div key={key} className="check-item">
                        <span className="check-name">{key}</span>
                        <span className={`check-status ${check.status}`}>
                          {check.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Review Notes */}
              <div className="notes-section">
                <h3>Review Notes *</h3>
                <textarea
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Add notes about your review decision (min 10 characters)..."
                  rows={4}
                  className="notes-textarea"
                />
              </div>

              {/* Action Buttons */}
              <div className="modal-actions">
                <button
                  className="btn-approve"
                  onClick={() => handleReview('approve')}
                  disabled={submitting || reviewNotes.length < 10}
                >
                  <CheckCircle size={18} />
                  Approve
                </button>
                <button
                  className="btn-reject"
                  onClick={() => handleReview('reject', 'Rejected by admin review')}
                  disabled={submitting || reviewNotes.length < 10}
                >
                  <XCircle size={18} />
                  Reject
                </button>
                <button
                  className="btn-reupload"
                  onClick={() => handleReview('reupload', 'Please reupload a clearer document')}
                  disabled={submitting || reviewNotes.length < 10}
                >
                  <RefreshCw size={18} />
                  Request Reupload
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
