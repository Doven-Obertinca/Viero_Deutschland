import { test } from "node:test";
import assert from "node:assert/strict";
import { inspectStaging } from "../scripts/staging-preflight.mjs";

const env = {
  SHOPWARE_STORE_API_URL: "https://stage.invalid/store-api",
  SHOPWARE_STORE_API_ACCESS_KEY: "fixture",
  SHOPWARE_EXPECTED_CHANNEL_ID: "a".repeat(32),
  SHOPWARE_STAGING_GUEST_GROUP_ID: "b".repeat(32),
  SHOPWARE_ENVIRONMENT: "staging",
  VIERO_RELEASE_MODE: "preview",
  VIERO_LAUNCH_APPROVED: "false",
  VIERO_STAGING_WRITES: "false",
  VIERO_INVOICE_VERIFIED: "false",
};
const context = {
  token: "anonymous",
  salesChannel: { active: true, id: env.SHOPWARE_EXPECTED_CHANNEL_ID },
  currentCustomerGroup: {
    id: env.SHOPWARE_STAGING_GUEST_GROUP_ID,
    displayGross: true,
  },
  context: { taxState: "gross" },
  currency: { isoCode: "EUR" },
  shippingLocation: { country: { iso: "DE" } },
  paymentMethod: { id: "prepay" },
};
const method = {
  id: "prepay",
  technicalName: "payment_prepayment",
  active: true,
};
test("preflight rejects production targets and unsafe flags before connecting", async () => {
  let requests = 0;
  for (const change of [
    {
      SHOPWARE_STORE_API_URL:
        "https://SHOPWARE.viero-deutschland.de./store-api",
    },
    { SHOPWARE_EXPECTED_CHANNEL_ID: "01907421f12572c39efe08062d1036d5" },
    { VIERO_LAUNCH_APPROVED: "true" },
    { VIERO_STAGING_WRITES: "true" },
    { VIERO_INVOICE_VERIFIED: "true" },
    { SHOPWARE_DIRECT_TRANSFER_METHOD_ID: "configured" },
    { SHOPWARE_CREDIT_CARD_METHOD_ID: "configured" },
    { VIERO_REGISTRATION_SANDBOX: "true" },
  ])
    await assert.rejects(
      inspectStaging({ ...env, ...change }, async () => {
        requests++;
        return Response.json({});
      }),
      /unsafe/,
    );
  assert.equal(requests, 0);
});
test("preflight stops on unexpected guest identity, channel or tax state", async () => {
  for (const patch of [
    { customer: { id: "real" } },
    { salesChannel: { active: true, id: "wrong" } },
    { taxState: "net" },
  ]) {
    let calls = 0;
    await assert.rejects(
      inspectStaging(env, async () => {
        calls++;
        return Response.json({ ...context, ...patch });
      }),
      /unexpected context/,
    );
    assert.equal(calls, 1);
  }
});
test("preflight only reads anonymous context and Vorkasse availability", async () => {
  const run = (elements: unknown[]) =>
    inspectStaging(env, async (input, init) => {
      assert.equal(init?.redirect, "error");
      if (String(input).endsWith("/context")) {
        assert.equal(init?.method ?? "GET", "GET");
        return Response.json(context);
      }
      assert.equal(
        String(input),
        env.SHOPWARE_STORE_API_URL + "/payment-method?onlyAvailable=1",
      );
      assert.equal(
        new Headers(init?.headers).get("sw-context-token"),
        context.token,
      );
      assert.equal(init?.method, "POST");
      return Response.json({ elements });
    });
  await run([method]);
  for (const rows of [
    [],
    [{ ...method, active: false }],
    [{ ...method, id: "other" }],
    [method, { technicalName: "payment_invoicepayment", active: true }],
  ])
    await assert.rejects(run(rows), /Vorkasse/);
});
