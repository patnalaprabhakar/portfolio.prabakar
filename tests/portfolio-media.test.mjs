import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { randomUUID } from "node:crypto";
import test, { afterEach, beforeEach } from "node:test";
import { createPortfolioMediaHandler } from "../netlify/functions/portfolio-media.mjs";
import { createMediaUploadHandler } from "../netlify/functions/portfolio-media-upload.mjs";
import { createSessionCookie } from "../netlify/lib/adminAuth.mjs";

const originalEnvironment = {
  email: process.env.ADMIN_EMAIL,
  sessionSecret: process.env.ADMIN_SESSION_SECRET,
};
const assetsData = new Map();
const authStore = {
  async get() {
    return null;
  },
};
const getStore = (namespace) => {
  assert.equal(namespace, "admin-auth");
  return authStore;
};
const assetStore = {
  async set(asset) {
    assetsData.set(asset.id, asset);
  },
  async get(id) {
    return assetsData.get(id) ?? null;
  },
};
const uploadHandler = createMediaUploadHandler({
  getStore,
  getAssetStore: assetStore,
});
const mediaHandler = createPortfolioMediaHandler({ getAssetStore: assetStore });

beforeEach(() => {
  process.env.ADMIN_EMAIL = "admin@example.com";
  process.env.ADMIN_SESSION_SECRET = randomBytes(32).toString("base64url");
  assetsData.clear();
});

afterEach(() => {
  if (originalEnvironment.email === undefined) delete process.env.ADMIN_EMAIL;
  else process.env.ADMIN_EMAIL = originalEnvironment.email;
  if (originalEnvironment.sessionSecret === undefined) delete process.env.ADMIN_SESSION_SECRET;
  else process.env.ADMIN_SESSION_SECRET = originalEnvironment.sessionSecret;
});

function authenticatedEvent({ fileName = "upload.png", contentType = "image/png", data = Buffer.alloc(0), uploadId = randomUUID(), chunkIndex = 0, chunkCount = 1 } = {}) {
  const cookie = createSessionCookie(
    process.env.ADMIN_EMAIL,
    process.env.ADMIN_SESSION_SECRET,
  ).split(";")[0];
  return {
    httpMethod: "POST",
    headers: {
      host: "portfolio.example.com",
      origin: "https://portfolio.example.com",
      cookie,
      "content-type": contentType,
      "x-file-name": encodeURIComponent(fileName),
      "x-upload-id": uploadId,
      "x-chunk-index": String(chunkIndex),
      "x-chunk-count": String(chunkCount),
    },
    body: data.toString("base64"),
    isBase64Encoded: true,
  };
}

test("media upload requires a valid admin session", async () => {
  const event = authenticatedEvent({});
  delete event.headers.cookie;

  const response = await uploadHandler(event);

  assert.equal(response.statusCode, 401);
  assert.equal(assetsData.size, 0);
});

test("admin uploads are stored and served from the application media route", async () => {
  const data = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
  const response = await uploadHandler(
    authenticatedEvent({
      fileName: "portrait.png",
      contentType: "image/png",
      data,
    }),
  );

  assert.equal(response.statusCode, 201);
  const { url } = JSON.parse(response.body);
  assert.match(url, /^\/\.netlify\/functions\/portfolio-media\?id=[\da-f-]+$/i);
  const id = url.split("id=")[1];
  const served = await mediaHandler({
    httpMethod: "GET",
    queryStringParameters: { id },
  });

  assert.equal(served.statusCode, 200);
  assert.equal(served.headers["content-type"], "image/png");
  assert.equal(served.isBase64Encoded, true);
  assert.deepEqual(Buffer.from(served.body, "base64"), data);

  const chunkResponse = await mediaHandler({
    httpMethod: "GET",
    queryStringParameters: { id, chunk: "0" },
  });
  assert.equal(chunkResponse.statusCode, 200);
  assert.equal(chunkResponse.headers["x-media-chunk-count"], "1");
  assert.equal(chunkResponse.headers["x-media-content-type"], "image/png");
  assert.deepEqual(Buffer.from(chunkResponse.body, "base64"), data);
});

test("media upload rejects mismatched file signatures", async () => {
  const response = await uploadHandler(
    authenticatedEvent({
      fileName: "portrait.png",
      contentType: "image/png",
      data: Buffer.from("not a PNG"),
    }),
  );

  assert.equal(response.statusCode, 400);
  assert.equal(assetsData.size, 0);
});

test("media upload rejects uploads requiring more than 200 MB of chunks", async () => {
  const data = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const response = await uploadHandler(
    authenticatedEvent({
      fileName: "large.png",
      contentType: "image/png",
      data,
      chunkCount: 101,
    }),
  );

  assert.equal(response.statusCode, 400);
  assert.equal(assetsData.size, 0);
});

test("media upload and route allow the 100th chunk for 2 MB-chunked 200 MB videos", async () => {
  const uploadId = randomUUID();
  const data = Buffer.from([0, 0, 0, 24, 102, 116, 121, 112, 109, 112, 52, 50]);
  const upload = await uploadHandler(
    authenticatedEvent({
      fileName: "big.mp4",
      contentType: "video/mp4",
      data,
      uploadId,
      chunkIndex: 99,
      chunkCount: 100,
    }),
  );
  assert.equal(upload.statusCode, 201);

  const served = await mediaHandler({
    httpMethod: "GET",
    queryStringParameters: { id: uploadId, chunk: "99" },
  });
  assert.equal(served.statusCode, 200);
  assert.equal(served.headers["x-media-chunk-count"], "100");
});

test("media route rejects malformed asset ids", async () => {
  const response = await mediaHandler({
    httpMethod: "GET",
    queryStringParameters: { id: "../../admin-auth" },
  });

  assert.equal(response.statusCode, 400);
});

test("media route returns 413 for unchunked responses larger than 4 MB", async () => {
  const id = randomUUID();
  const chunk = Buffer.alloc(3 * 1024 * 1024, 1);
  await assetStore.set({ id: `${id}:0`, fileName: "2:large.mp4", contentType: "video/mp4", data: chunk });
  await assetStore.set({ id: `${id}:1`, fileName: "2:large.mp4", contentType: "video/mp4", data: chunk });

  const response = await mediaHandler({
    httpMethod: "GET",
    queryStringParameters: { id },
  });

  assert.equal(response.statusCode, 413);
  assert.equal(JSON.parse(response.body).chunkCount, 2);
});

test("media upload accepts valid MP3 audio signatures and rejects invalid MP3 bytes", async () => {
  const id3 = Buffer.from("ID3\x03\x00\x00\x00\x00\x00\x10testaudio");
  const okId3 = await uploadHandler(
    authenticatedEvent({ fileName: "track.mp3", contentType: "audio/mpeg", data: id3 }),
  );
  assert.equal(okId3.statusCode, 201);

  const frame = Buffer.from([0xff, 0xfb, 0x90, 0x64, 0x00, 0x00]);
  const okFrame = await uploadHandler(
    authenticatedEvent({ fileName: "clip.mp3", contentType: "audio/mpeg", data: frame }),
  );
  assert.equal(okFrame.statusCode, 201);

  const bad = await uploadHandler(
    authenticatedEvent({ fileName: "fake.mp3", contentType: "audio/mpeg", data: Buffer.from("not audio") }),
  );
  assert.equal(bad.statusCode, 400);
});
