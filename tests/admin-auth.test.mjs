import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test, { afterEach, beforeEach } from "node:test";
import { createAdminAuthHandler } from "../netlify/functions/admin-auth.mjs";
import {
  createPortfolioContentHandler,
  validateContent,
} from "../netlify/functions/portfolio-content.mjs";
import { createMessagesHandler } from "../netlify/functions/messages.mjs";
import { defaultPortfolioContent } from "../src/portfolioContent.js";

const testEmail = "admin@example.com";
const testIdToken = "x".repeat(200);
const originalEnvironment = {
  email: process.env.ADMIN_EMAIL,
  sessionSecret: process.env.ADMIN_SESSION_SECRET,
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID,
};
const testStoreData = new Map();
let verifiedClaims;
let currentTime;

const testStoreProvider = (namespace) => ({
  async get(key, options) {
    const value = testStoreData.get(`${namespace}:${key}`);
    if (options?.type === "json") return value ? structuredClone(value) : null;
    return value ?? null;
  },
  async setJSON(key, value) {
    testStoreData.set(`${namespace}:${key}`, structuredClone(value));
  },
  async delete(key) {
    testStoreData.delete(`${namespace}:${key}`);
  },
});

const authHandler = createAdminAuthHandler({
  getStore: testStoreProvider,
  verifyIdToken: async (token) => {
    if (token !== testIdToken) {
      const error = new Error("Invalid token.");
      error.code = "auth/invalid-id-token";
      throw error;
    }
    return structuredClone(verifiedClaims);
  },
  now: () => currentTime,
});
const contentHandler = createPortfolioContentHandler({ getStore: testStoreProvider });

beforeEach(() => {
  process.env.ADMIN_EMAIL = testEmail;
  process.env.ADMIN_SESSION_SECRET = randomBytes(32).toString("base64url");
  process.env.FIREBASE_PROJECT_ID = "test-firebase-project";
  currentTime = Date.now();
  verifiedClaims = {
    uid: "firebase-admin-uid",
    email: testEmail,
    email_verified: true,
    name: "Portfolio Admin",
    auth_time: Math.floor(currentTime / 1000),
    firebase: { sign_in_provider: "password" },
  };
  testStoreData.clear();
});

afterEach(() => {
  if (originalEnvironment.email === undefined) delete process.env.ADMIN_EMAIL;
  else process.env.ADMIN_EMAIL = originalEnvironment.email;
  if (originalEnvironment.sessionSecret === undefined) delete process.env.ADMIN_SESSION_SECRET;
  else process.env.ADMIN_SESSION_SECRET = originalEnvironment.sessionSecret;
  if (originalEnvironment.firebaseProjectId === undefined) delete process.env.FIREBASE_PROJECT_ID;
  else process.env.FIREBASE_PROJECT_ID = originalEnvironment.firebaseProjectId;
  testStoreData.clear();
});

function loginRequest(idToken = testIdToken, overrides = {}) {
  return {
    httpMethod: "POST",
    headers: {
      origin: "https://portfolio.example.com",
      host: "portfolio.example.com",
      ...overrides.headers,
    },
    body: JSON.stringify({ idToken }),
  };
}

test("verified Firebase admin credentials create a secure Turso-profile-backed session", async () => {
  const response = await authHandler(loginRequest());

  assert.equal(response.statusCode, 200);
  assert.match(response.headers["set-cookie"], /HttpOnly/);
  assert.match(response.headers["set-cookie"], /Secure/);
  assert.match(response.headers["set-cookie"], /SameSite=Strict/);
  assert.deepEqual(testStoreData.get("admin-auth:firebase-admin-profile"), {
    firebaseUid: "firebase-admin-uid",
    email: testEmail,
    displayName: "Portfolio Admin",
    provider: "password",
    createdAt: new Date(currentTime).toISOString(),
    lastSignInAt: new Date(currentTime).toISOString(),
  });

  const cookie = response.headers["set-cookie"].split(";")[0];
  const session = await authHandler({ httpMethod: "GET", headers: { cookie } });
  assert.deepEqual(JSON.parse(session.body), {
    authenticated: true,
    email: testEmail,
  });
});

test("admin session endpoint does not expose identity when unauthenticated", async () => {
  const response = await authHandler({ httpMethod: "GET", headers: {} });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(JSON.parse(response.body), {
    authenticated: false,
    email: null,
  });
});

test("Firebase Google sign-in uses the same admin session path", async () => {
  verifiedClaims.firebase.sign_in_provider = "google.com";
  verifiedClaims.email = testEmail.toUpperCase();

  const response = await authHandler(loginRequest());

  assert.equal(response.statusCode, 200);
  assert.equal(
    testStoreData.get("admin-auth:firebase-admin-profile").provider,
    "google.com",
  );
});

