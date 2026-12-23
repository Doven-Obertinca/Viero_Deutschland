import { test } from "node:test";
import assert from "node:assert/strict";
import { accountOrderSchema, orderState } from "../lib/shopware/account-orders";

test("order history retains purchased variants, tax, payment and separate deliveries", () => {
  const order = accountOrderSchema.parse({
    id: "order-1",
    orderNumber: "10009",
    orderDateTime: "2026-11-30T12:00:00Z",
    amountTotal: 119,
    amountNet: 100,
    currency: { isoCode: "EUR" },
    price: { taxStatus: "gross", calculatedTaxes: [{ tax: 19, taxRate: 19 }] },
    lineItems: [
      {
        id: "item-1",
        label: "Wall finish",
        quantity: 2,
        unitPrice: 59.5,
        totalPrice: 119,
        payload: {
          productNumber: "VI-001",
          options: [{ group: "Farbton", option: "Sabbia" }],
          privateField: "omitted",
        },
      },
    ],
    transactions: [
      {
        stateMachineState: { technicalName: "paid" },
        paymentMethod: { name: "Rechnung" },
      },
    ],
    deliveries: [
      {
        id: "delivery-1",
        stateMachineState: { technicalName: "shipped_partially" },
        trackingCodes: ["TRACK123"],
      },
    ],
  });
  assert.equal(order.lineItems?.[0].payload?.options?.[0].option, "Sabbia");
  assert.equal(order.lineItems?.[0].quantity, 2);
  assert.equal(order.price?.calculatedTaxes?.[0].tax, 19);
  assert.equal(
    orderState(order.transactions?.[0].stateMachineState),
    "Bezahlt",
  );
  assert.equal(
    orderState(order.deliveries?.[0].stateMachineState),
    "Teilweise versendet",
  );
  assert.deepEqual(order.deliveries?.[0].trackingCodes, ["TRACK123"]);
  assert.ok(!("privateField" in order.lineItems![0].payload!));
});
test("missing optional order associations remain unknown rather than indicating success", () => {
  const order = accountOrderSchema.parse({
    id: "order-2",
    orderNumber: "10010",
    orderDateTime: "2026-11-30",
    amountTotal: 0,
    lineItems: null,
    deliveries: null,
    transactions: null,
  });
  assert.equal(
    orderState(order.transactions?.[0]?.stateMachineState),
    "Noch nicht verfügbar",
  );
  assert.equal(
    orderState({ technicalName: "custom_status", name: "Sonderfreigabe" }),
    "Sonderfreigabe",
  );
});

test("order channel must be present and match the configured storefront", async (t) => {
  const { matchesOrderChannel } = await import("../lib/shopware/order-channel");
  const previous = process.env.SHOPWARE_EXPECTED_CHANNEL_ID;
  t.after(() => {
    if (previous === undefined) delete process.env.SHOPWARE_EXPECTED_CHANNEL_ID;
    else process.env.SHOPWARE_EXPECTED_CHANNEL_ID = previous;
  });
  const salesChannelId = "a".repeat(32);
  delete process.env.SHOPWARE_EXPECTED_CHANNEL_ID;
  assert.equal(matchesOrderChannel({}), false);
  process.env.SHOPWARE_EXPECTED_CHANNEL_ID = salesChannelId;
  assert.equal(matchesOrderChannel({}), false);
  assert.equal(matchesOrderChannel({ salesChannelId: "b".repeat(32) }), false);
  assert.equal(matchesOrderChannel({ salesChannelId }), true);
});
