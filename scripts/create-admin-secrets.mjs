import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const envPath = resolve(process.cwd(), ".env");
if (!existsSync(envPath)) {
  console.error("Create the ignored local .env file before running this setup.");
  process.exitCode = 1;
} else {
  const input = createInterface({ input: stdin, output: stdout });
  const email = (process.argv[2] || await input.question("Admin email: ")).trim().toLowerCase();
  input.close();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error("Enter a valid admin email address.");
    process.exitCode = 1;
  } else {
    const envLines = readFileSync(envPath, "utf8").split(/\r?\n/);
    const updates = new Map([
      ["ADMIN_EMAIL", email],
      ["ADMIN_SESSION_SECRET", randomBytes(32).toString("base64url")],
    ]);
    const written = new Set();
    const nextLines = envLines.flatMap((line) => {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=/);
      if (!match || !updates.has(match[1])) return [line];
      if (written.has(match[1])) return [];
      written.add(match[1]);
      return [`${match[1]}=${updates.get(match[1])}`];
    });
    for (const [key, value] of updates) {
      if (!written.has(key)) nextLines.push(`${key}=${value}`);
    }
    writeFileSync(envPath, nextLines.join("\n").replace(/\n*$/, "\n"), { mode: 0o600 });
    stdout.write("Admin email and session secret were saved to the ignored .env file.\n");
  }
}
