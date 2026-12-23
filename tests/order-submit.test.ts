import { test } from "node:test";
import assert from "node:assert/strict";
import { submitOrderOnce } from "../lib/shopware/order-submit";
import { ShopwareError } from "../lib/shopware/client";
import { paymentNeedsRetry } from "../lib/shopware/payment";
import { invoiceEligible } from "../lib/shopware/invoice";

test("concurrent order clicks share one POST and reuse the confirmed result", async () => {
  let calls = 0;
  const place = async () => {
    calls++;
    return "confirmed-order";
  };
  assert.deepEqual(
    await Promise.all([
      submitOrderOnce("concurrent-review", place),
      submitOrderOnce("concurrent-review", place),
    ]),
    ["confirmed-order", "confirmed-order"],
  );
  assert.equal(
    await submitOrderOnce("concurrent-review", place),
    "confirmed-order",
  );
  assert.equal(calls, 1);
});
test("ambiguous order timeouts are never automatically resubmitted", async () => {
  let calls = 0;
  const place = async () => {
    calls++;
    throw new ShopwareError("TIMEOUT");
  };
  await assert.rejects(submitOrderOnce("ambiguous-review", place));
  await assert.rejects(submitOrderOnce("ambiguous-review", place));
  assert.equal(calls, 1);
});
test("a definitive API rejection can be retried after a new review", async () => {
  await assert.rejects(
    submitOrderOnce("rejected-review", async () => {
      throw new ShopwareError("REJECTED");
    }),
  );
  assert.equal(
    await submitOrderOnce("rejected-review", async () => "new-order"),
    "new-order",
  );
});
test("open bank-transfer and invoice orders do not offer repeated payment initiation", () => {
  assert.equal(paymentNeedsRetry("payment_prepayment", "open"), false);
  assert.equal(paymentNeedsRetry("direktueberweisung", "open"), false);
  assert.equal(paymentNeedsRetry("direktueberweisung", "failed"), true);
  assert.equal(paymentNeedsRetry("payment_invoicepayment", "open"), false);
  assert.equal(paymentNeedsRetry("payment_prepayment", "paid"), false);
  assert.equal(paymentNeedsRetry("payment_prepayment", "failed"), true);
  assert.equal(paymentNeedsRetry("online", "open"), true);
  assert.equal(paymentNeedsRetry("online", "in_progress"), false);
});
test("order history stops if Shopware repeats the same full page", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.SHOPWARE_STORE_API_URL;
  const originalKey = process.env.SHOPWARE_STORE_API_ACCESS_KEY;
  process.env.SHOPWARE_EXPECTED_CHANNEL_ID = "a".repeat(32);
  process.env.SHOPWARE_STORE_API_URL = "https://shop.example/store-api";
  process.env.SHOPWARE_STORE_API_ACCESS_KEY = "test";
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return Response.json({
      orders: {
        elements: Array.from({ length: 50 }, (_, i) => ({
          id: String(i),
          salesChannelId: process.env.SHOPWARE_EXPECTED_CHANNEL_ID,
          orderCustomer: { customerId: "customer" },
          stateMachineState: { technicalName: "cancelled" },
          transactions: [{ stateMachineState: { technicalName: "open" } }],
        })),
      },
    });
  };
  try {
    assert.equal(
      await invoiceEligible({
        id: "customer",
        firstName: "A",
        lastName: "B",
        email: "test@example.invalid",
        guest: false,
        accountType: "private",
        groupId: "23b0a9d6180241ac8bfb1320e8a65381",
      }),
      false,
    );
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.SHOPWARE_STORE_API_URL;
    else process.env.SHOPWARE_STORE_API_URL = originalUrl;
    if (originalKey === undefined)
      delete process.env.SHOPWARE_STORE_API_ACCESS_KEY;
    else process.env.SHOPWARE_STORE_API_ACCESS_KEY = originalKey;
  }
});
