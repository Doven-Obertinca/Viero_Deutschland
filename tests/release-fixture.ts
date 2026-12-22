import type { TestContext } from "node:test";
import acceptance from "../config/launch-acceptance.json";
import { publicOrigin, backendOrigin, vieroChannelId } from "../lib/release";

// Test-only approval for mocked API calls. Never used by the application.
export const liveFixture = {
  VIERO_RELEASE_MODE: "live",
  VIERO_LAUNCH_APPROVED: "true",
  SITE_URL: publicOrigin,
  SHOPWARE_ENVIRONMENT: "production",
  SHOPWARE_EXPECTED_CHANNEL_ID: vieroChannelId,
  SHOPWARE_STORE_API_URL: backendOrigin + "/store-api",
  SHOPWARE_STORE_API_ACCESS_KEY: "mock",
  SHOPWARE_CREDIT_CARD_METHOD_ID: "f".repeat(32),
  VIERO_TRANSFER_RECIPIENT: "mock",
  VIERO_TRANSFER_IBAN: "mock",
  UPSTASH_REDIS_REST_URL: "https://redis.invalid",
  UPSTASH_REDIS_REST_TOKEN: "mock",
};
export function mockLiveRelease(t: TestContext) {
  const keys = Object.keys(liveFixture);
  for (const entry of Object.values(acceptance.checks)) {
    const old = { ...entry };
    Object.assign(entry, { passed: true, evidence: "mock" });
    t.after(() => {
      Object.assign(entry, old);
    });
  }
  const old = keys.map((key) => process.env[key]);
  Object.assign(process.env, liveFixture);
  t.after(() =>
    keys.forEach((key, i) => {
      if (old[i] === undefined) delete process.env[key];
      else process.env[key] = old[i];
    }),
  );
}
