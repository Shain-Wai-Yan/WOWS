import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import { createServer } from "node:https";
import { request } from "node:http";
import { hashPassword } from "better-auth/crypto";
import { MongoClient, ObjectId } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { fixturePassword, fixtureUsers } from "./fixture-users.mjs";

if (readdirSync(".").some((name) => name.startsWith(".env") && name !== ".env.example")) {
  throw new Error("Run the browser suite from a clean checkout without .env files.");
}
if (!existsSync(".next/BUILD_ID")) throw new Error("Run the local production build before the browser suite.");

const replica = await MongoMemoryReplSet.create({
  replSet: { count: 1 },
  binary: { version: "8.2.6", downloadDir: resolve("node_modules/.cache/mongodb-memory-server") },
});
const tls = mkdtempSync(resolve(tmpdir(), "wows-e2e-tls."));

try {
  const key = resolve(tls, "local.key");
  const cert = resolve(tls, "local.crt");
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=localhost", "-keyout", key, "-out", cert], { stdio: "ignore" });
  const mongoUri = replica.getUri("wows_browser_tests");
  const client = new MongoClient(mongoUri);
  try {
    await client.connect();
    const db = client.db();
    const password = await hashPassword(fixturePassword);
    for (const user of Object.values(fixtureUsers)) {
      const id = new ObjectId();
      const dates = { createdAt: new Date(), updatedAt: new Date() };
      await db.collection("user").insertOne({ ...user, ...dates, _id: id, emailVerified: true });
      await db.collection("account").insertOne({
        ...dates,
        providerId: "credential",
        userId: id,
        accountId: id.toHexString(),
        password,
      });
    }
  } finally {
    await client.close();
  }

  const child = spawn(process.execPath, [
    "--import", resolve("e2e/market-data-fixture.mjs"),
    "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "3419",
  ], {
    stdio: "inherit",
    env: {
      PATH: process.env.PATH,
      TMPDIR: process.env.TMPDIR,
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      NEXT_PUBLIC_SITE_URL: "https://localhost:3418",
      BETTER_AUTH_URL: "https://localhost:3418",
      BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
      MONGODB_URI: mongoUri,
    },
  });
  const proxy = createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (incoming, outgoing) => {
    const forwarded = request({
      hostname: "127.0.0.1",
      port: 3419,
      path: incoming.url,
      method: incoming.method,
      headers: { ...incoming.headers, "x-forwarded-proto": "https" },
    }, (response) => {
      outgoing.writeHead(response.statusCode ?? 502, response.headers);
      response.pipe(outgoing);
    });
    forwarded.on("error", () => {
      outgoing.writeHead(503).end();
    });
    incoming.pipe(forwarded);
  });
  proxy.listen(3418, "localhost");
  const stop = () => child.kill("SIGTERM");
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  await new Promise((resolveExit, reject) => {
    child.on("error", reject);
    child.on("exit", (code) => { process.exitCode = code ?? 0; resolveExit(); });
  });
  proxy.close();
} finally {
  rmSync(tls, { recursive: true, force: true });
  await replica.stop();
}
