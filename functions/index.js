const functions = require('firebase-functions');
const admin = require('firebase-admin');
const { processVerification } = require('./verification-pipeline');
const { cleanupOldImages } = require('./cleanup');

admin.initializeApp();

// Main verification function - triggered on Storage upload
exports.onDocumentUpload = functions.storage.object().onFinalize(async (object) => {
  const filePath = object.name;

  // Only process files in uploads/ directory
  if (!filePath.startsWith('uploads/')) {
    console.log('Ignoring file outside uploads directory:', filePath);
    return null;
  }

  // Extract jobId from path: uploads/{userId}/{jobId}/{filename}
  const pathParts = filePath.split('/');
  if (pathParts.length < 4) {
    console.log('Invalid file path structure:', filePath);
    return null;
  }

  const userId = pathParts[1];
  const jobId = pathParts[2];
  const filename = pathParts[3];

  console.log(`Processing upload: ${filename} for job ${jobId}`);

  // Only trigger on document upload (not selfie)
  if (filename.includes('_original.jpg')) {
    try {
      await processVerification(userId, jobId);
    } catch (error) {
      console.error('Verification error:', error);

      // Update Firestore with error
      const db = admin.firestore();
      const verificationsRef = db.collection('verifications');
      const snapshot = await verificationsRef.where('jobId', '==', jobId).limit(1).get();

      if (!snapshot.empty) {
        await snapshot.docs[0].ref.update({
          status: 'failed',
          reason: 'Processing error. Please try again.',
          error: error.message,
          completedAt: admin.firestore.FieldValue.serverTimestamp()
        });
      }
    }
  }

  return null;
});

// Scheduled cleanup function - runs daily
exports.scheduledCleanup = functions.pubsub
  .schedule('every 24 hours')
  .onRun(async (context) => {
    console.log('Running scheduled cleanup');
    await cleanupOldImages();
    return null;
  });

// Manual review notifier
exports.onReviewRequired = functions.firestore
  .document('verifications/{verificationId}')
  .onUpdate(async (change, context) => {
    const newData = change.after.data();
    const oldData = change.before.data();

    // Check if status changed to 'review'
    if (newData.status === 'review' && oldData.status !== 'review') {
      console.log(`Verification ${context.params.verificationId} requires manual review`);

      // Here you would send notifications to admins
      // For now, just log it
      // In production, integrate with email service or push notifications
    }

    return null;
  });
