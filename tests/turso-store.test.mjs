import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@libsql/client";
import {
  createTursoAssetStoreProvider,
  createTursoStoreProvider,
  writeRawValue,
} from "../netlify/lib/tursoStore.mjs";

test("Turso store persists JSON values by namespace and key", async (t) => {
  const client = createClient({ url: "file::memory:" });
  t.after(() => client.close());
  const getStore = createTursoStoreProvider(async () => client);
  const contentStore = getStore("portfolio-content");
  const authStore = getStore("admin-auth");
  const content = { title: "Portfolio", projects: [1, 2] };

  assert.equal(await contentStore.get("published-content", { type: "json" }), null);
  await contentStore.setJSON("published-content", content);
  await authStore.setJSON("published-content", { private: true });

  assert.deepEqual(await contentStore.get("published-content", { type: "json" }), content);
  assert.equal(
    await contentStore.get("published-content"),
    JSON.stringify(content),
  );
  assert.deepEqual(
    await authStore.get("published-content", { type: "json" }),
    { private: true },
  );

  await contentStore.delete("published-content");
  assert.equal(await contentStore.get("published-content", { type: "json" }), null);
});

test("Netlify migration inserts without replacing existing Turso records", async (t) => {
  const client = createClient({ url: "file::memory:" });
  t.after(() => client.close());
  const clientProvider = async () => client;
  const getStore = createTursoStoreProvider(clientProvider);
  const store = getStore("portfolio-content");

  assert.equal(await writeRawValue("portfolio-content", "published-content", "old", {
    clientProvider,
  }), true);
  assert.equal(await writeRawValue("portfolio-content", "published-content", "new", {
    clientProvider,
  }), false);
  assert.equal(await store.get("published-content"), "old");
  assert.equal(await writeRawValue("portfolio-content", "published-content", "new", {
    clientProvider,
    overwrite: true,
  }), true);
  assert.equal(await store.get("published-content"), "new");
});

test("Turso stores binary media and its metadata", async (t) => {
  const client = createClient({ url: "file::memory:" });
  t.after(() => client.close());
  const assets = createTursoAssetStoreProvider(async () => client);
  const data = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);

  await assets.set({
    id: "portfolio-image",
    fileName: "portrait.png",
    contentType: "image/png",
    data,
  });

  const stored = await assets.get("portfolio-image");
  assert.equal(stored.fileName, "portrait.png");
  assert.equal(stored.contentType, "image/png");
  assert.deepEqual(Buffer.from(stored.data), data);
  assert.equal(await assets.get("missing"), null);
});
