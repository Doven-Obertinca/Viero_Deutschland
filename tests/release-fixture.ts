import type { TestContext } from "node:test";
import { earliestLaunch } from "../lib/release";

// Test-only approval for mocked API calls. Never used by the application.
export function mockLiveRelease(t: TestContext) {
  const keys = ["VIERO_RELEASE_MODE", "VIERO_LAUNCH_APPROVED"];
  const old = keys.map((key) => process.env[key]);
  process.env.VIERO_RELEASE_MODE = "live";
  process.env.VIERO_LAUNCH_APPROVED = "true";
  t.mock.method(Date, "now", () => earliestLaunch + 1);
  t.after(() =>
    keys.forEach((key, i) => {
      if (old[i] === undefined) delete process.env[key];
      else process.env[key] = old[i];
    }),
  );
}
