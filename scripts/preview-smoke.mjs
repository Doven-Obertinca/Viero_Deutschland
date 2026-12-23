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
  PORT: String(port),
  HOSTNAME: "127.0.0.1",
  NODE_ENV: "production",
  SITE_URL: `https://preview.viero.invalid`,
  VIERO_RELEASE_MODE: "preview",
  VIERO_LAUNCH_APPROVED: "false",
  SHOPWARE_STORE_API_URL: "",
  SHOPWARE_STORE_API_ACCESS_KEY: "",
  NEXT_TELEMETRY_DISABLED: "1",
};
const server = spawn(process.execPath, [".next/standalone/server.js"], {
  env,
  stdio: ["ignore", "pipe", "pipe"],
});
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
  const robots = await fetch(base + "/robots.txt");
  assert.equal(robots.status, 200);
  assert.match(robots.headers.get("x-robots-tag") ?? "", /noindex/);
  const cart = await fetch(base + "/warenkorb");
  assert.equal(cart.status, 200);
  assert.match(cart.headers.get("cache-control") ?? "", /no-store/);
  assert.doesNotMatch(await cart.text(), /arrival-loader\.mp4/);
  assert.match(await robots.text(), /Disallow: \//);
  const sitemap = await fetch(base + "/sitemap.xml");
  assert.equal(sitemap.status, 200);
  assert.ok(!(await sitemap.text()).includes("<loc>"));
  const webhook = await fetch(base + "/api/stripe/webhook", {
    method: "POST",
    body: "{}",
  });
  assert.equal(
    webhook.status,
    404,
    "Restricted preview must not process Stripe events",
  );
  const diagnostics = await fetch(base + "/dev/shopware");
  assert.equal(diagnostics.status, 404);
  console.log(
    "PASS production preview: direct access, noindex/no-store, blocked robots, empty sitemap, diagnostics 404.",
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
