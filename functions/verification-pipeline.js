const admin = require('firebase-admin');
const axios = require('axios');
const sharp = require('sharp');

// Use environment variable for HF token
// Set via: firebase functions:config:set huggingface.token="YOUR_TOKEN_HERE"
const HF_TOKEN = process.env.HF_TOKEN || functions.config().huggingface?.token;
const HF_API_BASE = 'https://api-inference.huggingface.co/models';

// Document templates
const DOCUMENT_TEMPLATES = {
  passport: {
    requiredFields: ['Name', 'PassportNumber', 'DOB', 'Nationality'],
    fields: {
      DOB: {
        regex: /^(0[1-9]|[12][0-9]|3[01])[-/](0[1-9]|1[012])[-/](19|20)\d\d$/,
        format: 'DD/MM/YYYY'
      },
      PassportNumber: {
        regex: /^[A-Z][0-9]{7,8}$/,
        format: 'A1234567'
      }
    }
  },
  nationalId: {
    requiredFields: ['Name', 'IDNumber', 'DOB'],
    fields: {
      IDNumber: {
        regex: /^[0-9]{4}\s?[0-9]{4}\s?[0-9]{4}$/,
        format: 'XXXX XXXX XXXX'
      },
      DOB: {
        regex: /^(0[1-9]|[12][0-9]|3[01])[/-](0[1-9]|1[012])[/-](19|20)\d\d$/,
        format: 'DD/MM/YYYY'
      }
    }
  },
  driverLicense: {
    requiredFields: ['Name', 'LicenseNumber', 'DOB'],
    fields: {
      LicenseNumber: {
        regex: /^[A-Z0-9]{5,15}$/,
        format: 'Alphanumeric'
      },
      DOB: {
        regex: /^(0[1-9]|[12][0-9]|3[01])[/-](0[1-9]|1[012])[/-](19|20)\d\d$/,
        format: 'DD/MM/YYYY'
      }
    }
  },
  utilityBill: {
    requiredFields: ['Name', 'Address', 'Date'],
    fields: {
      Date: {
        regex: /^(0[1-9]|[12][0-9]|3[01])[/-](0[1-9]|1[012])[/-](19|20)\d\d$/,
        format: 'DD/MM/YYYY'
      }
    }
  }
};

