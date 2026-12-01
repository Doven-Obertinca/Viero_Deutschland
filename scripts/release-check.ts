import { readFile } from "node:fs/promises";
import { earliestLaunch, releasePolicy, vieroChannelId } from "../lib/release";

async function main() {
  // Read-only: never deploys, changes DNS, writes Redis or places an order.
  const activation = process.argv.includes("--activation");
  const online = process.argv.includes("--online");
  let failures = 0;
  function check(name: string, passed: boolean) {
    console.log(`${passed ? "PASS" : "BLOCKED"} ${name}`);
    if (!passed) failures++;
  }
  function httpsOrigin(value: string | undefined) {
    try {
      const u = new URL(value ?? "");
      return (
        u.protocol === "https:" &&
        !u.username &&
        !u.password &&
        u.pathname === "/" &&
        !u.search &&
        !u.hash
      );
    } catch {
      return false;
    }
  }
  function validApi(value: string | undefined) {
    try {
      const u = new URL(value ?? "");
      return (
        u.protocol === "https:" &&
        !u.username &&
        !u.password &&
        !u.search &&
        !u.hash &&
        u.pathname.replace(/\/$/, "") === "/store-api"
      );
    } catch {
      return false;
    }
  }
  check("Public HTTPS frontend origin", httpsOrigin(process.env.SITE_URL));
  check(
    "Store API credentials configured",
    validApi(process.env.SHOPWARE_STORE_API_URL) &&
      !!process.env.SHOPWARE_STORE_API_ACCESS_KEY,
  );
  check(
    "Expected Viero channel configured",
    process.env.SHOPWARE_EXPECTED_CHANNEL_ID === vieroChannelId,
  );
  check(
    "Approved Vorkasse recipient and IBAN configured",
    !!process.env.VIERO_TRANSFER_RECIPIENT && !!process.env.VIERO_TRANSFER_IBAN,
  );
  check(
    "Shared order-submission storage configured",
    httpsOrigin(process.env.UPSTASH_REDIS_REST_URL) &&
      !!process.env.UPSTASH_REDIS_REST_TOKEN,
  );
  if (process.env.VIERO_CARD_REQUIRED !== "false")
    check(
      "Card provider method ID configured",
      /^[a-f0-9]{32}$/i.test(process.env.SHOPWARE_CREDIT_CARD_METHOD_ID ?? ""),
    );
  if (releasePolicy().preview)
    check(
      "Private preview credentials configured",
      !!process.env.VIERO_PREVIEW_USER &&
        (process.env.VIERO_PREVIEW_PASSWORD?.length ?? 0) >= 20,
    );
  const acceptance = JSON.parse(
    await readFile("config/launch-acceptance.json", "utf8"),
  );
  for (const [name, raw] of Object.entries(acceptance.checks)) {
    const entry = raw as { passed: boolean; evidence: string };
    check(
      `Acceptance: ${name}`,
      entry.passed === true && entry.evidence.trim().length > 0,
    );
  }
  if (
    online &&
    validApi(process.env.SHOPWARE_STORE_API_URL) &&
    process.env.SHOPWARE_STORE_API_URL &&
    process.env.SHOPWARE_STORE_API_ACCESS_KEY
  ) {
    try {
      const response = await fetch(
        process.env.SHOPWARE_STORE_API_URL.replace(/\/$/, "") + "/context",
        {
          headers: {
            "sw-access-key": process.env.SHOPWARE_STORE_API_ACCESS_KEY,
          },
          signal: AbortSignal.timeout(10000),
        },
      );
      const context = response.ok ? await response.json() : null;
      check(
        "Live API resolves to active Viero/EUR",
        context?.salesChannel?.id === vieroChannelId &&
          context?.salesChannel?.active === true &&
          context?.currency?.isoCode === "EUR",
      );
      if (process.env.VIERO_CARD_REQUIRED !== "false") {
        const methodsResponse = await fetch(
          process.env.SHOPWARE_STORE_API_URL.replace(/\/$/, "") +
            "/payment-method?onlyAvailable=1",
          {
            method: "POST",
            headers: {
              "sw-access-key": process.env.SHOPWARE_STORE_API_ACCESS_KEY,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ limit: 100 }),
            signal: AbortSignal.timeout(10000),
          },
        );
        const methods = methodsResponse.ok
          ? await methodsResponse.json()
          : null;
        check(
          "Configured card method available in Viero",
          !!process.env.SHOPWARE_CREDIT_CARD_METHOD_ID &&
            methods?.elements?.some(
              (m: { id: string; active?: boolean }) =>
                m.id === process.env.SHOPWARE_CREDIT_CARD_METHOD_ID &&
                m.active === true,
            ) === true,
        );
      }
    } catch {
      check("Live API reachable", false);
    }
  }
  if (activation) {
    check("January 2027 launch embargo ended", Date.now() >= earliestLaunch);
    check("Explicit release approval enabled", releasePolicy().live);
  }
  console.log(
    failures
      ? `${failures} launch requirements remain. No release performed.`
      : "Checks passed. No release performed.",
  );
  process.exitCode = failures ? 1 : 0;
}
main().catch(() => {
  console.error("Release check could not complete. No release performed.");
  process.exitCode = 1;
});
