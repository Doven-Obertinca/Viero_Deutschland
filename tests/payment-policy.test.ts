import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { invoiceEligible } from "../lib/shopware/invoice";
import { paymentKind } from "../lib/shopware/payment-methods";
import { paymentAllowed } from "../lib/shopware/payment";
import { SESSION_COOKIE } from "../lib/shopware/session";
const load = createRequire(import.meta.url);
const customer = {
  id: "customer",
  firstName: "Test",
  lastName: "Test",
  email: "test@example.invalid",
  guest: false,
  accountType: "private",
  groupId: "23b0a9d6180241ac8bfb1320e8a65381",
};
const makeOrder = (state: string, transaction: string) => ({
  id: "order",
  salesChannelId: process.env.SHOPWARE_EXPECTED_CHANNEL_ID,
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
  const token = "s".repeat(32);
  t.mock.method(load("next/headers"), "cookies", async () => ({
    get: (name: string) =>
      name === SESSION_COOKIE ? { value: token } : undefined,
  }));
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const route = new URL(url).pathname.replace("/store-api", "");
    if (route === "/account/customer") return Response.json(customer);
    assert.equal(new Headers(init.headers).get("sw-context-token"), token);
    return Response.json({ orders: { elements: orders } });
  });
  process.env.SHOPWARE_EXPECTED_CHANNEL_ID = "a".repeat(32);
  process.env.SHOPWARE_STORE_API_URL = "https://shop.example/store-api";
  process.env.SHOPWARE_STORE_API_ACCESS_KEY = "test";
  process.env.VIERO_TRANSFER_RECIPIENT = "fixture";
  process.env.VIERO_TRANSFER_IBAN = "fixture";
  process.env.VIERO_INVOICE_VERIFIED = "true";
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

test("IDs alone cannot relabel a debit or an unknown provider as a card", () => {
  const id = "a".repeat(32);
  const env = { SHOPWARE_CREDIT_CARD_METHOD_ID: id };
  for (const technicalName of [
    undefined,
    "payment_debitpayment",
    "provider_card",
    "viero_stripe_card",
  ])
    assert.equal(paymentKind({ id, technicalName }, env), null);
});
test("custom transfer needs verified bank instructions and matching technical ID", async (t) => {
  const id = "b".repeat(32);
  const method = { technicalName: "direktueberweisung", id };
  const env = {
    SHOPWARE_DIRECT_TRANSFER_METHOD_ID: id,
    VIERO_DIRECT_TRANSFER_VERIFIED: "true",
    VIERO_TRANSFER_IBAN: "test",
    VIERO_TRANSFER_RECIPIENT: "test",
  };
  assert.equal(paymentKind(method, {}), null);
  assert.equal(paymentKind(method, { ...env, VIERO_TRANSFER_IBAN: "" }), null);
  assert.equal(paymentKind({ ...method, id: "other" }, env), null);
  assert.equal(paymentKind(method, env), "transfer");
  Object.assign(process.env, env);
  const token = "s".repeat(32);
  t.mock.method(load("next/headers"), "cookies", async () => ({
    get: (name: string) =>
      name === SESSION_COOKIE ? { value: token } : undefined,
  }));
  const order = makeOrder("open", "open");
  Object.assign(order.transactions[0].paymentMethod, method);
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const route = new URL(url).pathname.replace("/store-api", "");
    if (route === "/account/customer") return Response.json(customer);
    assert.equal(new Headers(init.headers).get("sw-context-token"), token);
    return Response.json({ orders: { elements: [order] } });
  });
  assert.equal(await paymentAllowed("order", customer), true);
  order.salesChannelId = "b".repeat(32);
  assert.equal(await paymentAllowed("order", customer), false);
  assert.equal(await invoiceEligible(customer), false);
  order.salesChannelId = process.env.SHOPWARE_EXPECTED_CHANNEL_ID;
  order.orderCustomer.customerId = "other";
  assert.equal(await paymentAllowed("order", customer), false);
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

test("later purchases cannot retroactively qualify a first order for invoice", async (t) => {
  process.env.SHOPWARE_EXPECTED_CHANNEL_ID = "a".repeat(32);
  process.env.SHOPWARE_STORE_API_URL = "https://shop.example/store-api";
  process.env.SHOPWARE_STORE_API_ACCESS_KEY = "fixture";
  const order = { ...makeOrder("open", "open"), createdAt: "2026-02-01" };
  const other = { ...order, id: "other", createdAt: "2026-03-01" };
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ orders: { elements: [other, order] } }),
  );
  assert.equal(await invoiceEligible(customer, order.id), false);
  other.createdAt = "2026-01-01";
  assert.equal(await invoiceEligible(customer, order.id), true);
  assert.equal(await invoiceEligible({ ...customer, active: false }), false);
});
