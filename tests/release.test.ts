import { businessGroupId } from "../lib/shopware/guest";
import { mockLiveRelease, liveFixture } from "./release-fixture";
import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { releasePolicy, vieroChannelId } from "../lib/release";
import { storeRequest } from "../lib/shopware/client";
import { durableSubmission } from "../lib/shopware/submission-store";
import { proxy } from "../proxy";
import { NextRequest } from "next/server";

test("production preview opens without credentials and retains crawler restrictions", async (t) => {
  const keys = ["NODE_ENV", "VIERO_RELEASE_MODE"];
  const previous = keys.map((key) => process.env[key]);
  t.after(() =>
    keys.forEach((key, i) => {
      if (previous[i] === undefined) delete process.env[key];
      else process.env[key] = previous[i];
    }),
  );
  Object.assign(process.env, {
    NODE_ENV: "production",
    VIERO_RELEASE_MODE: "preview",
  });
  for (const path of ["/", "/_next/static/test.js", "/robots.txt", "/kasse"]) {
    const response = await proxy(
      new NextRequest(`https://preview.example${path}`),
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("WWW-Authenticate"), null);
    assert.match(response.headers.get("X-Robots-Tag")!, /noindex/);
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  }
});

test("staging write verifies the real channel before dispatch and rejects the production channel", async (t) => {
  const keys = [
    "VIERO_RELEASE_MODE",
    "SHOPWARE_ENVIRONMENT",
    "VIERO_STAGING_WRITES",
    "SHOPWARE_EXPECTED_CHANNEL_ID",
    "SHOPWARE_STORE_API_URL",
    "SHOPWARE_STORE_API_ACCESS_KEY",
  ];
  const previous = keys.map((key) => process.env[key]);
  const oldFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = oldFetch;
    keys.forEach((key, i) => {
      if (previous[i] === undefined) delete process.env[key];
      else process.env[key] = previous[i];
    });
  });
  Object.assign(process.env, {
    VIERO_RELEASE_MODE: "staging",
    SHOPWARE_ENVIRONMENT: "staging",
    VIERO_STAGING_WRITES: "true",
    SHOPWARE_EXPECTED_CHANNEL_ID: "a".repeat(32),
    SHOPWARE_STORE_API_URL: "https://staging.example/store-api",
    SHOPWARE_STORE_API_ACCESS_KEY: "test",
  });
  let writes = 0;
  let channel = vieroChannelId;
  globalThis.fetch = async (input) => {
    if (String(input).endsWith("/context"))
      return Response.json({
        salesChannel: { id: channel },
        currency: { isoCode: "EUR" },
        customer: {
          id: "buyer",
          guest: false,
          accountType: "business",
          groupId: businessGroupId,
        },
        currentCustomerGroup: { id: businessGroupId, displayGross: false },
        taxState: "net",
      });
    writes++;
    return Response.json({ id: "order-id" });
  };
  await assert.rejects(
    storeRequest("/checkout/order", z.object({ id: z.string() })),
    { message: "CONFIGURATION" },
  );
  assert.equal(writes, 0);
  channel = "a".repeat(32);
  assert.deepEqual(
    await storeRequest("/checkout/order", z.object({ id: z.string() })),
    { id: "order-id" },
  );
  assert.equal(writes, 1);
});

test("Live release requires approval, evidence and at least one configured guest payment", (t) => {
  assert.equal(releasePolicy({}).live, false);
  const live = liveFixture;
  assert.equal(
    releasePolicy({ ...live, VIERO_STAGING_WRITES: "true" }).live,
    false,
  );
  mockLiveRelease(t);
  for (const key of Object.keys(live).filter(
    (k) =>
      !k.startsWith("VIERO_TRANSFER_") &&
      k !== "SHOPWARE_CREDIT_CARD_METHOD_ID",
  ))
    assert.equal(
      releasePolicy({ ...live, [key]: undefined }).writes,
      false,
      key,
    );
  assert.equal(
    releasePolicy({
      ...live,
      SHOPWARE_STORE_API_URL: live.SITE_URL + "/store-api",
    }).live,
    false,
  );
  const cardOnly = { ...live, VIERO_TRANSFER_IBAN: undefined };
  assert.equal(releasePolicy(cardOnly).live, false);
  assert.equal(
    releasePolicy({ ...live, SHOPWARE_CREDIT_CARD_METHOD_ID: undefined }).live,
    true,
  );
  assert.equal(
    releasePolicy({ ...cardOnly, SHOPWARE_CREDIT_CARD_METHOD_ID: undefined })
      .live,
    false,
  );
  assert.equal(releasePolicy(live).live, true);
  assert.equal(
    releasePolicy({ ...live, VIERO_LAUNCH_APPROVED: "false" }).live,
    false,
  );
  const staging = {
    VIERO_RELEASE_MODE: "staging",
    SHOPWARE_ENVIRONMENT: "staging",
    VIERO_STAGING_WRITES: "true",
    SHOPWARE_EXPECTED_CHANNEL_ID: vieroChannelId,
  };
  assert.equal(releasePolicy(staging).writes, false);
  for (const id of [
    "c9720f90db6b404cac8237a2f3929bb3",
    "98432def39fc4624b33213a56b8c944d",
  ])
    assert.equal(
      releasePolicy({ ...staging, SHOPWARE_EXPECTED_CHANNEL_ID: id }).writes,
      false,
    );
  assert.equal(
    releasePolicy({ ...staging, SHOPWARE_EXPECTED_CHANNEL_ID: "a".repeat(32) })
      .writes,
    true,
  );
});

