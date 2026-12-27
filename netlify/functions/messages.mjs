import { createHash, randomBytes } from "node:crypto";
import { getStore } from "../lib/tursoStore.mjs";
import {
  getAuthConfig,
  getSession,
  isSameOrigin,
  jsonResponse,
} from "../lib/adminAuth.mjs";

const MESSAGES_STORE = "portfolio-messages";
const MESSAGES_KEY = "inbox";
const MAX_MESSAGES = 100;
const RATE_WINDOW_MS = 60 * 60 * 1000;
const MAX_SUBMISSIONS_PER_HOUR = 10;

function digest(value) {
  return createHash("sha256").update(value).digest("hex");
}

function cleanText(value, maxLength) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function validEmail(value) {
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function createMessagesHandler({
  getStore: getStoreProvider = getStore,
  now = Date.now,
} = {}) {
  return async (event) => {
    if (event.httpMethod === "POST") {
      if (!isSameOrigin(event)) {
        return jsonResponse(403, { error: "Request origin is not allowed." });
      }
      if (!event.body || event.body.length > 16000) {
        return jsonResponse(400, { error: "Message payload is invalid." });
      }
      let payload;
      try {
        payload = JSON.parse(event.body);
      } catch {
        return jsonResponse(400, { error: "Message must be valid JSON." });
      }

      const name = cleanText(payload?.name, 100);
      const email = cleanText(payload?.email, 254);
      const message = cleanText(payload?.message, 2000);
      if (!name || !validEmail(email) || !message) {
        return jsonResponse(400, { error: "Please provide a valid name, email, and message." });
      }

      try {
        const store = getStoreProvider(MESSAGES_STORE);
        const address =
          event.headers["x-nf-client-connection-ip"] ||
          event.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
          "unknown";
        const rateKey = `rate-${digest(address).slice(0, 40)}`;
        const timestamp = now();
        const rateRecord = await store.get(rateKey, { type: "json" });
        const currentRate =
          rateRecord?.resetAt > timestamp
            ? rateRecord
            : { count: 0, resetAt: timestamp + RATE_WINDOW_MS };
        if (currentRate.count >= MAX_SUBMISSIONS_PER_HOUR) {
          return jsonResponse(429, { error: "Too many messages sent. Please try again later." });
        }
        await store.setJSON(rateKey, {
          count: currentRate.count + 1,
          resetAt: currentRate.resetAt,
        });

        const existing = (await store.get(MESSAGES_KEY, { type: "json" })) ?? [];
        const entry = {
          id: randomBytes(12).toString("base64url"),
          name,
          email,
          message,
          createdAt: new Date(timestamp).toISOString(),
          read: false,
        };
        const updated = [entry, ...(Array.isArray(existing) ? existing : [])].slice(0, MAX_MESSAGES);
        await store.setJSON(MESSAGES_KEY, updated);
        return jsonResponse(201, { saved: true });
      } catch (error) {
        console.error("Could not store contact message:", error);
        return jsonResponse(503, { error: "Message service is temporarily unavailable." });
      }
    }

    if (!["GET", "PATCH", "DELETE"].includes(event.httpMethod)) {
      return jsonResponse(
        405,
        { error: "Method not allowed." },
        { allow: "GET, POST, PATCH, DELETE" },
      );
    }

    const config = getAuthConfig();
    if (!config || !getSession(event, config.sessionSecret)) {
      return jsonResponse(401, { error: "Sign in to view inbox messages." });
    }

    try {
      const store = getStoreProvider(MESSAGES_STORE);
      const list = (await store.get(MESSAGES_KEY, { type: "json" })) ?? [];
      const messages = Array.isArray(list) ? list : [];

      if (event.httpMethod === "GET") {
        const unreadCount = messages.filter((item) => !item.read).length;
        return jsonResponse(200, { messages, unreadCount });
      }

      if (!isSameOrigin(event)) {
        return jsonResponse(403, { error: "Request origin is not allowed." });
      }
      if (!event.body || event.body.length > 4096) {
        return jsonResponse(400, { error: "Invalid inbox request." });
      }
      let payload;
      try {
        payload = JSON.parse(event.body);
      } catch {
        return jsonResponse(400, { error: "Inbox request must be valid JSON." });
      }

      if (event.httpMethod === "PATCH") {
        let updated;
        if (payload?.markAllRead) {
          updated = messages.map((item) => ({ ...item, read: true }));
        } else if (typeof payload?.id === "string") {
          const readValue = typeof payload.read === "boolean" ? payload.read : true;
          updated = messages.map((item) =>
            item.id === payload.id ? { ...item, read: readValue } : item,
          );
        } else {
          return jsonResponse(400, { error: "Provide a message id or markAllRead." });
        }
        await store.setJSON(MESSAGES_KEY, updated);
        return jsonResponse(200, {
          messages: updated,
          unreadCount: updated.filter((item) => !item.read).length,
        });
      }

      if (typeof payload?.id !== "string") {
        return jsonResponse(400, { error: "Provide a message id to delete." });
      }
      const updated = messages.filter((item) => item.id !== payload.id);
      await store.setJSON(MESSAGES_KEY, updated);
      return jsonResponse(200, {
        messages: updated,
        unreadCount: updated.filter((item) => !item.read).length,
      });
    } catch (error) {
      console.error("Inbox request failed:", error);
      return jsonResponse(503, { error: "Inbox is temporarily unavailable." });
    }
  };
}

export const handler = createMessagesHandler();
