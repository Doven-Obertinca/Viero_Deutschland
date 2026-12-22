import { test } from "node:test";
import assert from "node:assert/strict";
import { invoiceEligible } from "../lib/shopware/invoice";
import { paymentKind } from "../lib/shopware/payment-methods";
import { paymentAllowed } from "../lib/shopware/payment";
const customer = {
  id: "customer",
  firstName: "Test",
  lastName: "Test",
  email: "test@example.invalid",
  guest: false,
};
const makeOrder = (state: string, transaction: string) => ({
  id: "order",
  orderCustomer: { customerId: "customer" },
  stateMachineState: { technicalName: state },
  amountTotal: 10,
  transactions: [
    {
      id: "tx",
      paymentMethod: { technicalName: "payment_prepayment" },
      amount: { totalPrice: 10 },
      stateMachineState: { technicalName: transaction },
    },
  ],
});
test("invoice history and payment initiation use authenticated Shopware order state", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ orders: { elements: orders } }),
  );
  process.env.SHOPWARE_STORE_API_URL = "https://shop.example/store-api";
  process.env.SHOPWARE_STORE_API_ACCESS_KEY = "test";
  let orders: ReturnType<typeof makeOrder>[] = [];
  assert.equal(await invoiceEligible(null), false);
  assert.equal(await invoiceEligible({ ...customer, guest: true }), false);
  assert.equal(await invoiceEligible(customer), false);
  for (const [state, tx, expected] of [
    ["cancelled", "paid", false],
    ["completed", "open", true],
    ["completed", "failed", true],
    ["completed", "refunded", true],
    ["completed", "paid", true],
  ] as const) {
    orders = [makeOrder(state, tx)];
    assert.equal(await invoiceEligible(customer), expected);
  }
  orders.push(makeOrder("open", "paid"));
  assert.equal(await invoiceEligible(customer), true);
  assert.equal(await invoiceEligible(customer, "order"), false);
  for (const [tx, allowed] of [
    ["open", true],
    ["paid", false],
    ["in_progress", false],
    ["refunded", false],
  ] as const) {
    orders = [makeOrder("open", tx)];
    assert.equal(await paymentAllowed("order", customer), allowed);
  }
  orders = [makeOrder("open", "open")];
  orders[0].transactions[0].paymentMethod.technicalName =
    "payment_invoicepayment";
  assert.equal(await paymentAllowed("order", customer), false);
  orders = [makeOrder("open", "open")];
  orders[0].transactions[0].amount.totalPrice = 11;
  assert.equal(await paymentAllowed("order", customer), false);
  assert.equal(await paymentAllowed("unrelated", customer), false);
});

test("only explicitly configured provider methods are recognized", () => {
  process.env.SHOPWARE_DIRECT_TRANSFER_METHOD_ID = "transfer-id";
  process.env.SHOPWARE_CREDIT_CARD_METHOD_ID = "card-id";
  assert.equal(paymentKind({ id: "transfer-id" }), "transfer");
  assert.equal(paymentKind({ id: "card-id" }), "card");
  assert.equal(paymentKind({ id: "unknown" }), null);
  assert.equal(
    paymentKind({ technicalName: "payment_prepayment" }),
    "prepayment",
  );
  assert.equal(
    paymentKind({ technicalName: "payment_invoicepayment" }),
    "invoice",
  );
  assert.equal(
    paymentKind({ technicalName: "direktueberweisung" }),
    "transfer",
  );
  assert.equal(paymentKind({ technicalName: "payment_debitpayment" }), null);
  assert.equal(paymentKind({}), null);
});

test("configured provider payment can start only for an owned payable order", async (t) => {
  process.env.SHOPWARE_CREDIT_CARD_METHOD_ID = "card-id";
  process.env.SHOPWARE_STORE_API_URL = "https://shop.example/store-api";
  process.env.SHOPWARE_STORE_API_ACCESS_KEY = "test";
  const order = makeOrder("open", "open");
  Object.assign(order.transactions[0].paymentMethod, {
    id: "card-id",
    technicalName: "provider_card",
  });
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ orders: { elements: [order] } }),
  );
  assert.equal(await paymentAllowed("order", customer), true);
  order.transactions[0].stateMachineState.technicalName = "paid";
  assert.equal(await paymentAllowed("order", customer), false);
  order.transactions[0].stateMachineState.technicalName = "open";
  order.orderCustomer.customerId = "another-customer";
  assert.equal(await paymentAllowed("order", customer), false);
});

test("assigned custom direct transfer is payable without a provider ID override", async (t) => {
  process.env.SHOPWARE_STORE_API_URL = "https://shop.example/store-api";
  process.env.SHOPWARE_STORE_API_ACCESS_KEY = "test";
  const order = makeOrder("open", "open");
  order.transactions[0].paymentMethod.technicalName = "direktueberweisung";
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ orders: { elements: [order] } }),
  );
  assert.equal(await paymentAllowed("order", customer), true);
});

test("live checkout excludes unconfigured and inactive methods independently", () => {
  const env = {
    VIERO_RELEASE_MODE: "live",
    VIERO_TRANSFER_RECIPIENT: "mock",
    VIERO_TRANSFER_IBAN: "mock",
  };
  assert.equal(
    paymentKind({ technicalName: "payment_prepayment" }, env),
    "prepayment",
  );
  assert.equal(
    paymentKind({ technicalName: "payment_invoicepayment" }, env),
    null,
  );
  assert.equal(paymentKind({ technicalName: "direktueberweisung" }, env), null);
  assert.equal(
    paymentKind({ technicalName: "payment_prepayment", active: false }, env),
    null,
  );
});

test("production preview filters unconfigured methods just like launch", () => {
  const env = {
    SHOPWARE_ENVIRONMENT: "production",
    VIERO_RELEASE_MODE: "preview",
    VIERO_INVOICE_VERIFIED: "false",
  };
  const method = { technicalName: "payment_prepayment" };
  assert.equal(paymentKind(method, env), null);
  const configured = {
    ...env,
    VIERO_TRANSFER_RECIPIENT: "fixture",
    VIERO_TRANSFER_IBAN: "fixture",
  };
  assert.equal(paymentKind(method, configured), "prepayment");
  for (const technicalName of [
    "payment_invoicepayment",
    "direktueberweisung",
    "payment_debitpayment",
  ])
    assert.equal(paymentKind({ technicalName }, configured), null);
});
