import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithPopup,
  signInWithRedirect,
  signInAnonymously,
  signOut,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  verifyPasswordResetCode,
  confirmPasswordReset,
  updateProfile,
  signInWithPhoneNumber,
  type User
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  query,
  where,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  Timestamp
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'demo',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'demo.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'demo-project',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'demo.appspot.com',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '000000000000',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:000000000000:web:demo'
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let recaptchaVerifier: RecaptchaVerifier | null = null;
let phoneConfirmation: any = null;

async function signInWithGoogle() {
  if (!import.meta.env.VITE_FIREBASE_API_KEY || import.meta.env.VITE_FIREBASE_API_KEY === 'demo') {
    throw new Error('Missing Firebase config. Set VITE_FIREBASE_API_KEY and related VITE_FIREBASE_* values.');
  }

  const provider = new GoogleAuthProvider();
  try {
    return await signInWithPopup(auth, provider);
  } catch (error: any) {
    if (error?.code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw error;
  }
}

async function loginAnonymously() {
  return signInAnonymously(auth);
}

function initializeRecaptcha(containerId: string) {
  if (!recaptchaVerifier) {
    recaptchaVerifier = new RecaptchaVerifier(auth, containerId, { size: 'normal' });
  }
  return recaptchaVerifier;
}

async function sendPhoneOTP(phoneNumber: string) {
  const verifier = recaptchaVerifier;
  if (!verifier) {
    throw new Error('Recaptcha not initialized.');
  }
  phoneConfirmation = await signInWithPhoneNumber(auth, phoneNumber, verifier);
}

async function verifyPhoneOTP(code: string) {
  if (!phoneConfirmation) {
    throw new Error('No OTP confirmation in progress.');
  }
  await phoneConfirmation.confirm(code);
}

function clearPhoneOTPState() {
  phoneConfirmation = null;
  if (recaptchaVerifier) {
    recaptchaVerifier.clear();
    recaptchaVerifier = null;
  }
}

export {
  auth,
  db,
  User,
  signInWithGoogle,
  loginAnonymously,
  signOut,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  verifyPasswordResetCode,
  confirmPasswordReset,
  updateProfile,
  initializeRecaptcha,
  sendPhoneOTP,
  verifyPhoneOTP,
  clearPhoneOTPState,
  collection,
  query,
  where,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  Timestamp
};