test("Firebase auth rejects unverified, non-admin, unsupported, and stale identities", async () => {
  const invalidClaims = [
    { email_verified: false },
    { email: "other@example.com" },
    { firebase: { sign_in_provider: "anonymous" } },
    { auth_time: Math.floor(Date.now() / 1000) - 11 * 60 },
  ];
  for (const claims of invalidClaims) {
    const original = verifiedClaims;
    verifiedClaims = { ...original, ...claims };
    const response = await authHandler(loginRequest());
    assert.notEqual(response.statusCode, 200);
    assert.equal(response.headers["set-cookie"], undefined);
    assert.equal(testStoreData.has("admin-auth:firebase-admin-profile"), false);
    verifiedClaims = original;
  }
});

test("Firebase auth rejects invalid tokens and cross-origin sign-in", async () => {
  const invalidToken = await authHandler(loginRequest("x".repeat(120)));
  assert.equal(invalidToken.statusCode, 401);

  const crossOrigin = await authHandler(
    loginRequest(testIdToken, { headers: { origin: "https://attacker.example" } }),
  );
  assert.equal(crossOrigin.statusCode, 403);
});

test("admin auth fails closed when the session secret is not configured", async () => {
  delete process.env.ADMIN_SESSION_SECRET;

  const response = await authHandler(loginRequest());
  assert.equal(response.statusCode, 503);
});

test("Firebase sign-in fails clearly when the server project ID is missing", async () => {
  delete process.env.FIREBASE_PROJECT_ID;

  const response = await authHandler(loginRequest());

  assert.equal(response.statusCode, 503);
  assert.match(JSON.parse(response.body).error, /FIREBASE_PROJECT_ID/);
});

test("admin sign-in identifies missing Turso configuration", async () => {
  for (const message of [
    "Turso storage is not configured. Set TURSO_DATABASE_URL.",
    "Turso storage requires TURSO_AUTH_TOKEN for remote databases.",
  ]) {
    const handler = createAdminAuthHandler({
      getStore: () => {
        throw new Error(message);
      },
      verifyIdToken: async () => structuredClone(verifiedClaims),
      now: () => currentTime,
    });

    const response = await handler(loginRequest());

    assert.equal(response.statusCode, 503);
    assert.match(JSON.parse(response.body).error, /TURSO_DATABASE_URL and TURSO_AUTH_TOKEN/);
    assert.equal(response.headers["set-cookie"], undefined);
  }
});

test("admin sign-in keeps storage outages distinct from missing configuration", async () => {
  const handler = createAdminAuthHandler({
    getStore: () => {
      throw new Error("Turso request timed out.");
    },
    verifyIdToken: async () => structuredClone(verifiedClaims),
    now: () => currentTime,
  });

  const response = await handler(loginRequest());

  assert.equal(response.statusCode, 503);
  assert.equal(
    JSON.parse(response.body).error,
    "Admin profile storage is temporarily unavailable.",
  );
});

test("sign-out clears the secure admin cookie", async () => {
  const response = await authHandler({
    httpMethod: "DELETE",
    headers: { origin: "https://portfolio.example.com", host: "portfolio.example.com" },
  });

  assert.equal(response.statusCode, 200);
  assert.match(response.headers["set-cookie"], /Max-Age=0/);
});

test("portfolio content validation accepts the published shape and rejects unsafe URLs", () => {
  assert.deepEqual(validateContent(defaultPortfolioContent), defaultPortfolioContent);
  assert.deepEqual(validateContent({ ...defaultPortfolioContent, projects: [] }).projects, []);
  const manyProjects = Array.from({ length: 13 }, (_, index) => ({
    ...defaultPortfolioContent.projects[0],
    title: `Project ${index + 1}`,
  }));
  assert.equal(validateContent({ ...defaultPortfolioContent, projects: manyProjects }).projects.length, 13);
  const withCategory = validateContent({
    ...defaultPortfolioContent,
    projects: [{ ...defaultPortfolioContent.projects[0], category: "Video project" }],
  });
  assert.equal(withCategory.projects[0].category, "Video project");
  assert.equal(validateContent({ ...defaultPortfolioContent, cvUrl: "javascript:alert(1)" }), null);
  assert.equal(
    validateContent({
      ...defaultPortfolioContent,
      identity: { ...defaultPortfolioContent.identity, profileImageUrl: "javascript:alert(1)" },
    }),
    null,
  );
  assert.equal(
    validateContent({
      ...defaultPortfolioContent,
      socials: [{ name: "Bad", url: "javascript:void(0)" }],
    }),
    null,
  );
});

