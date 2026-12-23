import { test } from "node:test";
import assert from "node:assert/strict";
import {
  businessGroupId,
  canPurchase,
  hasBusinessPrivileges,
  isLegacyStandardPriceBusiness,
  isPendingBusiness,
} from "../lib/shopware/account";
import { invoiceEligible } from "../lib/shopware/invoice";
import { mockLiveRelease } from "./release-fixture";
import { storeRequest } from "../lib/shopware/client";
import { validOrderPrice } from "../lib/shopware/checkout-review";
import { vieroChannelId } from "../lib/release";
import { z } from "zod";

const standard = {
  id: "customer",
  email: "test@example.invalid",
  firstName: "Test",
  lastName: "User",
  groupId: "23b0a9d6180241ac8bfb1320e8a65381",
  accountType: "private",
  guest: false,
};
const pending = {
  ...standard,
  accountType: "business",
  requestedGroupId: businessGroupId,
};
const approved = {
  ...standard,
  accountType: "business",
  groupId: businessGroupId,
};
const legacyBusiness = {
  ...standard,
  active: true,
  accountType: "business",
  requestedGroupId: null,
};
const legacyBusinessWithoutActive = {
  ...legacyBusiness,
  active: undefined,
};
for (const [name, customer] of Object.entries({
  guest: { ...standard, guest: true },
  private: standard,
  pending,
  approved,
  "legacy standard-price business": legacyBusiness,
})) {
  test(
    name +
      " may purchase, only verified business accounts use the approved group",
    (t) => {
      mockLiveRelease(t);
      assert.ok(canPurchase(customer));
      assert.equal(isPendingBusiness(customer), customer === pending);
      assert.equal(hasBusinessPrivileges(customer), customer === approved);
      assert.equal(
        isLegacyStandardPriceBusiness(customer),
        customer === legacyBusiness,
      );
      assert.equal(canPurchase({ ...customer, active: false }), false);
      assert.equal(canPurchase({ ...customer, groupId: "invalid" }), false);
    },
  );
}
test("legacy standard-price businesses retain gross checkout without B2B or invoice privileges", async (t) => {
  mockLiveRelease(t);
  assert.equal(canPurchase(legacyBusiness), true);
  assert.equal(isLegacyStandardPriceBusiness(legacyBusiness), true);
  assert.equal(hasBusinessPrivileges(legacyBusiness), false);
  assert.equal(isPendingBusiness(legacyBusiness), false);
  assert.equal(await invoiceEligible(legacyBusiness), false);
  const cart = {
    token: "session",
    lineItems: [
      {
        id: "item",
        label: "Finish",
        type: "product",
        quantity: 1,
        price: { totalPrice: 119 },
      },
    ],
    price: {
      taxStatus: "gross",
      totalPrice: 119,
      netPrice: 100,
      calculatedTaxes: [{ tax: 19 }],
    },
    deliveries: [{ shippingCosts: { totalPrice: 0 } }],
  };
  assert.equal(
    validOrderPrice(cart, !hasBusinessPrivileges(legacyBusiness)),
    true,
  );
  assert.equal(
    validOrderPrice(
      { ...cart, price: { ...cart.price, taxStatus: "net" } },
      !hasBusinessPrivileges(legacyBusiness),
    ),
    false,
  );

  let writes = 0;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.endsWith("/context"))
      return Response.json({
        salesChannel: { id: vieroChannelId },
        currency: { isoCode: "EUR" },
        customer: legacyBusiness,
        currentCustomerGroup: {
          id: standard.groupId,
          displayGross: true,
        },
        context: { taxState: "gross" },
      });
    writes++;
    return Response.json({ ok: true });
  });
  for (const path of ["/checkout/order", "/handle-payment"])
    await storeRequest(path, z.unknown());
  assert.equal(writes, 2);
});
test("legacy business remains eligible when Shopware omits optional active, but explicit deactivation is rejected", async (t) => {
  mockLiveRelease(t);
  assert.equal(canPurchase(legacyBusinessWithoutActive), true);
  assert.equal(
    isLegacyStandardPriceBusiness(legacyBusinessWithoutActive),
    true,
  );
  assert.equal(hasBusinessPrivileges(legacyBusinessWithoutActive), false);
  assert.equal(await invoiceEligible(legacyBusinessWithoutActive), false);
  assert.equal(
    canPurchase({ ...legacyBusinessWithoutActive, active: false }),
    false,
  );

  let writes = 0;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.endsWith("/context"))
      return Response.json({
        salesChannel: { id: vieroChannelId },
        currency: { isoCode: "EUR" },
        customer: legacyBusinessWithoutActive,
        currentCustomerGroup: {
          id: standard.groupId,
          displayGross: true,
        },
        context: { taxState: "gross" },
      });
    writes++;
    return Response.json({ ok: true });
  });
  await storeRequest("/checkout/order", z.unknown());
  assert.equal(writes, 1);
});
test("pending businesses cannot use invoice history, net pricing or inconsistent approval", async (t) => {
  mockLiveRelease(t);
  assert.equal(canPurchase({ ...pending, groupId: businessGroupId }), false);
  let gross = false,
    writes = 0;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.endsWith("/context"))
      return Response.json({
        salesChannel: { id: vieroChannelId },
        currency: { isoCode: "EUR" },
        customer: pending,
        currentCustomerGroup: { id: standard.groupId, displayGross: gross },
        context: { taxState: gross ? "gross" : "net" },
      });
    if (url.endsWith("/order") && !url.endsWith("/checkout/order"))
      return Response.json({
        orders: {
          elements: [
            {
              id: "old",
              salesChannelId: process.env.SHOPWARE_EXPECTED_CHANNEL_ID,
              orderCustomer: { customerId: standard.id },
              stateMachineState: { technicalName: "completed" },
            },
          ],
        },
      });
    writes++;
    return Response.json({ ok: true });
  });
  assert.equal(await invoiceEligible(approved), true);
  assert.equal(await invoiceEligible(pending), false);
  for (const path of ["/checkout/order", "/handle-payment"])
    await assert.rejects(storeRequest(path, z.unknown()), /CONFIGURATION/);
  assert.equal(writes, 0);
  gross = true;
  await storeRequest("/checkout/order", z.unknown());
  assert.equal(writes, 1);
});

