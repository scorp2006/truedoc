const admin = require('firebase-admin');

async function cleanupOldImages() {
  const storage = admin.storage();
  const db = admin.firestore();

  try {
    // Get all verifications older than 30 days that still have images
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const snapshot = await db.collection('verifications')
      .where('createdAt', '<', thirtyDaysAgo)
      .where('checks.imageDeleted.status', '!=', 'done')
      .get();

    console.log(`Found ${snapshot.size} old verifications with images to clean up`);

    for (const doc of snapshot.docs) {
      const data = doc.data();
      const { userId, jobId, docType, hasSelfie } = data;

      try {
        // Delete document image
        const documentPath = `uploads/${userId}/${jobId}/${docType}_original.jpg`;
        await storage.bucket().file(documentPath).delete();
        console.log(`Deleted old document: ${documentPath}`);

        // Delete selfie if exists
        if (hasSelfie) {
          const selfiePath = `uploads/${userId}/${jobId}/selfie.jpg`;
          await storage.bucket().file(selfiePath).delete();
          console.log(`Deleted old selfie: ${selfiePath}`);
        }

        // Update Firestore
        await doc.ref.update({
          'checks.imageDeleted': {
            status: 'done',
            timestamp: admin.firestore.FieldValue.serverTimestamp(),
            cleanedBy: 'scheduled-cleanup'
          }
        });

      } catch (error) {
        console.error(`Error cleaning up verification ${jobId}:`, error);
        // Continue with next verification
      }
    }

    console.log('Cleanup completed successfully');

  } catch (error) {
    console.error('Cleanup error:', error);
    throw error;
  }
}

module.exports = { cleanupOldImages };