test("preview blocks direct order, payment and customer writes before any network call", async () => {
  const old = globalThis.fetch;
  const mode = process.env.VIERO_RELEASE_MODE;
  process.env.VIERO_RELEASE_MODE = "preview";
  globalThis.fetch = async () => {
    throw new Error("must not reach network");
  };
  try {
    for (const path of [
      "/checkout/order",
      "/handle-payment",
      "/account/register",
      "/account/address",
    ])
      await assert.rejects(storeRequest(path, z.object({})), {
        message: "CONFIGURATION",
      });
  } finally {
    globalThis.fetch = old;
    if (mode === undefined) delete process.env.VIERO_RELEASE_MODE;
    else process.env.VIERO_RELEASE_MODE = mode;
  }
});

test("shared submissions serialize different workers and retain ambiguous attempts", async () => {
  const old = globalThis.fetch;
  const vars = ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"];
  const saved = vars.map((k) => process.env[k]);
  process.env.UPSTASH_REDIS_REST_URL = "https://redis.example";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test";
  const records = new Map<string, string>();
  globalThis.fetch = async (_url, init) => {
    const [cmd, ...args] = JSON.parse(String(init?.body));
    let result: unknown;
    if (cmd === "SET") {
      result = records.has(args[0]) ? null : "OK";
      if (result === "OK") records.set(args[0], args[1]);
    } else if (cmd === "GET") result = records.get(args[0]) ?? null;
    else {
      const [, , key, pending, confirmed] = args;
      result = records.get(key) === pending ? 1 : 0;
      if (result === 1) {
        if (confirmed) records.set(key, confirmed);
        else records.delete(key);
      }
    }
    return Response.json({ result });
  };
  try {
    let calls = 0;
    const submit = async () => {
      calls++;
      return "order-id";
    };
    const results = await Promise.allSettled([
      durableSubmission("review", submit, () => false),
      durableSubmission("review", submit, () => false),
    ]);
    assert.ok(results.some((r) => r.status === "fulfilled"));
    assert.equal(calls, 1);
    assert.equal(
      await durableSubmission("review", submit, () => false),
      "order-id",
    );
    assert.equal(calls, 1);
    const uncertain = async () => {
      calls++;
      throw Error("timeout");
    };
    await assert.rejects(
      durableSubmission("uncertain", uncertain, () => false),
    );
    await assert.rejects(
      durableSubmission("uncertain", uncertain, () => false),
    );
    assert.equal(calls, 2);
    await assert.rejects(durableSubmission("rejected", uncertain, () => true));
    assert.equal(
      await durableSubmission("rejected", submit, () => false),
      "order-id",
    );
    globalThis.fetch = async () => {
      throw Error("Redis unavailable");
    };
    await assert.rejects(durableSubmission("offline", submit, () => false));
    assert.equal(calls, 4);
  } finally {
    globalThis.fetch = old;
    vars.forEach((key, i) => {
      if (saved[i] === undefined) delete process.env[key];
      else process.env[key] = saved[i];
    });
  }
});

test("legacy recovery keeps tokens on the Viero backend and never forwards POST", async (t) => {
  mockLiveRelease(t);
  const url = liveFixture.SITE_URL + "/account/recover?hash=example";
  const request = (method: string, host = "viero-deutschland.de") =>
    new NextRequest(url, { method, headers: { host } });
  const response = await proxy(request("GET"));
  assert.equal(
    response.headers.get("location"),
    "https://shopware.viero-deutschland.de/account/recover?hash=example",
  );
  assert.equal((await proxy(request("POST"))).headers.get("location"), null);
  assert.equal((await proxy(request("GET", "preview.invalid"))).status, 404);
});