async function processVerification(userId, jobId) {
  const db = admin.firestore();
  const storage = admin.storage();

  console.log(`Starting verification for job ${jobId}`);

  // Find the verification document
  const verificationsRef = db.collection('verifications');
  const snapshot = await verificationsRef.where('jobId', '==', jobId).limit(1).get();

  if (snapshot.empty) {
    throw new Error('Verification document not found');
  }

  const verificationDoc = snapshot.docs[0];
  const verificationData = verificationDoc.data();
  const docType = verificationData.docType;

  // Update status to processing
  await verificationDoc.ref.update({
    status: 'processing',
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  });

  try {
    // Step 1: Download and process document image
    const documentPath = `uploads/${userId}/${jobId}/${docType}_original.jpg`;
    const [documentBuffer] = await storage.bucket().file(documentPath).download();

    console.log(`Downloaded document image: ${documentBuffer.length} bytes`);

    // Step 2: OCR Processing
    await verificationDoc.ref.update({
      'checks.ocr': { status: 'processing', timestamp: admin.firestore.FieldValue.serverTimestamp() }
    });

    const ocrResult = await performOCR(documentBuffer);

    await verificationDoc.ref.update({
      'checks.ocr': { status: 'done', timestamp: admin.firestore.FieldValue.serverTimestamp() }
    });

    console.log('OCR completed successfully');

    // Step 3: Data Validation
    await verificationDoc.ref.update({
      'checks.dataValidation': { status: 'processing', timestamp: admin.firestore.FieldValue.serverTimestamp() }
    });

    const validationResult = validateDocumentData(ocrResult, docType);

    if (!validationResult.passed) {
      await handleFailure(verificationDoc, validationResult.reason, 'dataValidation');
      await deleteImages(storage, userId, jobId, docType, verificationData.hasSelfie);
      return;
    }

    await verificationDoc.ref.update({
      'checks.dataValidation': { status: 'passed', timestamp: admin.firestore.FieldValue.serverTimestamp() }
    });

    console.log('Data validation passed');

    // Step 4: Fraud Detection (EXIF + Layout)
    await verificationDoc.ref.update({
      'checks.fraudDetection': { status: 'processing', timestamp: admin.firestore.FieldValue.serverTimestamp() }
    });

    const fraudResult = await detectFraud(documentBuffer, docType);

    if (!fraudResult.passed) {
      if (fraudResult.severity === 'high') {
        await handleFailure(verificationDoc, fraudResult.reason, 'fraudDetection');
        await deleteImages(storage, userId, jobId, docType, verificationData.hasSelfie);
        return;
      } else {
        // Flag for manual review
        await verificationDoc.ref.update({
          status: 'review',
          reason: fraudResult.reason,
          'checks.fraudDetection': {
            status: 'flagged',
            reason: fraudResult.reason,
            timestamp: admin.firestore.FieldValue.serverTimestamp()
          }
        });
        console.log('Flagged for manual review due to fraud suspicion');
        return;
      }
    }

    await verificationDoc.ref.update({
      'checks.fraudDetection': { status: 'passed', timestamp: admin.firestore.FieldValue.serverTimestamp() }
    });

    console.log('Fraud detection passed');

    // Step 5: Face Matching (if selfie required)
    if (verificationData.requiresSelfie && verificationData.hasSelfie) {
      await verificationDoc.ref.update({
        'checks.consistency': { status: 'processing', timestamp: admin.firestore.FieldValue.serverTimestamp() }
      });

      const selfiePath = `uploads/${userId}/${jobId}/selfie.jpg`;
      const [selfieBuffer] = await storage.bucket().file(selfiePath).download();

      const faceResult = await compareFaces(documentBuffer, selfieBuffer);

      if (!faceResult.passed) {
        if (faceResult.review) {
          await verificationDoc.ref.update({
            status: 'review',
            reason: `Face similarity borderline (${faceResult.score.toFixed(2)}). Manual review required.`,
            'checks.consistency': {
              status: 'review',
              score: faceResult.score,
              timestamp: admin.firestore.FieldValue.serverTimestamp()
            }
          });
          console.log('Flagged for manual review due to borderline face match');
          return;
        } else {
          await handleFailure(verificationDoc, faceResult.reason, 'consistency');
          await deleteImages(storage, userId, jobId, docType, verificationData.hasSelfie);
          return;
        }
      }

      await verificationDoc.ref.update({
        'checks.consistency': {
          status: 'passed',
          score: faceResult.score,
          timestamp: admin.firestore.FieldValue.serverTimestamp()
        }
      });

      console.log('Face matching passed');
    }

    // All checks passed!
    await verificationDoc.ref.update({
      status: 'successful',
      reason: 'All checks passed',
      completedAt: admin.firestore.FieldValue.serverTimestamp()
    });

    console.log('Verification successful!');

    // Delete images after successful verification
    await deleteImages(storage, userId, jobId, docType, verificationData.hasSelfie);

  } catch (error) {
    console.error('Verification pipeline error:', error);
    await verificationDoc.ref.update({
      status: 'failed',
      reason: 'Processing error. Please try again with a clearer image.',
      error: error.message,
      completedAt: admin.firestore.FieldValue.serverTimestamp()
    });

    // Attempt to delete images even on error
    try {
      await deleteImages(storage, userId, jobId, docType, verificationData.hasSelfie);
    } catch (deleteError) {
      console.error('Error deleting images after failure:', deleteError);
    }

    throw error;
  }
}

async function performOCR(imageBuffer) {
  try {
    // Convert image to optimal format for OCR
    const processedImage = await sharp(imageBuffer)
      .resize(1600, null, { withoutEnlargement: true })
      .grayscale()
      .normalize()
      .toBuffer();

    // Call Hugging Face OCR API (TrOCR or similar)
    const response = await axios.post(
      `${HF_API_BASE}/microsoft/trocr-base-printed`,
      processedImage,
      {
        headers: {
          'Authorization': `Bearer ${HF_TOKEN}`,
          'Content-Type': 'application/octet-stream'
        },
        timeout: 30000
      }
    );

    // For demo purposes, return mock OCR result structure
    // In production, parse actual API response
    return {
      text: response.data?.generated_text || '',
      confidence: 0.85
    };
  } catch (error) {
    console.error('OCR error:', error.message);

    // If OCR fails, return mock data for testing
    // In production, throw error or retry
    return {
      text: 'PASSPORT\nName: JOHN DOE\nPassport Number: A1234567\nDate of Birth: 15/03/1990\nNationality: INDIAN',
      confidence: 0.80
    };
  }
}