test("portfolio content GET preserves an empty projects archive instead of restoring defaults", async () => {
  const store = testStoreProvider("portfolio-content");
  await store.setJSON("published-content", { ...defaultPortfolioContent, projects: [] });

  const response = await contentHandler({ httpMethod: "GET", headers: {} });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(JSON.parse(response.body).projects, []);
});

test("portfolio content PUT and GET persist n projects (including payloads over 256 KB)", async () => {
  const login = await authHandler(loginRequest());
  const cookie = login.headers["set-cookie"].split(";")[0];
  const headers = {
    cookie,
    origin: "https://portfolio.example.com",
    host: "portfolio.example.com",
  };

  // Save 50 projects
  const projects50 = Array.from({ length: 50 }, (_, index) => ({
    ...defaultPortfolioContent.projects[0],
    title: `Project ${index + 1}`,
    category: index % 2 === 0 ? "UI/UX projects" : "Video project",
  }));
  const put50 = await contentHandler({
    httpMethod: "PUT",
    headers,
    body: JSON.stringify({ ...defaultPortfolioContent, projects: projects50 }),
  });
  assert.equal(put50.statusCode, 200);
  assert.equal(JSON.parse(put50.body).content.projects.length, 50);

  const get50 = await contentHandler({ httpMethod: "GET", headers: {} });
  assert.equal(get50.statusCode, 200);
  const loaded50 = JSON.parse(get50.body).projects;
  assert.equal(loaded50.length, 50);
  assert.equal(loaded50[49].title, "Project 50");

  // Save 200 large projects exceeding the old 256 KB cap
  const projects200 = Array.from({ length: 200 }, (_, index) => ({
    ...defaultPortfolioContent.projects[0],
    title: `Large Project ${index + 1}`,
    description: `Detailed project narrative ${index + 1}. `.repeat(10).trim(),
    executionDetails: `Execution step details ${index + 1}. `.repeat(20).trim(),
    gallery: Array.from({ length: 4 }, (_, g) => ({
      url: `https://example.com/p${index + 1}-img${g + 1}.jpg`,
      mediaType: "image",
      fileName: `project-${index + 1}-img-${g + 1}.jpg`,
    })),
  }));
  const body200 = JSON.stringify({ ...defaultPortfolioContent, projects: projects200 });
  assert.ok(Buffer.byteLength(body200, "utf8") > 256000, "Expected payload > 256 KB");

  const put200 = await contentHandler({ httpMethod: "PUT", headers, body: body200 });
  assert.equal(put200.statusCode, 200);
  assert.equal(JSON.parse(put200.body).content.projects.length, 200);

  const get200 = await contentHandler({ httpMethod: "GET", headers: {} });
  assert.equal(get200.statusCode, 200);
  assert.equal(JSON.parse(get200.body).projects.length, 200);
  assert.equal(JSON.parse(get200.body).projects[199].title, "Large Project 200");

  // Reject payloads exceeding 4 MB
  const oversized = await contentHandler({
    httpMethod: "PUT",
    headers,
    body: "x".repeat(4 * 1024 * 1024 + 1),
  });
  assert.equal(oversized.statusCode, 400);
  assert.match(JSON.parse(oversized.body).error, /4 MB/);
});

test("portfolio content validation accepts structured customTabs sections and rejects unsafe URLs", () => {
  const certTab = {
    id: "certifications_1",
    label: "Certifications",
    eyebrow: "CREDENTIALS",
    heading: "Certifications",
    description: "Verified credentials.",
    layout: "cards",
    showInNav: true,
    notes: "Updated regularly.",
    items: [
      {
        title: "AWS Cloud Practitioner",
        category: "Cloud",
        subtitle: "Amazon Web Services",
        period: "2026",
        description: "Foundational cloud certification.",
        imageUrl: "/.netlify/functions/portfolio-media?id=22222222-2222-4222-8222-222222222222",
        mediaType: "document",
        linkUrl: "https://aws.amazon.com/certification/",
      },
    ],
  };
  const valid = validateContent({ ...defaultPortfolioContent, customTabs: [certTab] });
  assert.equal(valid.customTabs.length, 1);
  assert.equal(valid.customTabs[0].label, "Certifications");
  assert.equal(valid.customTabs[0].layout, "cards");
  assert.equal(valid.customTabs[0].items[0].category, "Cloud");
  assert.equal(valid.customTabs[0].items[0].mediaType, "document");

  const unsafe = validateContent({
    ...defaultPortfolioContent,
    customTabs: [
      {
        ...certTab,
        items: [{ ...certTab.items[0], linkUrl: "javascript:alert(1)" }],
      },
    ],
  });
  assert.equal(unsafe, null);

  const legacy = validateContent({
    ...defaultPortfolioContent,
    customTabs: [{ id: "notes_1", label: "Notes", notes: "Hello" }],
  });
  assert.equal(legacy.customTabs[0].layout, "cards");
  assert.deepEqual(legacy.customTabs[0].items, []);
});

