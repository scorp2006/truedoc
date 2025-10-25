import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getFunctions } from 'firebase/functions';

const firebaseConfig = {
  apiKey: "AIzaSyBzVkzLzwbNbgwMNesBUZZfeySk0Y3gzrQ",
  authDomain: "true-cd750.firebaseapp.com",
  projectId: "true-cd750",
  storageBucket: "true-cd750.firebasestorage.app",
  messagingSenderId: "35780223293",
  appId: "1:35780223293:web:1fe2a67909a6c7ce03e554",
  measurementId: "G-VPEXN1BLG8"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const functions = getFunctions(app);
export default app;
