import { createRequire } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";
import { businessGroupId, canPurchase } from "../lib/shopware/account";
import { createReviewedOrder, initiatePayment } from "../lib/shopware/purchase";
import { vieroChannelId } from "../lib/release";
import { mockLiveRelease, liveFixture } from "./release-fixture";

test("one reviewed order, owned prepayment and authoritative paid state", async (t) => {
  mockLiveRelease(t);
  const token = "s".repeat(32);
  t.mock.method(createRequire(import.meta.url)("next/headers"), "cookies", async () => ({
    get: (name: string) =>
      name === "viero-context" ? { value: token } : undefined,
  }));
  const id = "a".repeat(32),
    key = "b".repeat(64);
  const customer = {
    id: "customer",
    guest: false,
    accountType: "business",
    groupId: businessGroupId,
    email: "a@example.invalid",
    firstName: "A",
    lastName: "B",
  };
  assert.equal(canPurchase({ ...customer, groupId: undefined }), false);
  let orders = 0,
    payments = 0,
    state = "open";
  t.mock.method(
    globalThis,
    "fetch",
    async (input: string | URL, init: RequestInit) => {
      assert.equal(init.redirect, "error");
      const path = new URL(input).pathname;
      if (path === "/") {
        const [cmd] = JSON.parse(String(init.body));
        return Response.json({ result: cmd === "SET" ? "OK" : 1 });
      }
      if (path === "/store-api/context")
        return Response.json({
          salesChannel: { id: vieroChannelId },
          currency: { isoCode: "EUR" },
          customer: customer,
          paymentMethod: { id: "prepay" },
          currentCustomerGroup: { id: businessGroupId, displayGross: false },
          taxState: "net",
        });
      if (path === "/store-api/checkout/order") {
        orders++;
        return Response.json({ id });
      }
      if (path === "/store-api/account/customer")
        return Response.json(customer);
      if (path === "/store-api/order")
        return Response.json({
          orders: {
            elements: [
              {
                id,
                salesChannelId: process.env.SHOPWARE_EXPECTED_CHANNEL_ID,
                orderCustomer: { customerId: customer.id },
                amountTotal: 42,
                stateMachineState: { technicalName: "open" },
                transactions: [
                  {
                    id: "tx",
                    amount: { totalPrice: 42 },
                    paymentMethod: {
                      id: "prepay",
                      technicalName: "payment_prepayment",
                    },
                    stateMachineState: { technicalName: state },
                  },
                ],
              },
            ],
          },
        });
      assert.equal(path, "/store-api/handle-payment");
      const finishUrl = liveFixture.SITE_URL + "/kasse/bestellung?id=" + id;
      assert.deepEqual(JSON.parse(String(init.body)), {
        orderId: id,
        finishUrl,
        errorUrl: finishUrl + "&fehler=1",
      });
      payments++;
      return Response.json({ redirectURL: finishUrl });
    },
  );
  await assert.rejects(
    createReviewedOrder("d".repeat(64), "swapped"),
    /CONFIGURATION/,
  );
  assert.equal(orders, 0);
  const result = await Promise.all([
    createReviewedOrder(key, "prepay"),
    createReviewedOrder(key, "prepay"),
  ]);
  assert.deepEqual(result, [id, id]);
  assert.equal(orders, 1);
  await assert.rejects(initiatePayment(id, { ...customer, id: "other" }));
  assert.equal(
    await initiatePayment(id, customer),
    liveFixture.SITE_URL + "/kasse/bestellung?id=" + id,
  );
  state = "paid";
  await assert.rejects(initiatePayment(id, customer));
  assert.equal(payments, 1);
});

test("variant swatches include later pages for the same parent", async (t) => {
  mockLiveRelease(t);
  const { getVariants } = await import("../lib/shopware/products");
  t.mock.method(
    globalThis,
    "fetch",
    async (_input: unknown, init: RequestInit) => {
      const { page, filter } = JSON.parse(String(init.body));
      assert.deepEqual(filter, [
        { type: "equals", field: "parentId", value: "parent" },
      ]);
      return Response.json({
        total: 101,
        elements: Array.from({ length: page === 1 ? 100 : 1 }, (_, i) => ({
          id: String((page - 1) * 100 + i),
          productNumber: "sku" + i,
        })),
      });
    },
  );
  const result = await getVariants("parent");
  assert.equal(result.elements[100].id, "100");
});