test("standard-group mutation guard accepts only recognized standard-price profiles with gross context", async (t) => {
  mockLiveRelease(t);
  let customer: Record<string, unknown> = standard;
  let groupId = standard.groupId;
  let displayGross = true;
  let taxState = "gross";
  let writes = 0;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.endsWith("/context"))
      return Response.json({
        salesChannel: { id: vieroChannelId },
        currency: { isoCode: "EUR" },
        customer,
        currentCustomerGroup: { id: groupId, displayGross },
        context: { taxState },
      });
    writes++;
    return Response.json({ ok: true });
  });

  for (const profile of [
    { ...standard, guest: true },
    standard,
    pending,
    legacyBusiness,
    legacyBusinessWithoutActive,
  ]) {
    customer = profile;
    groupId = standard.groupId;
    displayGross = true;
    taxState = "gross";
    await storeRequest("/checkout/order", z.unknown());
  }
  assert.equal(writes, 5);

  for (const invalid of [
    { ...approved, groupId: "unknown" },
    { ...approved, requestedGroupId: "" },
    { ...legacyBusiness, guest: true },
    { ...legacyBusiness, active: false },
    { ...legacyBusiness, id: "" },
    { ...legacyBusiness, requestedGroupId: "other-group" },
    {
      ...legacyBusiness,
      groupId: businessGroupId,
      requestedGroupId: businessGroupId,
    },
  ]) {
    customer = invalid;
    groupId = standard.groupId;
    displayGross = true;
    taxState = "gross";
    await assert.rejects(
      storeRequest("/checkout/order", z.unknown()),
      /CONFIGURATION/,
    );
  }

  customer = legacyBusiness;
  groupId = "other-group";
  await assert.rejects(
    storeRequest("/checkout/order", z.unknown()),
    /CONFIGURATION/,
  );
  groupId = standard.groupId;
  displayGross = false;
  await assert.rejects(
    storeRequest("/checkout/order", z.unknown()),
    /CONFIGURATION/,
  );
  displayGross = true;
  taxState = "net";
  await assert.rejects(
    storeRequest("/checkout/order", z.unknown()),
    /CONFIGURATION/,
  );
  assert.equal(writes, 5);
});

