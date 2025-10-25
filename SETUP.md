# Quick Setup Guide

Follow these steps to get TrueDoc up and running quickly!

## Prerequisites

Make sure you have:
- ✅ Node.js 18 or higher installed
- ✅ npm or yarn package manager
- ✅ Firebase CLI installed globally: `npm install -g firebase-tools`

## Step-by-Step Setup

### 1. Install Dependencies

```bash
# Install frontend dependencies
npm install

# Install Cloud Functions dependencies
cd functions
npm install
cd ..
```

### 2. Firebase Login

```bash
firebase login
```

This will open your browser to authenticate with Firebase.

### 3. Deploy Firebase Security Rules

```bash
firebase deploy --only firestore:rules,storage:rules,firestore:indexes
```

This sets up:
- Firestore security rules
- Storage security rules
- Database indexes

### 4. Deploy Cloud Functions

```bash
firebase deploy --only functions
```

This deploys the verification pipeline to Firebase Cloud Functions.

### 5. Start Development Server

```bash
npm run dev
```

Your app will open at http://localhost:3000

## Testing the System

### Test Document Upload

1. Go to http://localhost:3000
2. Select a document type (e.g., "Passport")
3. Upload a clear image of a document
4. If it's a passport/ID/license, take a selfie
5. Check the consent box
6. Click "Verify Document"
7. Watch the real-time status updates!

### Test Admin Dashboard

1. Click "Admin Dashboard" in the navigation
2. View all verifications
3. Filter by status (Review, Failed, Successful)
4. Click "View Details" on any verification
5. Add review notes and approve/reject

## Production Deployment

When you're ready to deploy to production:

```bash
# Build the frontend
npm run build

# Deploy everything to Firebase
firebase deploy
```

This deploys:
- ✅ Frontend (Firebase Hosting)
- ✅ Cloud Functions
- ✅ Security rules
- ✅ Database indexes

Your app will be live at: https://true-cd750.web.app

## Configuration

### Hugging Face API Token

You need to configure your Hugging Face API token:

**Step 1: Get your token**
- Go to: https://huggingface.co/settings/tokens
- Create a new token (read access is sufficient)

**Step 2: Set the token**

**Option A: Firebase Functions Config (Recommended)**
```bash
firebase functions:config:set huggingface.token="YOUR_HF_TOKEN_HERE"
```

**Option B: Environment Variable (Local Development)**
```bash
export HF_TOKEN="YOUR_HF_TOKEN_HERE"
```

The code automatically uses either source:
```javascript
const HF_TOKEN = process.env.HF_TOKEN || functions.config().huggingface?.token;
```

### Firebase Configuration

Already configured in `src/config/firebase.js` with your project credentials.

## Troubleshooting

### "Permission denied" errors

Make sure you've deployed the security rules:
```bash
firebase deploy --only firestore:rules,storage:rules
```

### Functions not triggering

Check the Cloud Functions logs:
```bash
firebase functions:log
```

### Images not uploading

1. Check you're authenticated (should auto-login)
2. Verify file size < 8MB
3. Check Storage rules are deployed

### Real-time updates not working

1. Open browser console
2. Check for Firebase errors
3. Verify Firestore rules allow reads

## Common Commands

```bash
# Start development
npm run dev

# Build for production
npm run build

# Deploy everything
firebase deploy

# Deploy only functions
firebase deploy --only functions

# Deploy only hosting
firebase deploy --only hosting

# View function logs
firebase functions:log

# View firestore data
firebase firestore:data

# Start Firebase emulators
firebase emulators:start
```

## What's Next?

1. **Test thoroughly**: Upload various document types
2. **Check admin dashboard**: Review flagged verifications
3. **Monitor costs**: Check Firebase console for usage
4. **Customize templates**: Edit document validation in `functions/verification-pipeline.js`
5. **Add notifications**: Integrate email/SMS for results

## Getting Help

If you encounter issues:

1. Check `README.md` for detailed documentation
2. Review Cloud Functions logs: `firebase functions:log`
3. Check browser console for frontend errors
4. Verify all dependencies are installed
5. Ensure Firebase project is set up correctly

## Production Checklist

Before going live:

- [ ] Move API keys to environment variables
- [ ] Set up Firebase billing (Blaze plan)
- [ ] Configure custom domain
- [ ] Set up monitoring and alerts
- [ ] Add email notifications
- [ ] Test with real documents
- [ ] Review security rules
- [ ] Set up backup strategy
- [ ] Configure error tracking (Sentry, etc.)
- [ ] Load test the system

---

**You're all set!** 🚀

Start the dev server and begin verifying documents!
