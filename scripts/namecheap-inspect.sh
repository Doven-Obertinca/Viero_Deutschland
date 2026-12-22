#!/usr/bin/env bash
set -euo pipefail
set +x
[[ "$1" == production ]]
root="$HOME/viero-production"
cd "$root"
current="$(readlink current)"
previous="$(readlink previous || true)"
[[ "$current" =~ ^releases/[0-9]+-[0-9]+$ ]]
build_id="$(cat "$current/.next/BUILD_ID")"

printf 'currentRelease=%s\n' "$current"
printf 'currentBuildId=%s\n' "$build_id"
printf 'previousRelease=%s\n' "${previous:-none}"
for release in 20261222-1 20261218-1; do
  if [[ -f "releases/$release/.next/BUILD_ID" ]]; then
    printf 'fallback_%s=present\n' "$release"
  else
    printf 'fallback_%s=missing\n' "$release"
  fi
done

node --input-type=commonjs - "$root" <<'NODE'
const fs = require("node:fs");
const root = process.argv[2];
const expected = {
  SITE_URL: "https://viero-deutschland.de",
  SHOPWARE_STORE_API_URL:
    "https://shopware.viero-deutschland.de/store-api",
  SHOPWARE_ENVIRONMENT: "production",
  SHOPWARE_EXPECTED_CHANNEL_ID: "01907421f12572c39efe08062d1036d5",
  VIERO_RELEASE_MODE: "live",
  VIERO_LAUNCH_APPROVED: "true",
};
let redisUrl;
const matches = [];
for (const pid of fs.readdirSync("/proc").filter((entry) => /^\d+$/.test(entry))) {
  try {
    const cmd = fs.readFileSync(`/proc/${pid}/cmdline`, "utf8").replaceAll("\0", " ");
    if (
      cmd.includes(`${root}/viero.cjs`) ||
      cmd.includes(`${root}/current/server.js`)
    ) {
      const env = Object.fromEntries(
        fs.readFileSync(`/proc/${pid}/environ`, "utf8")
          .split("\0")
          .filter(Boolean)
          .map((entry) => {
            const index = entry.indexOf("=");
            return [entry.slice(0, index), entry.slice(index + 1)];
          }),
      );
      matches.push({ pid, env });
    }
  } catch {
    // Processes outside this account can be unreadable.
  }
}
const active = matches.at(-1);
const env = active?.env ?? {};
try {
  const parsed = new URL(env.UPSTASH_REDIS_REST_URL ?? "");
  if (
    parsed.protocol === "https:" &&
    !parsed.username &&
    !parsed.password &&
    !parsed.search &&
    !parsed.hash &&
    parsed.hostname.endsWith(".upstash.io")
  )
    redisUrl = parsed;
} catch {}
const configured =
  !!active &&
  Object.entries(expected).every(([key, value]) => env[key] === value) &&
  env.VIERO_STAGING_WRITES !== "true" &&
  !!env.SHOPWARE_STORE_API_ACCESS_KEY &&
  !!redisUrl &&
  !!env.UPSTASH_REDIS_REST_TOKEN;
console.log(`runtimeProcessFound=${Boolean(active)}`);
console.log(`runtimeConfigurationLoaded=${configured}`);
console.log(`configuredPaymentMethod=${Boolean(
  env.SHOPWARE_DIRECT_TRANSFER_METHOD_ID ||
    env.SHOPWARE_CREDIT_CARD_METHOD_ID
)}`);
console.log(`bankInstructionConfigured=${Boolean(
  env.VIERO_TRANSFER_RECIPIENT &&
    env.VIERO_TRANSFER_IBAN &&
    env.VIERO_TRANSFER_BIC
)}`);
console.log(`invoiceFlagDisabled=${env.VIERO_INVOICE_VERIFIED !== "true"}`);
console.log(`redisConfigurationValid=${Boolean(redisUrl)}`);

async function main() {
  let context = null;
  let contextStatus = null;
  if (configured) {
    try {
      const response = await fetch(`${env.SHOPWARE_STORE_API_URL}/context`, {
        headers: { "sw-access-key": env.SHOPWARE_STORE_API_ACCESS_KEY },
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
      contextStatus = response.status;
      context = response.ok ? await response.json() : null;
    } catch {}
  }
  const group = context?.currentCustomerGroup;
  const channelOk =
    context?.salesChannel?.id === expected.SHOPWARE_EXPECTED_CHANNEL_ID &&
    context?.salesChannel?.active === true;
  console.log(`storeApiHttpStatus=${contextStatus ?? "unavailable"}`);
  console.log(`storeApiChannelVerified=${channelOk}`);
  console.log(`storeApiEuro=${context?.currency?.isoCode === "EUR"}`);
  console.log(
    `storeApiStandardGrossContext=${
      group?.id === "23b0a9d6180241ac8bfb1320e8a65381" &&
      group?.displayGross === true &&
      (context?.taxState ?? context?.context?.taxState) === "gross"
    }`,
  );
  let vorkasse = false;
  if (configured && contextStatus === 200) {
    try {
      const response = await fetch(
        `${env.SHOPWARE_STORE_API_URL}/payment-method?onlyAvailable=1`,
        {
          method: "POST",
          headers: {
            "sw-access-key": env.SHOPWARE_STORE_API_ACCESS_KEY,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ limit: 100 }),
          redirect: "error",
          signal: AbortSignal.timeout(10000),
        },
      );
      const methods = response.ok ? await response.json() : null;
      vorkasse =
        methods?.elements?.some(
          (method) =>
            method.active === true &&
            method.technicalName === "payment_prepayment",
        ) === true;
    } catch {}
  }
  console.log(`vorkasseAvailable=${vorkasse}`);

  let redisPing = false;
  let redisStatus = null;
  if (configured) {
    try {
      const response = await fetch(
        `${redisUrl.href.replace(/\/$/, "")}/ping`,
        {
          headers: {
            Authorization: `Bearer ${env.UPSTASH_REDIS_REST_TOKEN}`,
          },
          redirect: "error",
          signal: AbortSignal.timeout(10000),
        },
      );
      redisStatus = response.status;
      const result = response.ok ? await response.json() : null;
      redisPing = result?.result === "PONG";
    } catch {}
  }
  console.log(`redisHttpStatus=${redisStatus ?? "unavailable"}`);
  console.log(`redisPing=${redisPing}`);

  let publicStatus = null;
  try {
    const response = await fetch("https://viero-deutschland.de/", {
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    publicStatus = response.status;
  } catch {}
  console.log(`publicHttpsStatus=${publicStatus ?? "unavailable"}`);
}
main().catch(() => {
  console.log("runtimeInspectionCompleted=false");
  process.exitCode = 1;
});
NODE
