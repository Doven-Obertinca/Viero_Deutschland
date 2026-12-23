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
for release in "$current" "$previous"; do
  [[ "$release" =~ ^releases/[0-9]+-[0-9]+$ && ! -L "$release" ]]
  for file in server.js .next/BUILD_ID .next/static public node_modules/next; do
    test -e "$release/$file" || { echo "structureFailed=$release"; exit 1; }
  done
  echo "structureVerified=$release"
done
[[ "$current" != "$previous" && ! -L releases ]]
export PATH="$HOME/nodevenv/viero-production/24/bin:/opt/alt/alt-nodejs24/root/usr/bin:$PATH"
node -e 'process.exit(process.platform==="linux" && process.arch==="x64" && process.versions.node.startsWith("24.") ? 0 : 1)'
origin=false
for attempt in 1 2 3; do
  headers=$(curl -q -fsS --max-time 8 --resolve viero-deutschland.de:443:198.54.126.125 -D - -o /dev/null https://viero-deutschland.de/) || continue
  if grep -Eq '^HTTP/[^ ]+ 200' <<<"$headers" && ! grep -Eiq '^x-robots-tag:.*noindex' <<<"$headers"; then
    echo originHttps200Indexable=true
    origin=true
    break
  fi
  echo originHttps200Indexable=false
  exit 1
done
[[ $origin == true ]] || { echo originHttps200Indexable=unavailable; exit 2; }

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
const release = fs.realpathSync(root + "/current");
function scan() {
const matches = [];
for (const pid of fs.readdirSync("/proc").filter((entry) => /^\d+$/.test(entry))) {
  try {
    const dir = "/proc/" + pid;
    if (fs.statSync(dir).uid !== process.getuid() ||
        fs.readlinkSync(dir + "/cwd") !== release ||
        fs.readlinkSync(dir + "/exe") !== fs.realpathSync(process.execPath)) continue;
    if (/^next-server(?: |$)/.test(fs.readFileSync(dir + "/comm","utf8").trim())) {
      const env = Object.fromEntries(
        fs.readFileSync(`/proc/${pid}/environ`, "utf8")
          .split("\0")
          .filter(Boolean)
          .map((entry) => {
            const index = entry.indexOf("=");
            return [entry.slice(0, index), entry.slice(index + 1)];
          }),
      );
      if (fs.readlinkSync(dir + "/cwd") === release) matches.push({ pid, env });
    }
  } catch {
    // Processes outside this account can be unreadable.
  }
}
return matches;
}
let matches = scan();
for(let i=0; !matches.length && i<6; i++){
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,2000);
  require("node:child_process").spawnSync("curl", [
    "-qfsS", "--max-time", "3", "--resolve", "viero-deutschland.de:443:198.54.126.125",
    "https://viero-deutschland.de/?warm=" + Date.now()
  ], {stdio:"ignore", timeout:4000});
  matches = scan();
}
if(matches.length !== 1 || fs.realpathSync(root + "/current") !== release){
  console.log("runtimeProcessFound=" + (matches.length ? "ambiguous" : "unavailable"));
  process.exit(2);
}
const [active] = matches;
const env = active.env;
if (!env.SITE_URL) { console.log("runtimeConfigurationLoaded=unavailable"); process.exit(2); }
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
console.log(`optionalCardOrDirectTransferConfigured=${Boolean(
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
  for(const [key,value] of Object.entries(expected)) console.log(key+"Matches="+(env[key]===value));
  console.log("stagingWritesDisabled="+(env.VIERO_STAGING_WRITES!=="true"));
  const shop = env.SHOPWARE_STORE_API_URL === expected.SHOPWARE_STORE_API_URL && !!env.SHOPWARE_STORE_API_ACCESS_KEY;
  let context = null;
  let contextStatus = null;
  if (shop) {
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
  console.log(`storeApiChannelVerified=${context ? channelOk : "unavailable"}`);
  console.log(`storeApiEuro=${!context ? "unavailable" : context?.currency?.isoCode === "EUR"}`);
  console.log(
    `storeApiStandardGrossContext=${
      !context ? "unavailable" : group?.id === "23b0a9d6180241ac8bfb1320e8a65381" &&
      group?.displayGross === true &&
      (context?.taxState ?? context?.context?.taxState) === "gross"
    }`,
  );
  let vorkasse = "unavailable";
  if (shop && contextStatus === 200) {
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
      if(methods) vorkasse =
        methods?.elements?.some(
          (method) =>
            method.active === true &&
            method.technicalName === "payment_prepayment",
        ) === true;
    } catch {}
  }
  console.log(`vorkasseAvailable=${vorkasse}`);

  let redisPing = "unavailable";
  let redisStatus = null;
  if (redisUrl && env.UPSTASH_REDIS_REST_TOKEN) {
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
      if(result) redisPing = result?.result === "PONG";
    } catch {}
  }
  if (redisPing === true) {
    // Managed providers may hide CONFIG. Never infer persistence from PING.
    async function readSetting(key) {
      try {
        const response = await fetch(redisUrl, {
          method: "POST",
          headers: { Authorization: "Bearer " + env.UPSTASH_REDIS_REST_TOKEN,
            "Content-Type": "application/json" },
          body: JSON.stringify(["CONFIG", "GET", key]),
          redirect: "error", signal: AbortSignal.timeout(4000),
        });
        const result = response.ok && (await response.json()).result;
        if (Array.isArray(result) && result[0] === key && typeof result[1] === "string")
          return result[1];
      } catch {}
    }
    const [policy, aof, snapshots] = await Promise.all(
      ["maxmemory-policy", "appendonly", "save"].map(readSetting)
    );
    console.log("redisNoEviction=" + (policy ? policy === "noeviction" : "unavailable"));
    console.log("redisAofEnabled=" + (aof ? aof === "yes" : "unavailable"));
    console.log("redisSnapshotSchedule=" + (snapshots == null ? "unavailable" : !!snapshots));
  }
  console.log(`redisHttpStatus=${redisStatus ?? "unavailable"}`);
  console.log(`redisPing=${redisPing}`);

  if (!configured || !channelOk || context?.currency?.isoCode !== "EUR" ||
      group?.id !== "23b0a9d6180241ac8bfb1320e8a65381" || group?.displayGross !== true ||
      (context?.taxState ?? context?.context?.taxState) !== "gross" ||
      vorkasse !== true || redisPing !== true || !env.VIERO_TRANSFER_RECIPIENT?.trim() ||
      !env.VIERO_TRANSFER_IBAN?.trim() || !env.VIERO_TRANSFER_BIC?.trim() ||
      env.VIERO_INVOICE_VERIFIED === "true") process.exitCode=1;
  let publicStatus = null;
  try {
    const response = await fetch("https://viero-deutschland.de/", {
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    publicStatus = response.status;
  } catch {}
  console.log(`publicHttpsStatus=${publicStatus ?? "unavailable"}`);
  if (publicStatus !== 200) process.exitCode = 1;
}
main().catch(() => {
  console.log("runtimeInspectionCompleted=false");
  process.exitCode = 1;
});
NODE
