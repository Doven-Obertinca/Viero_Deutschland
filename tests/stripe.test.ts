import { createRequire } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";
import Stripe from "stripe";
import {
  matchesSettlement,
  acceptsCard,
  stripeEnabled,
  cardIntent,
} from "../lib/shopware/stripe";
import {
  checkoutPayments,
  paymentKind,
  stripeMethod,
} from "../lib/shopware/payment-methods";
import { POST } from "../app/api/stripe/webhook/route";
import { transferTemplate } from "../scripts/transfer-template.mjs";
import { prepaymentReference } from "../lib/shopware/confirmation";
import { mockLiveRelease } from "./release-fixture";
const method = "a".repeat(32),
  channel = "b".repeat(32),
  orderId = "c".repeat(32),
  tx = "d".repeat(32),
  transfer = "e".repeat(32);
const env = {
  VIERO_STRIPE_TEST_VERIFIED: "true",
  VIERO_STAGING_WRITES: "true",
  VIERO_LAUNCH_APPROVED: "false",
  VIERO_RELEASE_MODE: "staging",
  SHOPWARE_ENVIRONMENT: "staging",
  SHOPWARE_STORE_API_URL: "https://stage.invalid/store-api",
  SHOPWARE_EXPECTED_CHANNEL_ID: channel,
  SHOPWARE_STORE_API_ACCESS_KEY: "fixture",
  STRIPE_SECRET_KEY: "sk_test_fixture",
  STRIPE_PUBLISHABLE_KEY: "pk_test_fixture",
  STRIPE_WEBHOOK_SECRET: "whsec_fixture",
  SHOPWARE_PAYMENT_CLIENT_ID: "mock",
  SHOPWARE_PAYMENT_CLIENT_SECRET: "mock",
  SHOPWARE_CREDIT_CARD_METHOD_ID: method,
  SHOPWARE_DIRECT_TRANSFER_METHOD_ID: transfer,
  VIERO_DIRECT_TRANSFER_VERIFIED: "true",
  VIERO_INVOICE_VERIFIED: "true",
  VIERO_TRANSFER_IBAN: "mock",
  VIERO_TRANSFER_RECIPIENT: "mock",
  UPSTASH_REDIS_REST_URL: "https://redis.invalid",
  UPSTASH_REDIS_REST_TOKEN: "mock",
};
const methods = [
  { id: "pre", technicalName: "payment_prepayment" },
  { id: "inv", technicalName: "payment_invoicepayment" },
  { id: "debit", technicalName: "payment_debitpayment" },
  { id: transfer, technicalName: "direktueberweisung" },
  { id: method, technicalName: stripeMethod },
];
test("exact checkout order, invoice exclusion and ambiguous assignments", () => {
  assert.deepEqual(
    checkoutPayments(methods, true, env).map((m) => m.name),
    ["Karte", "Direkte Banküberweisung", "Rechnung", "Vorkasse"],
  );
  assert.deepEqual(
    checkoutPayments([...methods, methods[4]], false, env).map((m) => m.name),
    ["Direkte Banküberweisung", "Vorkasse"],
  );
  for (const patch of [
    { STRIPE_WEBHOOK_SECRET: "" },
    { STRIPE_SECRET_KEY: "forbidden" },
    { VIERO_STRIPE_TEST_VERIFIED: "false" },
    { SHOPWARE_ENVIRONMENT: "production" },
  ])
    assert.equal(paymentKind(methods[4], { ...env, ...patch }), null);
});
test("production cannot reach the sandbox webhook or create an intent", async (t) => {
  mockLiveRelease(t);
  assert.equal(stripeEnabled(), false);
  const network = t.mock.method(globalThis, "fetch", async () => {
    throw Error();
  });
  assert.equal(
    (await POST(new Request("https://example.invalid"))).status,
    404,
  );
  await assert.rejects(
    cardIntent(
      orderId,
      {} as Parameters<typeof cardIntent>[1],
      "pm_example",
      false,
      10,
    ),
  );
  assert.equal(network.mock.callCount(), 0);
});
test("test webhook rejects forged, stale and altered bodies and ignores failed events", async (t) => {
  const old = { ...process.env };
  t.after(() => {
    process.env = old;
  });
  Object.assign(process.env, env);
  assert.equal(stripeEnabled(), true);
  const stripe = new Stripe(env.STRIPE_SECRET_KEY);
  const payload = JSON.stringify({
    type: "payment_intent.payment_failed",
    livemode: false,
    data: { object: {} },
  });
  const sign = (timestamp?: number) =>
    stripe.webhooks.generateTestHeaderString({
      payload,
      secret: env.STRIPE_WEBHOOK_SECRET,
      timestamp,
    });
  const send = async (signature: string, body = payload) =>
    (
      await POST(
        new Request("https://stage.invalid/api/stripe/webhook", {
          method: "POST",
          headers: { "stripe-signature": signature },
          body,
        }),
      )
    ).status;
  assert.equal(await send("invalid"), 400);
  assert.equal(await send(sign(1)), 400);
  assert.equal(await send(sign(), payload + " "), 400);
  assert.equal(await send(sign()), 204);
});
test("only owner-bound cards are reusable and wallets never qualify", () => {
  const pm = {
    type: "card",
    card: { wallet: null },
    customer: "cus_1",
    livemode: false,
  } as Stripe.PaymentMethod;
  assert.ok(acceptsCard(pm, "cus_1"));
  assert.ok(!acceptsCard(pm, "cus_2"));
  assert.ok(!acceptsCard(pm));
  assert.ok(!acceptsCard({ ...pm, livemode: true }, "cus_1"));
  assert.ok(
    !acceptsCard(
      { ...pm, card: { wallet: {} } as Stripe.PaymentMethod.Card },
      "cus_1",
    ),
  );
});
test("only a matching successful full EUR payment can settle its Shopware transaction", () => {
  const intent = {
    status: "succeeded",
    payment_method_types: ["card"] as string[],
    livemode: false,
    currency: "eur",
    amount: 1234,
    amount_received: 1234,
    metadata: { channel, order: orderId, transaction: tx, method },
  } as const;
  const order = {
    id: orderId,
    amountTotal: 12.34,
    salesChannelId: channel,
    currency: { isoCode: "EUR" },
    stateMachineState: { technicalName: "open" },
    transactions: [
      {
        id: tx,
        paymentMethodId: method,
        amount: { totalPrice: 12.34 },
        stateMachineState: { technicalName: "open" },
      },
    ],
  };
  assert.ok(matchesSettlement(intent, order, channel, method));
  for (const status of [
    "canceled",
    "requires_payment_method",
    "processing",
    "requires_action",
  ] as const)
    assert.ok(
      !matchesSettlement({ ...intent, status }, order, channel, method),
    );
  for (const patch of [
    { amount_received: 1233 },
    { livemode: true },
    { currency: "usd" },
  ])
    assert.ok(
      !matchesSettlement({ ...intent, ...patch }, order, channel, method),
    );
  for (const patch of [
    { id: tx },
    { salesChannelId: "other" },
    { transactions: [] },
    { amountTotal: 22 },
    { stateMachineState: { technicalName: "cancelled" } },
  ])
    assert.ok(
      !matchesSettlement(intent, { ...order, ...patch }, channel, method),
    );
});
test("offline references and template conversion agree without changing Vorkasse", (t) => {
  const old = { ...process.env };
  t.after(() => {
    process.env = old;
  });
  Object.assign(process.env, env);
  const reference = (paymentMethod: (typeof methods)[number], state = "open") =>
    prepaymentReference({
      orderNumber: "123",
      amountTotal: 10,
      currency: { isoCode: "EUR" },
      stateMachineState: { technicalName: "open" },
      transactions: [
        {
          paymentMethod,
          amount: { totalPrice: 10 },
          stateMachineState: { technicalName: state },
        },
      ],
    } as Parameters<typeof prepaymentReference>[0]);
  assert.equal(reference(methods[0]), "VIERO 123");
  assert.equal(reference(methods[3]), "123");
  assert.equal(reference(methods[3], "paid"), null);
  assert.equal(reference(methods[1]), null);
  const body =
    "{% if transaction.paymentMethod.technicalName == 'payment_prepayment' %}VIERO {{ order.orderNumber }}{% endif %}";
  for (const source of [body, "<p>" + body + "</p>"]) {
    const out = transferTemplate(source);
    assert.match(out, /direktueberweisung/);
    assert.match(out, /VIERO \{% endif %\}\{\{ order.orderNumber/);
    assert.throws(() => transferTemplate(out));
  }
});

test("Stripe SDK fixture binds one EUR intent to an owned transaction, saves only on consent and settles once", async (t) => {
  const old = { ...process.env };
  t.after(() => {
    process.env = old;
  });
  Object.assign(process.env, env, {
    SHOPWARE_STAGING_GUEST_GROUP_ID: "1".repeat(32),
  });
  const token = "s".repeat(32);
  t.mock.method(createRequire(import.meta.url)("next/headers"), "cookies", async () => ({
    get: (name: string) =>
      name === "viero-context" ? { value: token } : undefined,
  }));
  const buyer = {
    id: "buyer",
    guest: false,
    active: true,
    accountType: "private",
    groupId: "1".repeat(32),
    email: "user@example.invalid",
    firstName: "Test",
    lastName: "Test",
  };
  const paymentMethod = { technicalName: stripeMethod, id: method };
  const transaction = {
    id: tx,
    paymentMethod,
    paymentMethodId: method,
    amount: { totalPrice: 12.34 },
    stateMachineState: { technicalName: "open" },
  };
  const order = {
    id: orderId,
    salesChannelId: channel,
    orderCustomer: { customerId: buyer.id },
    amountTotal: 12.34,
    currency: { isoCode: "EUR" },
    transactions: [transaction],
    stateMachineState: { technicalName: "open" },
  };
  const redis = new Map<string, string>();
  let created = 0,
    settled = 0,
    paid = false;
  const pm = {
    id: "pm_fixture",
    customer: null as null | string,
    type: "card",
    livemode: false,
    card: { wallet: null, last4: "4242", brand: "visa" },
  };
  t.mock.method(
    globalThis,
    "fetch",
    async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(
        input instanceof Request ? input.url : input.toString(),
      );
      const route = url.pathname;
      const json = Response.json.bind(Response);
      if (url.hostname === "redis.invalid") {
        const args = JSON.parse(String(init.body));
        if (args[0] === "GET")
          return json({ result: redis.get(args[1]) ?? null });
        if (args[0] === "SET") {
          if (redis.has(args[1])) return json({ result: null });
          redis.set(args[1], args[2]);
          return json({ result: "OK" });
        }
        assert.equal(args[0], "EVAL");
        assert.equal(redis.get(args[3]), args[4]);
        redis.set(args[3], args[5]);
        return json({ result: 1 });
      }
      if (route === "/store-api/account/customer")
        return json(buyer);
      if (route === "/store-api/order")
        return json({ orders: { elements: [order] } });
      if (route === "/api/oauth/token")
        return json({ access_token: "fixture" });
      if (route === "/api/search/order") return json({ data: [order] });
      if (route === "/api/_action/order_transaction/" + tx + "/state/paid") {
        settled++;
        transaction.stateMachineState.technicalName = "paid";
        return json({});
      }
      assert.equal(url.hostname, "api.stripe.com");
      if (route === "/v1/payment_methods/pm_fixture") return json(pm);
      if (route === "/v1/payment_methods") return json({ data: [pm] });
      if (route === "/v1/customers") return json({ id: "cus_fixture" });
      if (route === "/v1/payment_intents") {
        const data = new URLSearchParams(String(init.body));
        assert.equal(data.get("amount"), "1234");
        assert.equal(data.get("currency"), "eur");
        assert.equal(data.get("customer"), "cus_fixture");
        assert.equal(data.get("setup_future_usage"), "on_session");
        assert.equal(data.get("allowed_payment_method_types[0]"), "card");
        created++;
        return json({ id: "pi_fixture" });
      }
      assert.equal(route, "/v1/payment_intents/pi_fixture");
      return json({
        id: "pi_fixture",
        payment_method_types: ["card"],
        livemode: false,
        amount: 1234,
        currency: "eur",
        status: paid ? "succeeded" : "requires_payment_method",
        client_secret: "fixture",
        customer: "cus_fixture",
        setup_future_usage: "on_session",
        metadata: { order: orderId, channel, method, transaction: tx },
        amount_received: paid ? 1234 : 0,
        latest_charge: {
          amount_captured: 1234,
          currency: "eur",
          payment_intent: "pi_fixture",
          livemode: false,
          captured: paid,
          paid,
          refunded: false,
          amount_refunded: 0,
          disputed: false,
          payment_method_details: { type: "card", card: { wallet: null } },
        },
      });
    },
  );
  await assert.rejects(
    cardIntent(orderId, { ...buyer, guest: true }, pm.id, true, 12.34),
  );
  await assert.rejects(cardIntent(orderId, buyer, pm.id, true, 9));
  for (let n = 0; n < 2; n++)
    assert.equal(
      await cardIntent(orderId, buyer, pm.id, true, 12.34),
      "fixture",
    );
  assert.equal(created, 1);
  const payload = JSON.stringify({
    type: "payment_intent.succeeded",
    livemode: false,
    data: { object: { id: "pi_fixture", metadata: { channel } } },
  });
  const signature = new Stripe(
    env.STRIPE_SECRET_KEY,
  ).webhooks.generateTestHeaderString({
    payload,
    secret: env.STRIPE_WEBHOOK_SECRET,
  });
  const deliver = () =>
    POST(
      new Request("https://stage.invalid/api/stripe/webhook", {
        method: "POST",
        headers: { "stripe-signature": signature },
        body: payload,
      }),
    );
  assert.equal((await deliver()).status, 503);
  assert.equal(settled, 0);
  paid = true;
  assert.equal((await deliver()).status, 204);
  assert.equal((await deliver()).status, 204);
  assert.equal(settled, 1);
  pm.customer = "cus_fixture";
  const { cardOptions } = await import("../lib/shopware/stripe");
  assert.equal((await cardOptions(buyer))?.cards[0].id, pm.id);
  assert.deepEqual((await cardOptions({ ...buyer, id: "other" }))?.cards, []);
  await assert.rejects(cardIntent(orderId, buyer, pm.id, true, 12.34));
  assert.equal(created, 1);
});
