import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyB_WDwDsPUF5VnuOGEbd4Sj98LUMpypr3Y',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'tallyo-finance-2026-ed910.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'tallyo-finance-2026-ed910',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'tallyo-finance-2026-ed910.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '998466318748',
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID || '1:998466318748:web:d8330a3a9eefad4d879859',
};

export const firebaseApp = initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(firebaseApp);

// Offline-first multi-tab persistent cache for Cloud Firestore
export const firestoreDb = initializeFirestore(firebaseApp, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager(),
  }),
});