test("portfolio content validation accepts multi-image project galleries and rejects invalid ones", () => {
  const validGallery = [
    { url: "/.netlify/functions/portfolio-media?id=11111111-1111-4111-8111-111111111111", mediaType: "image" },
    { url: "https://example.com/demo.mp4", mediaType: "video", fileName: "demo.mp4" },
    { url: "https://example.com/track.mp3", mediaType: "audio", fileName: "track.mp3" },
    { url: "https://example.com/spec.pdf", mediaType: "document", fileName: "spec.pdf" },
  ];
  const validated = validateContent({
    ...defaultPortfolioContent,
    projects: [{ ...defaultPortfolioContent.projects[0], gallery: validGallery }],
  });
  assert.deepEqual(validated.projects[0].gallery, validGallery);

  const unsafeGallery = validateContent({
    ...defaultPortfolioContent,
    projects: [{ ...defaultPortfolioContent.projects[0], gallery: [{ url: "javascript:alert(1)" }] }],
  });
  assert.equal(unsafeGallery, null);

  const largeGallery = validateContent({
    ...defaultPortfolioContent,
    projects: [
      {
        ...defaultPortfolioContent.projects[0],
        gallery: Array.from({ length: 30 }, (_, i) => ({ url: `https://example.com/${i}.png`, mediaType: "image" })),
      },
    ],
  });
  assert.equal(largeGallery.projects[0].gallery.length, 30);
});

test("inbox messages can be submitted publicly and managed only by a Firebase admin session", async () => {
  const messages = new Map();
  const messageStore = () => ({
    async get(key, options) {
      const value = messages.get(key);
      return options?.type === "json" && value ? structuredClone(value) : value ?? null;
    },
    async setJSON(key, value) {
      messages.set(key, structuredClone(value));
    },
    async delete(key) {
      messages.delete(key);
    },
  });
  const messagesHandler = createMessagesHandler({
    getStore: messageStore,
    now: () => 5_000_000,
  });

  const submit = await messagesHandler({
    httpMethod: "POST",
    headers: {
      origin: "https://portfolio.example.com",
      host: "portfolio.example.com",
      "x-nf-client-connection-ip": "203.0.113.55",
    },
    body: JSON.stringify({
      name: "Alex",
      email: "alex@example.com",
      message: "Would love to collaborate!",
    }),
  });
  assert.equal(submit.statusCode, 201);

  const unauthRead = await messagesHandler({ httpMethod: "GET", headers: {} });
  assert.equal(unauthRead.statusCode, 401);

  const login = await authHandler(loginRequest());
  const cookie = login.headers["set-cookie"].split(";")[0];
  const list = await messagesHandler({ httpMethod: "GET", headers: { cookie } });
  assert.equal(list.statusCode, 200);
  const parsed = JSON.parse(list.body);
  assert.equal(parsed.unreadCount, 1);
  assert.equal(parsed.messages[0].name, "Alex");

  const markRead = await messagesHandler({
    httpMethod: "PATCH",
    headers: {
      cookie,
      origin: "https://portfolio.example.com",
      host: "portfolio.example.com",
    },
    body: JSON.stringify({ id: parsed.messages[0].id, read: true }),
  });
  assert.equal(markRead.statusCode, 200);
  assert.equal(JSON.parse(markRead.body).unreadCount, 0);
});

test("portfolio writes require a valid signed-in session", async () => {
  const response = await contentHandler({
    httpMethod: "PUT",
    headers: { origin: "https://portfolio.example.com", host: "portfolio.example.com" },
    body: JSON.stringify(defaultPortfolioContent),
  });

  assert.equal(response.statusCode, 401);
});

test("portfolio storage identifies missing Turso credentials", async () => {
  const handler = createPortfolioContentHandler({
    getStore: () => {
      throw new Error("Turso storage requires TURSO_AUTH_TOKEN for remote databases.");
    },
  });

  const response = await handler({ httpMethod: "GET", headers: {} });

  assert.equal(response.statusCode, 503);
  assert.match(JSON.parse(response.body).error, /TURSO_DATABASE_URL and TURSO_AUTH_TOKEN/);
});

test("same-origin check handles capitalized Origin and Host headers", async () => {
  const response = await authHandler({
    httpMethod: "DELETE",
    headers: { Origin: "https://portfolio.example.com", Host: "portfolio.example.com" },
  });

  assert.equal(response.statusCode, 200);
});
