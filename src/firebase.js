import { initializeApp, getApps, deleteApp } from "firebase/app";
import { initializeFirestore, getFirestore } from "firebase/firestore";
import { getAuth, createUserWithEmailAndPassword, signOut as fbSignOut } from "firebase/auth";
import { firebaseConfig, isFirebaseConfigured } from "./firebaseConfig";

let db = null;
let auth = null;

if (isFirebaseConfigured) {
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  try {
    db = initializeFirestore(app, { experimentalForceLongPolling: true });
  } catch {
    db = getFirestore(app);
  }
  auth = getAuth(app);
}
export { db, auth };
// Creates a brand-new staff Firebase Auth account (email+password) WITHOUT signing the
// currently logged-in owner/manager out of their own session. Firebase's client SDK signs
// you in as whichever user you just created, so we spin up a short-lived secondary app
// instance just for this one operation, then tear it down immediately.
export async function createStaffAuthUser(email, password) {
  const name = `secondary-${Date.now()}`;
  const secondaryApp = initializeApp(firebaseConfig, name);
  const secondaryAuth = getAuth(secondaryApp);
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
    const uid = cred.user.uid;
    await fbSignOut(secondaryAuth);
    return uid;
  } finally {
    await deleteApp(secondaryApp);
  }
}
