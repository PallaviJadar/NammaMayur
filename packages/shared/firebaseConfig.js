// Firebase Configuration - Realtime Multi-App Synchronization for Official Project your-firebase-project-id
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, initializeAuth, getReactNativePersistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getDatabase } from 'firebase/database';
import { getFunctions } from 'firebase/functions';
import { Platform } from 'react-native';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || "<YOUR_FIREBASE_API_KEY>",
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || "your-firebase-project-id.firebaseapp.com",
  databaseURL: process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL || "https://your-firebase-project-id-default-rtdb.firebaseio.com",
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || "your-firebase-project-id",
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || "your-firebase-project-id.firebasestorage.app",
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "<YOUR_FIREBASE_SENDER_ID>",
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || "<YOUR_FIREBASE_APP_ID>",
  measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID || "<YOUR_FIREBASE_MEASUREMENT_ID>",
};

// Runtime diagnostic verification (Non-sensitive Project ID check)
if (typeof console !== 'undefined') {
  console.log('[I1HD Firebase Live] Connected to Project ID:', firebaseConfig.projectId);
}

// Initialize Firebase (prevent duplicate initialization)
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

let authInstance = null;
try {
  if (Platform.OS !== 'web') {
    let AsyncStorage = null;
    try {
      const storageModule = require('@react-native-async-storage/async-storage');
      AsyncStorage = storageModule.default || storageModule;
    } catch (e) {}
    if (AsyncStorage && typeof getReactNativePersistence === 'function') {
      try {
        authInstance = initializeAuth(app, {
          persistence: getReactNativePersistence(AsyncStorage),
        });
      } catch (initErr) {
        authInstance = getAuth(app);
      }
    }
  }
} catch (e) {}

if (!authInstance) {
  try {
    authInstance = getAuth(app);
  } catch (e) {}
}

export const auth = authInstance;
export const db = getFirestore(app);
export const storage = getStorage(app);
export const rtdb = getDatabase(app);
export const functions = getFunctions(app, 'us-central1');
export const isFirebaseConfigured = true;

export default app;
