import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const APP_NAME = "portfolio-admin";

export function getFirebaseAdminAuth() {
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  if (!projectId) {
    throw new Error("Firebase Admin is not configured. Set FIREBASE_PROJECT_ID.");
  }

  const app =
    getApps().find((candidate) => candidate.name === APP_NAME) ??
    initializeApp({ projectId }, APP_NAME);
  return getAuth(app);
}
