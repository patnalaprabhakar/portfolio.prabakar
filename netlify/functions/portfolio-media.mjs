import { getAssetStore } from "../lib/tursoStore.mjs";
import { jsonResponse } from "../lib/adminAuth.mjs";

const UUID_PATTERN = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const MAX_INLINE_RESPONSE_BYTES = 4 * 1024 * 1024;
const MAX_CHUNK_COUNT = 100;

function safeFileName(fileName) {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100) || "portfolio-media";
}

export function createPortfolioMediaHandler({
  getAssetStore: getAssetStoreProvider = getAssetStore,
} = {}) {
  return async (event) => {
    if (event.httpMethod !== "GET") {
      return jsonResponse(405, { error: "Method not allowed." }, { allow: "GET" });
    }

    const id = event.queryStringParameters?.id;
    if (typeof id !== "string" || !UUID_PATTERN.test(id)) {
      return jsonResponse(400, { error: "A valid media id is required." });
    }

    try {
      const requestedChunk = event.queryStringParameters?.chunk;
      if (requestedChunk !== undefined) {
        const index = Number(requestedChunk);
        if (!Number.isInteger(index) || index < 0 || index >= MAX_CHUNK_COUNT) {
          return jsonResponse(400, { error: "A valid media chunk is required." });
        }
        const chunk = await getAssetStoreProvider.get(`${id}:${index}`);
        if (chunk) {
          const separator = chunk.fileName.indexOf(":");
          const chunkCount = Number(chunk.fileName.slice(0, separator));
          if (!Number.isInteger(chunkCount) || chunkCount < 1 || index >= chunkCount) {
            return jsonResponse(503, { error: "Stored media metadata is invalid." });
          }
          return {
            statusCode: 200,
            headers: {
              "content-type": "application/octet-stream",
              "x-media-content-type": chunk.contentType,
              "x-media-chunk-count": String(chunkCount),
              "cache-control": "public, max-age=31536000, immutable",
              "x-content-type-options": "nosniff",
            },
            isBase64Encoded: true,
            body: Buffer.from(chunk.data).toString("base64"),
          };
        }
        if (index === 0) {
          const legacyAsset = await getAssetStoreProvider.get(id);
          if (legacyAsset) {
            return {
              statusCode: 200,
              headers: {
                "content-type": "application/octet-stream",
                "x-media-content-type": legacyAsset.contentType,
                "x-media-chunk-count": "1",
                "cache-control": "public, max-age=31536000, immutable",
                "x-content-type-options": "nosniff",
              },
              isBase64Encoded: true,
              body: Buffer.from(legacyAsset.data).toString("base64"),
            };
          }
        }
        return jsonResponse(404, { error: "Media chunk not found." });
      }

      const firstChunk = await getAssetStoreProvider.get(`${id}:0`);
      if (firstChunk) {
        const separator = firstChunk.fileName.indexOf(":");
        const chunkCount = Number(firstChunk.fileName.slice(0, separator));
        const fileName = firstChunk.fileName.slice(separator + 1);
        if (!Number.isInteger(chunkCount) || chunkCount < 1 || chunkCount > MAX_CHUNK_COUNT || !fileName) {
          return jsonResponse(503, { error: "Stored media metadata is invalid." });
        }
        const chunks = [firstChunk.data];
        let totalBytes = firstChunk.data.byteLength ?? firstChunk.data.length ?? 0;
        if (totalBytes > MAX_INLINE_RESPONSE_BYTES) {
          return jsonResponse(413, {
            error: "Media is too large for a single response. Request it with ?chunk=0.",
            chunkCount,
          });
        }
        for (let index = 1; index < chunkCount; index += 1) {
          const chunk = await getAssetStoreProvider.get(`${id}:${index}`);
          if (!chunk || chunk.contentType !== firstChunk.contentType) {
            return jsonResponse(503, { error: "Stored media upload is incomplete." });
          }
          totalBytes += chunk.data.byteLength ?? chunk.data.length ?? 0;
          if (totalBytes > MAX_INLINE_RESPONSE_BYTES) {
            return jsonResponse(413, {
              error: "Media is too large for a single response. Request it with ?chunk=0.",
              chunkCount,
            });
          }
          chunks.push(chunk.data);
        }
        const data = Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)));
        return {
          statusCode: 200,
          headers: {
            "content-type": firstChunk.contentType,
            "content-disposition": `${firstChunk.contentType === "application/pdf" ? "attachment" : "inline"}; filename="${safeFileName(fileName)}"`,
            "cache-control": "public, max-age=31536000, immutable",
            "x-content-type-options": "nosniff",
            "content-security-policy": "default-src 'none'; sandbox",
            "cross-origin-resource-policy": "same-origin",
          },
          isBase64Encoded: true,
          body: data.toString("base64"),
        };
      }

      const asset = await getAssetStoreProvider.get(id);
      if (!asset) return jsonResponse(404, { error: "Media not found." });

      return {
        statusCode: 200,
        headers: {
          "content-type": asset.contentType,
          "content-disposition": `${asset.contentType === "application/pdf" ? "attachment" : "inline"}; filename="${safeFileName(asset.fileName)}"`,
          "cache-control": "public, max-age=31536000, immutable",
          "x-content-type-options": "nosniff",
          "content-security-policy": "default-src 'none'; sandbox",
          "cross-origin-resource-policy": "same-origin",
        },
        isBase64Encoded: true,
        body: Buffer.from(asset.data).toString("base64"),
      };
    } catch (error) {
      console.error("Could not read portfolio media from Turso:", error);
      return jsonResponse(503, { error: "Media is temporarily unavailable." });
    }
  };
}

export const handler = createPortfolioMediaHandler();
