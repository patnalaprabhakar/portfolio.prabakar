import { getAssetStore } from "../lib/tursoStore.mjs";
import {
  getAuthConfig,
  getSession,
  isSameOrigin,
  jsonResponse,
} from "../lib/adminAuth.mjs";

const MAX_MEDIA_BYTES = 200 * 1024 * 1024;
const MAX_CHUNK_BYTES = 4 * 1024 * 1024;
const MAX_CHUNK_COUNT = 100;
const UUID_PATTERN = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/webm",
  "audio/mpeg",
  "application/pdf",
]);

function safeFileName(fileName) {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100) || "upload";
}

function hasValidSignature(data, contentType) {
  if (contentType === "image/jpeg") {
    return data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
  }
  if (contentType === "image/png") {
    return data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  if (contentType === "image/webp") {
    return (
      data.length >= 12 &&
      data.toString("ascii", 0, 4) === "RIFF" &&
      data.toString("ascii", 8, 12) === "WEBP"
    );
  }
  if (contentType === "video/mp4") {
    return data.length >= 12 && data.toString("ascii", 4, 8) === "ftyp";
  }
  if (contentType === "video/webm") {
    return data.length >= 4 && data.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  }
  if (contentType === "audio/mpeg") {
    const hasId3 = data.length >= 3 && data.toString("ascii", 0, 3) === "ID3";
    const hasMpegFrame = data.length >= 2 && data[0] === 0xff && (data[1] & 0xe0) === 0xe0;
    return hasId3 || hasMpegFrame;
  }
  if (contentType === "application/pdf") {
    return data.length >= 5 && data.toString("ascii", 0, 5) === "%PDF-";
  }
  return false;
}

function getAuthError() {
  return jsonResponse(503, { error: "Admin authentication is not configured." });
}

export function createMediaUploadHandler({
  getAssetStore: getAssetStoreProvider = getAssetStore,
} = {}) {
  return async (event) => {
    if (event.httpMethod !== "POST") {
      return jsonResponse(405, { error: "Method not allowed." }, { allow: "POST" });
    }
    if (!isSameOrigin(event)) {
      return jsonResponse(403, { error: "Request origin is not allowed." });
    }

    const config = getAuthConfig();
    if (!config) return getAuthError();
    if (!getSession(event, config.sessionSecret)) {
      return jsonResponse(401, { error: "Sign in to upload portfolio media." });
    }

    if (!event.body) {
      return jsonResponse(413, { error: "Choose a file no larger than 200 MB." });
    }

    const headers = event.headers ?? {};
    const contentType = headers["content-type"] ?? headers["Content-Type"];
    const encodedFileName = headers["x-file-name"] ?? headers["X-File-Name"];
    const uploadId = headers["x-upload-id"] ?? headers["X-Upload-Id"];
    const chunkIndex = Number(headers["x-chunk-index"] ?? headers["X-Chunk-Index"]);
    const chunkCount = Number(headers["x-chunk-count"] ?? headers["X-Chunk-Count"]);
    let fileName;
    try {
      fileName = decodeURIComponent(encodedFileName ?? "");
    } catch {
      return jsonResponse(400, { error: "The file name is invalid." });
    }
    if (
      !fileName.trim() ||
      fileName.length > 255 ||
      typeof contentType !== "string" ||
      !ALLOWED_TYPES.has(contentType) ||
      typeof uploadId !== "string" ||
      !UUID_PATTERN.test(uploadId) ||
      !Number.isInteger(chunkIndex) ||
      !Number.isInteger(chunkCount) ||
      chunkCount < 1 ||
      chunkCount > MAX_CHUNK_COUNT ||
      chunkIndex < 0 ||
      chunkIndex >= chunkCount
    ) {
      return jsonResponse(400, {
        error: "Upload a JPG, PNG, WebP, MP4, WebM, MP3, or PDF file.",
      });
    }

    let data;
    try {
      data = Buffer.from(event.body, event.isBase64Encoded ? "base64" : "binary");
    } catch {
      return jsonResponse(400, { error: "The uploaded file could not be read." });
    }
    if (data.length > MAX_CHUNK_BYTES) {
      return jsonResponse(413, { error: "Upload chunks must be no larger than 4 MB." });
    }
    if (
      data.length === 0 ||
      (chunkIndex === 0 && !hasValidSignature(data, contentType))
    ) {
      return jsonResponse(400, { error: "The file is invalid or its contents do not match its type." });
    }

    try {
      await getAssetStoreProvider.set({
        id: `${uploadId}:${chunkIndex}`,
        fileName: `${chunkCount}:${safeFileName(fileName.trim())}`,
        contentType,
        data,
      });
    } catch (error) {
      console.error("Could not store portfolio media in Turso:", error);
      return jsonResponse(503, { error: "Media could not be saved to Turso." });
    }

    return jsonResponse(201, { url: `/.netlify/functions/portfolio-media?id=${uploadId}` });
  };
}

export const handler = createMediaUploadHandler();
