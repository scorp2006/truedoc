# TrueDoc - AI-Powered Document Verification System

A comprehensive document verification system with AI-powered OCR, fraud detection, and real-time status tracking.

## Features

- **Document Upload**: Support for Passport, National ID, Driver's License, and Utility Bills
- **Client-Side Quality Checks**: Instant feedback on image quality, resolution, and EXIF data
- **AI-Powered Verification**:
  - OCR text extraction
  - Data validation against templates
  - Fraud detection (EXIF analysis, layout validation)
  - Face matching (selfie vs document photo)
- **Real-Time Status Updates**: Firebase real-time sync for instant progress feedback
- **Admin Dashboard**: Manual review workflow with detailed verification information
- **Privacy-First**: Automatic image deletion after processing
- **Responsive UI**: Modern, clean interface optimized for mobile and desktop

## Tech Stack

### Frontend
- **React 18** with Vite
- **Firebase SDK** (Auth, Firestore, Storage)
- **React Webcam** for selfie capture
- **Exifr** for EXIF analysis
- **Lucide React** for icons

### Backend
- **Firebase Cloud Functions** (Node.js 18)
- **Firebase Firestore** for data storage
- **Firebase Storage** for temporary image storage
- **Hugging Face API** for AI processing
- **Sharp** for image processing

## Quick Start

### Prerequisites
- Node.js 18+
- Firebase CLI: `npm install -g firebase-tools`
- Firebase project (already configured: true-cd750)

### Installation

1. **Install frontend dependencies**:
```bash
npm install
```

2. **Install Cloud Functions dependencies**:
```bash
cd functions
npm install
cd ..
```

### Development

1. **Start the frontend development server**:
```bash
npm run dev
```
The app will open at http://localhost:3000

2. **Start Firebase emulators** (optional, for local testing):
```bash
firebase emulators:start
```

### Deployment

1. **Build the frontend**:
```bash
npm run build
```

2. **Deploy to Firebase**:
```bash
firebase deploy
```

This will deploy:
- Hosting (frontend)
- Cloud Functions (backend)
- Firestore rules
- Storage rules

## Project Structure

```
├── src/
│   ├── components/
│   │   ├── DocumentUpload.jsx      # Document upload with quality checks
│   │   ├── VerificationStatus.jsx  # Real-time status tracking
│   │   └── AdminDashboard.jsx      # Admin review interface
│   ├── config/
│   │   └── firebase.js             # Firebase configuration
│   ├── utils/
│   │   └── imageQuality.js         # Client-side quality checks
│   ├── App.jsx                     # Main app component
│   └── main.jsx                    # Entry point
│
├── functions/
│   ├── index.js                    # Cloud Functions entry
│   ├── verification-pipeline.js   # Main verification logic
│   └── cleanup.js                  # Scheduled image cleanup
│
├── firestore.rules                 # Firestore security rules
├── storage.rules                   # Storage security rules
├── firebase.json                   # Firebase configuration
└── README.md
```

## How It Works

### User Flow

1. **Document Upload**:
   - User selects document type
   - Uploads document image
   - Takes selfie (if required)
   - Provides consent

2. **Client-Side Validation**:
   - Resolution check (min 800x600)
   - File size check (max 8MB)
   - EXIF check for editing software
   - Blur detection using Laplacian variance

3. **Server-Side Processing**:
   - **OCR**: Extract text from document
   - **Data Validation**: Verify required fields and formats
   - **Fraud Detection**: Check EXIF metadata and layout
   - **Face Matching**: Compare selfie to document photo

4. **Result**:
   - ✅ **Success**: All checks passed
   - ❌ **Failed**: Specific reason provided
   - ⚠️ **Manual Review**: Borderline cases flagged for admin

5. **Cleanup**: Images automatically deleted after processing

### Admin Review

Admins can:
- View all verifications with filters (status, date, document type)
- Review flagged cases with full context
- Approve, reject, or request reupload
- Add notes for audit trail

## Configuration

### Hugging Face API

The system uses Hugging Face Inference API for AI processing. Configure your token:

**Option 1: Firebase Functions Config (Recommended)**
```bash
firebase functions:config:set huggingface.token="YOUR_HF_TOKEN_HERE"
```

**Option 2: Environment Variable**
```bash
export HF_TOKEN="YOUR_HF_TOKEN_HERE"
```

Get your token from: https://huggingface.co/settings/tokens

### Document Templates

Document validation templates are defined in `functions/verification-pipeline.js`. You can customize required fields and validation patterns:

```javascript
const DOCUMENT_TEMPLATES = {
  passport: {
    requiredFields: ['Name', 'PassportNumber', 'DOB', 'Nationality'],
    fields: {
      DOB: { regex: /.../, format: 'DD/MM/YYYY' }
    }
  }
}
```

## Security

### Firestore Rules
- Users can only read/write their own verifications
- Admin actions require custom claims
- Audit logs are immutable

### Storage Rules
- Users can only upload to their own directory
- 8MB file size limit
- Images-only restriction
- No read access (privacy)

### Privacy
- Images processed in-memory only
- Automatic deletion after verification
- No PII stored in Firestore
- Scheduled cleanup for old files

## Environment Variables

All sensitive configuration is handled through:
- Firebase configuration (already set up)
- Hugging Face token (in Cloud Functions)
- No additional .env files needed

## Monitoring

View Cloud Functions logs:
```bash
firebase functions:log
```

View Firestore data:
```bash
firebase firestore:data
```

## Troubleshooting

### Images not uploading
- Check Storage rules are deployed: `firebase deploy --only storage`
- Verify user is authenticated
- Check file size < 8MB

### Verification stuck in "processing"
- Check Cloud Functions logs: `firebase functions:log`
- Verify Hugging Face API token is valid
- Check function timeout limits

### Real-time updates not working
- Verify Firestore rules: `firebase deploy --only firestore:rules`
- Check browser console for errors
- Ensure user has read access to their verification doc

## Performance

- **Client-side checks**: < 2 seconds
- **End-to-end verification**: < 30 seconds (target)
- **OCR processing**: ~15 seconds
- **Face matching**: ~8 seconds
- **Image deletion**: Immediate

## Cost Estimation

Per 1,000 verifications:
- **Storage**: ~$0.026 (temp storage, auto-deleted)
- **Cloud Functions**: ~$0.40 (compute time)
- **Firestore**: ~$0.06 (reads/writes)
- **Hugging Face API**: ~$0-5 (depends on tier)
- **Total**: **< $0.50 per verification**

## Future Enhancements

See PRD for detailed roadmap. Key items:
- Production Hugging Face API integration
- Advanced fraud detection (deepfake, template matching)
- Multi-language support
- Email notifications
- Analytics dashboard
- Batch processing
- API for third-party integration

## Support

For issues or questions:
1. Check Cloud Functions logs
2. Review Firestore security rules
3. Verify Firebase configuration
4. Check browser console for frontend errors

## License

Private project - All rights reserved

---

**Built with TrueDoc** - Privacy-first document verification
