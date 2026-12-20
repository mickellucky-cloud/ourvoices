"use client";

import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from "firebase/auth";
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from "firebase/firestore";
import { getStorage } from "firebase/storage";
import firebaseConfig from "@/firebase-applet-config.json";

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

function initDb(): Firestore {
  // CRITICAL: pass explicit firestoreDatabaseId rather than defaulting to (default).
  // Force long-polling so Firestore stays reachable inside proxied preview iframes
  // and restricted mobile networks where WebChannel streaming stalls after 10s.
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        ignoreUndefinedProperties: true,
      },
      firebaseConfig.firestoreDatabaseId,
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = initDb();
export const auth = getAuth(app);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
export const firebaseMeta = {
  projectId: firebaseConfig.projectId,
  databaseId: firebaseConfig.firestoreDatabaseId,
  storageBucket: firebaseConfig.storageBucket,
};

let connectionTested = false;

export async function testConnection(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (typeof navigator !== "undefined" && !navigator.onLine) return false;
  if (connectionTested) return true;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, "test", "connection"));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.warn("Firestore backend is currently unreachable; continuing in offline mode.");
      return false;
    }
    return true;
  }
}

export async function signInWithGoogle(loginHint?: string) {
  googleProvider.setCustomParameters(
    loginHint ? { prompt: "select_account", login_hint: loginHint } : { prompt: "select_account" },
  );
  return signInWithPopup(auth, googleProvider);
}

export async function logOut() {
  return signOut(auth);
}

if (typeof window !== "undefined") {
  void testConnection();
}
