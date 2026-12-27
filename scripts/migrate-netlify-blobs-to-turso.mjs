import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getStore as getBlobStore, setEnvironmentContext } from "@netlify/blobs";
import { initializeTurso, writeRawValue } from "../netlify/lib/tursoStore.mjs";

const projectRoot = resolve(import.meta.dirname, "..");
const envFile = resolve(projectRoot, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const stateFile = resolve(projectRoot, ".netlify", "state.json");
let linkedSiteId = "";
if (existsSync(stateFile)) {
  try {
    linkedSiteId = JSON.parse(readFileSync(stateFile, "utf8")).siteId || "";
  } catch {
    throw new Error("Could not read the linked Netlify site ID from .netlify/state.json.");
  }
}

const siteId = process.env.NETLIFY_SITE_ID?.trim() || linkedSiteId;
const netlifyToken = process.env.NETLIFY_AUTH_TOKEN?.trim();
if (!siteId || !netlifyToken) {
  throw new Error(
    "Set NETLIFY_AUTH_TOKEN and link the site with `npx netlify link` before migrating.",
  );
}

const apply = process.argv.includes("--apply");
const overwrite = process.argv.includes("--overwrite");
if (overwrite && !apply) {
  throw new Error("Use --overwrite together with --apply.");
}

setEnvironmentContext({ siteID: siteId, token: netlifyToken });
await initializeTurso();

const stores = ["portfolio-content", "portfolio-messages", "admin-auth"];
let imported = 0;
let skipped = 0;
for (const namespace of stores) {
  const source = getBlobStore(namespace);
  let storeImported = 0;
  let storeSkipped = 0;
  let storeFound = 0;
  for await (const page of source.list({ paginate: true })) {
    for (const blob of page.blobs) {
      const value = await source.get(blob.key, { type: "text" });
      if (value === null) {
        throw new Error(`Netlify Blobs entry disappeared during migration (${namespace}).`);
      }
      storeFound += 1;
      if (!apply) continue;
      const wasImported = await writeRawValue(namespace, blob.key, value, { overwrite });
      if (wasImported) storeImported += 1;
      else storeSkipped += 1;
    }
  }
  imported += storeImported;
  skipped += storeSkipped;
  console.log(
    `${namespace}: ${apply ? `${storeImported} copied, ${storeSkipped} preserved` : `${storeFound} ready to copy`}`,
  );
}

if (apply) {
  console.log(`Migration complete: ${imported} copied; ${skipped} existing Turso records preserved.`);
} else {
  console.log("Dry run only. Run with --apply to copy data; add --overwrite only to replace Turso records.");
}
