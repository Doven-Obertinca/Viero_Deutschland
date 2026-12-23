import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mockLiveRelease, liveFixture } from "./release-fixture";
import {
  getCustomer,
  getCheckoutCustomer,
  canCheckout,
  businessGroupId,
  hasBusinessPrivileges,
} from "../lib/shopware/account";
// Outside the Next bundler, next/navigation would load client-only React contexts.
const load = createRequire(import.meta.url);
const navigation = load.resolve("next/navigation");
const redirectsModule = load.resolve("next/dist/client/components/redirect");
load(redirectsModule);
load.cache[navigation] = load.cache[redirectsModule];
const { startGuest, saveCheckout } = load(
  "../app/kasse/settings",
) as typeof import("../app/kasse/settings");
const { order, pay } = load(
  "../app/warenkorb/actions",
) as typeof import("../app/warenkorb/actions");
const { signIn } = load(
  "../app/konto/actions",
) as typeof import("../app/konto/actions");
delete load.cache[navigation];
import {
  confirmedOrder,
  prepaymentReference,
} from "../lib/shopware/confirmation";
import { SESSION_COOKIE } from "../lib/shopware/session";
import { reviewCookie } from "../lib/shopware/checkout-review";
import { paymentNeedsRetry } from "../lib/shopware/payment";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}
async function redirects(call: Promise<unknown>, target: string) {
  await assert.rejects(
    call,
    (e: Error & { digest?: string }) =>
      !!e.digest?.includes(";" + target + ";"),
  );
}
test("preview rejects guest creation, orders and payments before network access", async (t) => {
  const network = t.mock.method(globalThis, "fetch", async () => {
    throw Error("unexpected network");
  });
  assert.match(await startGuest("", new FormData()), /Testmodus/);
  await redirects(order(new FormData()), "/kasse");
  await redirects(pay(new FormData()), "/kasse");
  assert.equal(network.mock.callCount(), 0);
});
for (const [index, profile] of [
  "guest",
  "B2C",
  "pending B2B",
  "legacy B2B",
  "approved B2B",
  "legacy B2B omitted",
  "B2C transfer",
  "B2C invoice",
].entries()) {
  test(
    profile +
      " through address, delivery, review, payment and owned confirmation",
    async (t) => {
      const transfer = profile === "B2C transfer",
        invoice = profile === "B2C invoice";
      const paymentId = transfer ? "e".repeat(32) : "pay";
      const guest = profile === "guest";
      const approved = profile === "approved B2B";
      const legacy = profile === "legacy B2B";
      mockLiveRelease(t);
      const oldEnv = { ...process.env };
      t.after(() => {
        for (const key of [
          "VIERO_DIRECT_TRANSFER_VERIFIED",
          "SHOPWARE_DIRECT_TRANSFER_METHOD_ID",
          "VIERO_INVOICE_VERIFIED",
        ]) {
          if (oldEnv[key] === undefined) delete process.env[key];
          else process.env[key] = oldEnv[key];
        }
      });
      if (transfer)
        Object.assign(process.env, {
          VIERO_DIRECT_TRANSFER_VERIFIED: "true",
          SHOPWARE_DIRECT_TRANSFER_METHOD_ID: paymentId,
        });
      if (invoice) process.env.VIERO_INVOICE_VERIFIED = "true";

      const oldToken = "x".repeat(32),
        token = String(index + 1).repeat(32),
        id = (index + 10).toString(16).padStart(32, "0");
      const values = new Map([[SESSION_COOKIE, oldToken]]);
      t.mock.method(load("next/headers"), "cookies", async () => ({
        get: (k: string) => ({ value: values.get(k) }),
        delete: (k: string) => values.delete(k),
        set: (k: string, v: string) => values.set(k, v),
      }));
      t.mock.method(load("next/cache"), "revalidatePath", () => {});
      const groupId = "23b0a9d6180241ac8bfb1320e8a65381";
      const customer = {
        id: profile,
        guest,
        active: true,
        accountType: profile.includes("B2B") ? "business" : "private",
        groupId: approved ? businessGroupId : groupId,
        requestedGroupId:
          profile === "pending B2B"
            ? businessGroupId
            : legacy
              ? null
              : undefined,
        email: "test@example.invalid",
        firstName: "Test",
        lastName: "Gast",
        defaultBillingAddressId: "billing",
        defaultShippingAddressId: "shipping",
      };
      const address = {
        firstName: "Test",
        lastName: "Gast",
        street: "Test 1",
        zipcode: "10115",
        city: "Berlin",
      };
      const paymentMethod = {
          name: transfer
            ? "Direktüberweisung"
            : invoice
              ? "Rechnung"
              : "Vorkasse",
          id: paymentId,
          technicalName: transfer
            ? "direktueberweisung"
            : invoice
              ? "payment_invoicepayment"
              : "payment_prepayment",
        },
        shippingMethod = { name: "DHL", id: "ship" };
      const price = {
        netPrice: 153.01,
        totalPrice: 169.46,
        taxStatus: approved ? "net" : "gross",
        calculatedTaxes: [
          { tax: 9.09, taxRate: 19 },
          { tax: 7.36, taxRate: 7 },
        ],
      };
      const item = {
        id: "item",
        label: "Finish",
        quantity: 1,
        type: "product",
        price: { totalPrice: 155.46 },
      };
      let orders = 0,
        payments = 0,
        registered = !guest,
        state = "open",
        gross = !guest && !approved;
      t.mock.method(
        globalThis,
        "fetch",
        async (url: string, init: RequestInit) => {
          const route = new URL(url).pathname.replace("/store-api", "");
          const body = JSON.parse(String(init.body || "{}"));
          const session = new Headers(init.headers).get("sw-context-token");
          const authenticated = session === token && registered;
          const response = Response.json.bind(Response);
          switch (route) {
            case "/":
              return response({ result: body[0] === "SET" ? "OK" : 1 });
            case "/account/login":
              assert.equal(session, oldToken);
              return response({}, { headers: { "sw-context-token": token } });
            case "/context":
              if (init.method === "PATCH")
                return response({ contextToken: token });
              return response({
                salesChannel: {
                  id: liveFixture.SHOPWARE_EXPECTED_CHANNEL_ID,
                  customerGroupId: groupId,
                },
                currentCustomerGroup: {
                  id: customer.groupId,
                  name: approved ? "Business" : "Shopkunden",
                  displayGross: gross,
                },
                context: { taxState: approved ? "net" : "gross" },
                customer: authenticated ? customer : null,
                currency: { isoCode: "EUR" },
                paymentMethod,
                shippingMethod,
              });
            case "/checkout/cart":
              assert.ok(session === oldToken || authenticated);
              return response({
                token: session,
                lineItems: orders ? [] : [item],
                price,
                deliveries: [{ shippingCosts: { totalPrice: 14 } }],
              });
            case "/account/customer":
              return authenticated
                ? response(customer)
                : new Response(null, { status: 401 });
            case "/account/register":
              assert.equal(session, oldToken);
              assert.equal(body.guest, true);
              assert.equal(body.accountType, "private");
              for (const key of [
                "password",
                "company",
                "vatIds",
                "requestedGroupId",
                "groupId",
              ])
                assert.ok(!(key in body));
              assert.equal(body.shippingAddress.street, "Test 2");
              registered = true;
              return response(customer, {
                headers: { "sw-context-token": token },
              });
            case "/payment-method":
              return response({ elements: [paymentMethod] });
            case "/shipping-method":
              return response({ elements: [shippingMethod] });
            case "/country":
              return response({ elements: [] });
            case "/account/list-address":
              return response({
                elements: [
                  { ...address, id: "billing" },
                  { ...address, id: "shipping", street: "Test 2" },
                ],
              });
            case "/checkout/order":
              assert.ok(authenticated);
              orders++;
              return response({ id });
            case "/order":
              if (invoice && !body.ids)
                return response({
                  orders: {
                    elements: [
                      ...(orders
                        ? [
                            {
                              id,
                              createdAt: "2026-03-01",
                              salesChannelId: process.env.SHOPWARE_EXPECTED_CHANNEL_ID,
                              orderCustomer: { customerId: customer.id },
                              stateMachineState: { technicalName: "open" },
                            },
                          ]
                        : []),
                      {
                        id: "earlier",
                        createdAt: "2026-02-01",
                        salesChannelId: process.env.SHOPWARE_EXPECTED_CHANNEL_ID,
                        orderCustomer: { customerId: customer.id },
                        stateMachineState: { technicalName: "completed" },
                      },
                    ],
                  },
                });
              return response({
                orders: {
                  elements: [
                    {
                      id,
                      orderNumber: "fixture",
                      orderDateTime: "2026-01-01",
                      salesChannelId: process.env.SHOPWARE_EXPECTED_CHANNEL_ID,
                      orderCustomer: {},
                      amountTotal: 169.46,
                      currency: { isoCode: "EUR" },
                      stateMachineState: { technicalName: "open" },
                      billingAddress: address,
                      deliveries: [
                        {
                          id: "delivery",
                          shippingOrderAddress: address,
                          shippingMethod,
                        },
                      ],
                      lineItems: [
                        { ...item, unitPrice: 155.46, totalPrice: 155.46 },
                      ],
                      price,
                      transactions: [
                        {
                          id: "tx",
                          amount: { totalPrice: 169.46 },
                          stateMachineState: { technicalName: state },
                          paymentMethod,
                        },
                      ],
                    },
                  ],
                },
              });
            case "/handle-payment":
              assert.ok(authenticated);
              assert.equal(
                body.finishUrl,
                liveFixture.SITE_URL + "/kasse/bestellung?id=" + id,
              );
              payments++;
              return response({ redirectURL: null });
            default:
              throw Error(route);
          }
        },
      );
      if (guest) {
        const country = "21de0a5a49fe4edba4ec0447c347efa4";
        const data = form({
          firstName: "Test",
          lastName: "Gast",
          email: customer.email,
          billingCountry: country,
          billingCity: "Berlin",
          billingStreet: "Test 1",
          billingZip: "10115",
          differentShippingAddress: "on",
          shippingFirst: "Test",
          shippingLast: "Gast",
          shippingStreet: "Test 2",
          shippingZip: "10115",
          shippingCity: "Berlin",
          shippingCountry: country,
          privacy: "on",
          requestedGroupId: businessGroupId,
        });
        assert.match(await startGuest("", data), /nicht verfügbar/);
        assert.equal(registered, false);
        gross = true;
        await redirects(startGuest("", data), "/kasse");
        assert.equal(values.get(SESSION_COOKIE), token);
        assert.equal(await getCustomer(), null);
      }
      if (!guest) {
        const { getCart } = await import("../lib/shopware/cart");
        const before = await getCart();
        assert.equal(await getCheckoutCustomer(), null);
        await redirects(
          signIn(
            {},
            form({
              email: customer.email,
              password: "fixture",
              weiter: "kasse",
            }),
          ),
          "/kasse",
        );
        assert.equal(values.get(SESSION_COOKIE), token);
        assert.equal(before?.lineItems[0].id, "item");
        assert.deepEqual((await getCart())?.lineItems, before?.lineItems);
      }
      assert.ok(canCheckout(await getCheckoutCustomer()));
      assert.equal(hasBusinessPrivileges(customer), approved);
      if (profile === "pending B2B")
        assert.equal(
          canCheckout({ ...customer, groupId: businessGroupId }),
          false,
        );
      await redirects(
        saveCheckout(
          "",
          form({ mode: "addresses", billing: "billing", shipping: "shipping" }),
        ),
        "/kasse?schritt=zahlung",
      );
      await redirects(
        saveCheckout(
          "",
          form({ mode: "methods", delivery: "ship", payment: paymentId }),
        ),
        "/kasse?schritt=pruefen",
      );
      assert.ok(values.get(reviewCookie));
      await redirects(order(form({ total: "169.46" })), "/kasse");
      await redirects(
        order(form({ total: "183.46", terms: "on" })),
        "/warenkorb",
      );
      assert.equal(orders, 0);
      const accepted = values.get(reviewCookie)!;
      values.set(reviewCookie, "tampered");
      await redirects(
        order(form({ total: "169.46", terms: "on" })),
        "/kasse?schritt=zahlung",
      );
      values.set(reviewCookie, accepted);
      const submit = () => order(form({ total: "169.46", terms: "on" }));
      await redirects(submit(), "/kasse/bestellung?id=" + id + "&fertig=1");
      await redirects(submit(), "/warenkorb");
      assert.equal(orders, 1);
      assert.equal(payments, 1);
      assert.equal(values.has(reviewCookie), false);
      assert.equal(
        await confirmedOrder(id, { ...customer, id: "other" }),
        undefined,
      );
      for (state of ["open", "cancelled", "failed", "paid"]) {
        const result = await confirmedOrder(id, customer);
        assert.equal(result?.orderNumber, "fixture");
        assert.ok(result);
        assert.equal(
          prepaymentReference(result),
          state === "open" && !invoice
            ? transfer
              ? "fixture"
              : "VIERO fixture"
            : null,
        );
        assert.equal(
          prepaymentReference({
            ...result,
            stateMachineState: { technicalName: "cancelled" },
          }),
          null,
        );
        assert.equal(prepaymentReference({ ...result, amountTotal: 1 }), null);
        assert.equal(
          prepaymentReference({
            ...result,
            transactions: [
              {
                ...result.transactions?.[0],
                paymentMethod: {
                  name: "Other",
                  technicalName: "direktueberweisung",
                },
              },
            ],
          }),
          null,
        );
        assert.equal(
          result?.transactions?.[0].stateMachineState?.technicalName,
          state,
        );
        assert.equal(
          paymentNeedsRetry(paymentMethod.technicalName, state),
          state === "failed" || state === "cancelled",
        );
      }
      await redirects(
        pay(form({ id })),
        "/kasse/bestellung?id=" + id + "&fehler=1",
      );
      assert.equal(payments, 1);
    },
  );
}

test("invalid or expired tokens cannot resume checkout", async (t) => {
  mockLiveRelease(t);
  let token = "bad";
  t.mock.method(load("next/headers"), "cookies", async () => ({
    get: () => ({ value: token }),
  }));
  const network = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 401 }),
  );
  assert.equal(await getCheckoutCustomer(), null);
  assert.equal(network.mock.callCount(), 0);
  token = "expired".repeat(5);
  assert.equal(await getCheckoutCustomer(), null);
  assert.equal(network.mock.callCount(), 1);
});