test("approved orders and payments require matching group, display, currency and tax", async (t) => {
  mockLiveRelease(t);
  const valid = {
    salesChannel: { id: vieroChannelId },
    customer: approved,
    currentCustomerGroup: { id: businessGroupId, displayGross: false },
    currency: { isoCode: "EUR" },
    taxState: "net",
  };
  let context: unknown = valid;
  let writes = 0;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.endsWith("/context")) return Response.json(context);
    writes++;
    return Response.json({});
  });
  for (const path of ["/checkout/order", "/handle-payment"]) {
    context = valid;
    await storeRequest(path, z.unknown());
    for (const patch of [
      { customer: null },
      { customer: pending },
      { customer: standard },
      { customer: { ...approved, active: false } },
      { customer: { ...approved, groupId: "unknown" } },
      { currentCustomerGroup: { id: standard.groupId, displayGross: false } },
      { taxState: "gross" },
      { context: { taxState: "gross" } },
      { currency: { isoCode: "USD" } },
    ]) {
      context = { ...valid, ...patch };
      await assert.rejects(storeRequest(path, z.unknown()), /CONFIGURATION/);
    }
  }
  assert.equal(writes, 2);
});

test("business checkout requires an account and uses standard launch prices and shipping", async () => {
  const { verifyQuote } = await import("../scripts/verify-business-quote");
  for (const customer of [pending, legacyBusiness, approved]) {
    assert.equal(canPurchase({ ...customer, guest: true }), false);
    for (const thresholdBasisCents of [99999, 100000, 100001]) {
      const quote = {
        standardCents: 10000,
        productCents: 10000,
        thresholdBasisCents,
        standardShippingCents: 1400,
        shippingCents: 1400,
        country: "DE",
      };
      assert.ok(verifyQuote(customer, quote));
      assert.ok(!verifyQuote(customer, { ...quote, productCents: 8500 }));
      assert.ok(!verifyQuote(customer, { ...quote, shippingCents: 0 }));
    }
  }
  assert.ok(
    verifyQuote(approved, {
      standardCents: 1680,
      productCents: 1680,
      thresholdBasisCents: 3360,
      standardShippingCents: 0,
      shippingCents: 0,
      country: "DE",
    }),
  );
});

test("deferred business quote policy retains discount and German shipping boundary", async () => {
  const { verifyQuote: check } =
    await import("../scripts/verify-business-quote");
  const verifyQuote = (
    customer: Parameters<typeof check>[0],
    quote: Parameters<typeof check>[1],
  ) => check(customer, quote, "future-business-benefits");
  const regular = {
    standardCents: 10000,
    productCents: 10000,
    thresholdBasisCents: 100000,
    standardShippingCents: 1400,
    shippingCents: 1400,
    country: "DE",
  };
  const discounted = { ...regular, productCents: 8500, shippingCents: 0 };
  for (const customer of [standard, pending, legacyBusiness]) {
    assert.ok(verifyQuote(customer, regular));
    assert.ok(!verifyQuote(customer, discounted));
  }
  assert.ok(verifyQuote(approved, discounted));
  assert.ok(!verifyQuote(approved, regular));
  for (const patch of [{ thresholdBasisCents: 99999 }, { country: "AT" }]) {
    assert.ok(!verifyQuote(approved, { ...discounted, ...patch }));
    assert.ok(
      verifyQuote(approved, { ...discounted, ...patch, shippingCents: 1400 }),
    );
  }
});
