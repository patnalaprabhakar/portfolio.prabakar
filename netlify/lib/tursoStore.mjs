import { createClient as createWebClient } from "@libsql/client/web";

const CREATE_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS app_store (
    namespace TEXT NOT NULL,
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (namespace, key)
  ) WITHOUT ROWID
`;

const CREATE_ASSETS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS app_assets (
    id TEXT PRIMARY KEY,
    file_name TEXT NOT NULL,
    content_type TEXT NOT NULL,
    data BLOB NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) WITHOUT ROWID
`;

const UPSERT_SQL = `
  INSERT INTO app_store (namespace, key, value, updated_at)
  VALUES (?, ?, ?, CURRENT_TIMESTAMP)
  ON CONFLICT (namespace, key) DO UPDATE SET
    value = excluded.value,
    updated_at = CURRENT_TIMESTAMP
`;

const INSERT_IF_ABSENT_SQL = `
  INSERT OR IGNORE INTO app_store (namespace, key, value)
  VALUES (?, ?, ?)
`;

let clientPromise;
const schemaPromises = new WeakMap();
const assetSchemaPromises = new WeakMap();

async function getDefaultClient() {
  if (!clientPromise) {
    clientPromise = Promise.resolve().then(async () => {
      const url = process.env.TURSO_DATABASE_URL?.trim();
      const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
      if (!url) {
        throw new Error("Turso storage is not configured. Set TURSO_DATABASE_URL.");
      }
      if (!url.startsWith("file:") && !authToken) {
        throw new Error("Turso storage requires TURSO_AUTH_TOKEN for remote databases.");
      }
      if (url.startsWith("file:")) {
        const localClientModule = "@libsql/client/node";
        const { createClient } = await import(localClientModule);
        return createClient({ url });
      }
      const normalizedUrl = url.replace(/^libsql:\/\//i, "https://");
      return createWebClient({
        url: normalizedUrl,
        authToken,
        fetch: async (input, init) => {
          const response = await globalThis.fetch(input, init);
          if (!response.ok) {
            const target = typeof input === "string" ? input : input?.url ?? "";
            let endpoint = "unknown";
            try {
              const parsed = new URL(target);
              endpoint = `${parsed.origin}${parsed.pathname}`;
            } catch {
              endpoint = "invalid-url";
            }
            console.error("Turso HTTP error", {
              status: response.status,
              contentType: response.headers.get("content-type"),
              endpoint,
              urlScheme: url.split(":")[0],
              tokenLength: authToken.length,
              tokenLooksJwt: authToken.split(".").length === 3,
            });
          }
          return response;
        },
      });
    });
  }

  try {
    return await clientPromise;
  } catch (error) {
    clientPromise = undefined;
    throw error;
  }
}

async function ensureSchema(client) {
  let schemaPromise = schemaPromises.get(client);
  if (!schemaPromise) {
    schemaPromise = client.execute(CREATE_TABLE_SQL);
    schemaPromises.set(client, schemaPromise);
  }
  try {
    await schemaPromise;
  } catch (error) {
    schemaPromises.delete(client);
    throw error;
  }
}

async function ensureAssetSchema(client) {
  let schemaPromise = assetSchemaPromises.get(client);
  if (!schemaPromise) {
    schemaPromise = client.execute(CREATE_ASSETS_TABLE_SQL);
    assetSchemaPromises.set(client, schemaPromise);
  }
  try {
    await schemaPromise;
  } catch (error) {
    assetSchemaPromises.delete(client);
    throw error;
  }
}

function assertStorageKey(namespace, key) {
  if (typeof namespace !== "string" || !namespace.trim()) {
    throw new TypeError("Turso storage namespace must be a non-empty string.");
  }
  if (typeof key !== "string" || !key) {
    throw new TypeError("Turso storage key must be a non-empty string.");
  }
}

export async function initializeTurso() {
  const client = await getDefaultClient();
  await ensureSchema(client);
  return client;
}

export async function writeRawValue(
  namespace,
  key,
  value,
  { overwrite = false, clientProvider = getDefaultClient } = {},
) {
  assertStorageKey(namespace, key);
  if (typeof value !== "string") {
    throw new TypeError("Turso storage values must be strings.");
  }
  const client = await clientProvider();
  await ensureSchema(client);
  const result = await client.execute({
    sql: overwrite ? UPSERT_SQL : INSERT_IF_ABSENT_SQL,
    args: [namespace, key, value],
  });
  return result.rowsAffected > 0;
}

export function createTursoStoreProvider(clientProvider = getDefaultClient) {
  return (namespace) => ({
    async get(key, options = {}) {
      assertStorageKey(namespace, key);
      const client = await clientProvider();
      await ensureSchema(client);
      const result = await client.execute({
        sql: "SELECT value FROM app_store WHERE namespace = ? AND key = ?",
        args: [namespace, key],
      });
      if (result.rows.length === 0) return null;
      const value = result.rows[0].value;
      if (typeof value !== "string") {
        throw new Error("Turso returned an invalid stored value.");
      }
      return options.type === "json" ? JSON.parse(value) : value;
    },
    async setJSON(key, value) {
      assertStorageKey(namespace, key);
      const serialized = JSON.stringify(value);
      if (serialized === undefined) {
        throw new TypeError("Turso cannot store an undefined JSON value.");
      }
      const client = await clientProvider();
      await ensureSchema(client);
      await client.execute({
        sql: UPSERT_SQL,
        args: [namespace, key, serialized],
      });
    },
    async delete(key) {
      assertStorageKey(namespace, key);
      const client = await clientProvider();
      await ensureSchema(client);
      await client.execute({
        sql: "DELETE FROM app_store WHERE namespace = ? AND key = ?",
        args: [namespace, key],
      });
    },
  });
}

export function createTursoAssetStoreProvider(clientProvider = getDefaultClient) {
  return {
    async set({ id, fileName, contentType, data }) {
      assertStorageKey("assets", id);
      if (
        typeof fileName !== "string" ||
        typeof contentType !== "string" ||
        !(data instanceof Uint8Array)
      ) {
        throw new TypeError("Turso asset metadata or binary data is invalid.");
      }
      const client = await clientProvider();
      await ensureAssetSchema(client);
      await client.execute({
        sql: `INSERT INTO app_assets (id, file_name, content_type, data)
          VALUES (?, ?, ?, ?)
          ON CONFLICT (id) DO UPDATE SET
            file_name = excluded.file_name,
            content_type = excluded.content_type,
            data = excluded.data,
            created_at = CURRENT_TIMESTAMP`,
        args: [id, fileName, contentType, data],
      });
    },
    async get(id) {
      assertStorageKey("assets", id);
      const client = await clientProvider();
      await ensureAssetSchema(client);
      const result = await client.execute({
        sql: "SELECT file_name, content_type, data FROM app_assets WHERE id = ?",
        args: [id],
      });
      if (result.rows.length === 0) return null;
      const row = result.rows[0];
      if (
        typeof row.file_name !== "string" ||
        typeof row.content_type !== "string" ||
        (!(row.data instanceof Uint8Array) && !(row.data instanceof ArrayBuffer))
      ) {
        throw new Error("Turso returned an invalid stored asset.");
      }
      return {
        fileName: row.file_name,
        contentType: row.content_type,
        data: new Uint8Array(row.data),
      };
    },
  };
}

export const getStore = createTursoStoreProvider();
export const getAssetStore = createTursoAssetStoreProvider();
