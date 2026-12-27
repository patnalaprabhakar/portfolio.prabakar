import { getStore } from "../lib/tursoStore.mjs";
import { getFirebaseAdminAuth } from "../lib/firebaseAdmin.mjs";
import {
  clearSessionCookie,
  createSessionCookie,
  getAuthConfig,
  getSession,
  isSameOrigin,
  jsonResponse,
} from "../lib/adminAuth.mjs";

const MAX_REQUEST_BYTES = 20_000;
const PROFILE_KEY = "firebase-admin-profile";
const ALLOWED_PROVIDERS = new Set(["google.com", "password"]);
const MAX_AUTH_AGE_SECONDS = 10 * 60;

function invalidPayload() {
  return jsonResponse(400, { error: "Provide a valid Firebase ID token." });
}

function verifyFirebaseIdToken(idToken) {
  return getFirebaseAdminAuth().verifyIdToken(idToken);
}

export function createAdminAuthHandler({
  getStore: getStoreProvider = getStore,
  verifyIdToken = verifyFirebaseIdToken,
  now = Date.now,
} = {}) {
  return async (event) => {
    const config = getAuthConfig();
    if (!config) {
      return jsonResponse(503, {
        error: "Admin authentication is not configured. Set ADMIN_EMAIL and ADMIN_SESSION_SECRET.",
      });
    }

    if (event.httpMethod === "GET") {
      const session = getSession(event, config.sessionSecret);
      return jsonResponse(200, {
        authenticated: Boolean(session),
        email: session?.email ?? null,
      });
    }

    if (event.httpMethod === "DELETE") {
      if (!isSameOrigin(event)) {
        return jsonResponse(403, { error: "Request origin is not allowed." });
      }
      return jsonResponse(
        200,
        { authenticated: false },
        { "set-cookie": clearSessionCookie() },
      );
    }

    if (event.httpMethod !== "POST") {
      return jsonResponse(405, { error: "Method not allowed." }, { allow: "GET, POST, DELETE" });
    }
    if (!isSameOrigin(event)) {
      return jsonResponse(403, { error: "Request origin is not allowed." });
    }
    if (!event.body || event.body.length > MAX_REQUEST_BYTES) {
      return jsonResponse(400, { error: "Invalid Firebase sign-in request." });
    }

    let payload;
    try {
      payload = JSON.parse(event.body);
    } catch {
      return invalidPayload();
    }
    if (
      typeof payload?.idToken !== "string" ||
      payload.idToken.length < 100 ||
      payload.idToken.length > MAX_REQUEST_BYTES
    ) {
      return invalidPayload();
    }
    if (!process.env.FIREBASE_PROJECT_ID?.trim()) {
      return jsonResponse(503, {
        error: "Firebase authentication is not configured. Set FIREBASE_PROJECT_ID.",
      });
    }

    let decoded;
    try {
      decoded = await verifyIdToken(payload.idToken);
    } catch (error) {
      if (error?.code === "auth/argument-error" || error?.code === "auth/id-token-expired" ||
        error?.code === "auth/invalid-id-token" || error?.code === "auth/invalid-argument") {
        return jsonResponse(401, { error: "Firebase sign-in expired or could not be verified. Try again." });
      }
      console.error("Firebase ID token verification is unavailable.");
      return jsonResponse(503, { error: "Firebase authentication is temporarily unavailable." });
    }

    const email = typeof decoded.email === "string" ? decoded.email.trim().toLowerCase() : "";
    if (
      !decoded.uid ||
      !email ||
      decoded.email_verified !== true ||
      !ALLOWED_PROVIDERS.has(decoded.firebase?.sign_in_provider) ||
      typeof decoded.auth_time !== "number" ||
      decoded.auth_time > Math.floor(now() / 1000) + 60 ||
      Math.floor(now() / 1000) - decoded.auth_time > MAX_AUTH_AGE_SECONDS
    ) {
      return jsonResponse(401, { error: "Sign in again with a verified Firebase account." });
    }
    if (email !== config.email) {
      return jsonResponse(403, {
        error: "This account is not authorized for portfolio admin. Sign in with the configured admin email.",
      });
    }

    const signedInAt = new Date(now()).toISOString();
    try {
      const store = getStoreProvider("admin-auth");
      const previous = await store.get(PROFILE_KEY, { type: "json" });
      await store.setJSON(PROFILE_KEY, {
        firebaseUid: decoded.uid,
        email,
        displayName:
          typeof decoded.name === "string" && decoded.name.trim()
            ? decoded.name.trim().slice(0, 120)
            : email,
        provider: decoded.firebase.sign_in_provider,
        createdAt: typeof previous?.createdAt === "string" ? previous.createdAt : signedInAt,
        lastSignInAt: signedInAt,
      });
    } catch (error) {
      console.error("Could not store the Firebase admin profile in Turso:", error);
      const message =
        error instanceof Error &&
        (error.message.includes("Turso storage is not configured") ||
          error.message.includes("Turso storage requires TURSO_AUTH_TOKEN"))
          ? "Admin profile storage is not configured. Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN."
          : "Admin profile storage is temporarily unavailable.";
      return jsonResponse(503, { error: message });
    }

    return jsonResponse(
      200,
      { authenticated: true },
      { "set-cookie": createSessionCookie(config.email, config.sessionSecret) },
    );
  };
}

export const handler = createAdminAuthHandler();
