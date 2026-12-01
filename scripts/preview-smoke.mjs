import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { createServer } from "node:net";

// Test a production build on loopback only. No Shopware credentials or writes.
const probe = createServer();
await new Promise((resolve, reject) => {
  probe.once("error", reject);
  probe.listen(0, "127.0.0.1", resolve);
});
const port = probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const env = {
  ...process.env,
  NODE_ENV: "production",
  SITE_URL: `https://preview.viero.invalid`,
  VIERO_RELEASE_MODE: "preview",
  VIERO_LAUNCH_APPROVED: "false",
  VIERO_PREVIEW_USER: "smoke",
  VIERO_PREVIEW_PASSWORD: "loopback-test-only-password",
  SHOPWARE_STORE_API_URL: "",
  SHOPWARE_STORE_API_ACCESS_KEY: "",
  NEXT_TELEMETRY_DISABLED: "1",
};
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    String(port),
  ],
  { env, stdio: ["ignore", "pipe", "pipe"] },
);
let output = "";
server.stdout.on("data", (chunk) => {
  output = (output + chunk).slice(-16000);
});
server.stderr.on("data", (chunk) => {
  output = (output + chunk).slice(-16000);
});
server.on("error", (error) => {
  output += error.message;
});
const base = `http://127.0.0.1:${port}`;
try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error("Preview process exited");
    try {
      await fetch(base + "/robots.txt");
      ready = true;
      break;
    } catch {
      await delay(100);
    }
  }
  assert.ok(ready, "Preview starts within ten seconds");
  for (const [path, method] of [
    ["/", "GET"],
    ["/robots.txt", "GET"],
    ["/_next/static/unknown.js", "GET"],
    ["/kasse", "POST"],
  ]) {
    const response = await fetch(base + path, { method, redirect: "manual" });
    assert.equal(
      response.status,
      401,
      `${method} ${path} requires authentication`,
    );
    assert.match(response.headers.get("X-Robots-Tag"), /noindex/);
    assert.match(response.headers.get("Cache-Control"), /no-store/);
  }
  const headers = {
    Authorization: `Basic ${Buffer.from("smoke:loopback-test-only-password").toString("base64")}`,
  };
  const robots = await fetch(base + "/robots.txt", { headers });
  assert.equal(robots.status, 200);
  assert.match(await robots.text(), /Disallow: \//);
  const sitemap = await fetch(base + "/sitemap.xml", { headers });
  assert.equal(sitemap.status, 200);
  assert.ok(!(await sitemap.text()).includes("<loc>"));
  const diagnostics = await fetch(base + "/dev/shopware", { headers });
  assert.equal(diagnostics.status, 404);
  console.log(
    "PASS production preview: authentication, POST/assets protection, noindex/no-store, blocked robots, empty sitemap, diagnostics 404.",
  );
} catch (error) {
  console.error(error.message);
  // Server logs may include local paths but never contain supplied Shopware secrets.
  console.error(output);
  process.exitCode = 1;
} finally {
  server.kill("SIGTERM");
  await Promise.race([
    new Promise((resolve) => server.once("exit", resolve)),
    delay(3000),
  ]);
  if (server.exitCode === null) server.kill("SIGKILL");
}