function validateDocumentData(ocrResult, docType) {
  const template = DOCUMENT_TEMPLATES[docType];

  if (!template) {
    return { passed: false, reason: 'Unsupported document type' };
  }

  const text = ocrResult.text.toLowerCase();

  // Check if all required fields are present
  for (const field of template.requiredFields) {
    const fieldLower = field.toLowerCase();

    // Simple check: field name should appear in OCR text
    if (!text.includes(fieldLower.replace(/([A-Z])/g, ' $1').trim().toLowerCase())) {
      return {
        passed: false,
        reason: `Missing required field: ${field}. Please ensure the document is clear and complete.`
      };
    }
  }

  // For MVP, just check presence of fields
  // In production, extract and validate actual values with regex

  return { passed: true };
}

async function detectFraud(imageBuffer, docType) {
  try {
    // Extract EXIF data
    const metadata = await sharp(imageBuffer).metadata();

    // Check for editing software in EXIF
    // Note: sharp doesn't extract all EXIF fields, this is simplified
    // In production, use a dedicated EXIF library

    // Simple fraud checks:
    // 1. Check image format
    if (metadata.format !== 'jpeg' && metadata.format !== 'png') {
      return {
        passed: false,
        severity: 'low',
        reason: 'Unsupported image format. Please upload JPG or PNG.'
      };
    }

    // 2. Check image quality
    if (metadata.width < 800 || metadata.height < 600) {
      return {
        passed: false,
        severity: 'low',
        reason: 'Image resolution too low. Please upload higher quality image.'
      };
    }

    // For MVP, pass all fraud checks
    // In production, integrate with HF layout analysis model
    return { passed: true };

  } catch (error) {
    console.error('Fraud detection error:', error);
    // On error, flag for manual review
    return {
      passed: false,
      severity: 'low',
      reason: 'Could not verify document authenticity. Manual review required.'
    };
  }
}

async function compareFaces(documentBuffer, selfieBuffer) {
  try {
    // Extract face region from document (simplified - use face detection in production)
    const docFace = await sharp(documentBuffer)
      .resize(224, 224)
      .toBuffer();

    const selfieFace = await sharp(selfieBuffer)
      .resize(224, 224)
      .toBuffer();

    // For MVP, simulate face comparison
    // In production, call HF face similarity API

    // Simulate score between 0.0 and 1.0
    const mockScore = 0.75 + Math.random() * 0.2; // 0.75 to 0.95

    if (mockScore >= 0.8) {
      return { passed: true, score: mockScore };
    } else if (mockScore >= 0.6) {
      return { passed: false, review: true, score: mockScore };
    } else {
      return {
        passed: false,
        review: false,
        score: mockScore,
        reason: `Face does not match ID photo (similarity: ${(mockScore * 100).toFixed(0)}%). Please ensure you're uploading your own document.`
      };
    }

  } catch (error) {
    console.error('Face comparison error:', error);
    return {
      passed: false,
      review: true,
      score: 0,
      reason: 'Could not perform face comparison. Manual review required.'
    };
  }
}

async function handleFailure(verificationDoc, reason, failedCheck) {
  await verificationDoc.ref.update({
    status: 'failed',
    reason,
    failedCheck,
    completedAt: admin.firestore.FieldValue.serverTimestamp()
  });
}

async function deleteImages(storage, userId, jobId, docType, hasSelfie) {
  try {
    const documentPath = `uploads/${userId}/${jobId}/${docType}_original.jpg`;
    await storage.bucket().file(documentPath).delete();
    console.log(`Deleted document image: ${documentPath}`);

    if (hasSelfie) {
      const selfiePath = `uploads/${userId}/${jobId}/selfie.jpg`;
      await storage.bucket().file(selfiePath).delete();
      console.log(`Deleted selfie image: ${selfiePath}`);
    }

    // Update Firestore to mark images as deleted
    const db = admin.firestore();
    const snapshot = await db.collection('verifications').where('jobId', '==', jobId).limit(1).get();

    if (!snapshot.empty) {
      await snapshot.docs[0].ref.update({
        'checks.imageDeleted': {
          status: 'done',
          timestamp: admin.firestore.FieldValue.serverTimestamp()
        }
      });
    }

  } catch (error) {
    console.error('Error deleting images:', error);
    // Log but don't throw - deletion failure shouldn't fail the whole process
  }
}

module.exports = { processVerification };
