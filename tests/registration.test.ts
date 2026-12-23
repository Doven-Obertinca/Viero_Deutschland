import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { registerCustomer } from "../lib/shopware/registration";
import { storeRequest } from "../lib/shopware/client";
import { z } from "zod";
import { releasePolicy, vieroChannelId } from "../lib/release";
import {
  businessGroupId,
  loginCustomer,
  canPurchase,
} from "../lib/shopware/account";

const channel = "a".repeat(32),
  cart = "b".repeat(32),
  rotated = "c".repeat(32);
const customer = {
  id: "customer",
  active: true,
  guest: false,
  firstName: "Test",
  lastName: "User",
  email: "test@example.invalid",
};
function form() {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    firstName: "Test",
    lastName: "User",
    company: "Example",
    email: customer.email,
    password: "mock-password",
    billingCountry: "21de0a5a49fe4edba4ec0447c347efa4",
    billingStreet: "Street 1",
    billingCity: "Berlin",
    billingZip: "10115",
    privacy: "on",
  }))
    f.set(k, v);
  return f;
}
function setup(
  t: TestContext,
  reply: () => Response,
  actual = channel,
  personal = false,
) {
  const env = {
    SHOPWARE_STAGING_GUEST_GROUP_ID: "d".repeat(32),
    VIERO_RELEASE_MODE: "preview",
    VIERO_LAUNCH_APPROVED: "false",
    VIERO_REGISTRATION_SANDBOX: "true",
    VIERO_PREVIEW_REAL_REGISTRATION: "false",
    VIERO_PREVIEW_REGISTRATION_EMAIL: "",
    SITE_URL: "https://viero-frontend.pinkaffe.de",
    SHOPWARE_ENVIRONMENT: "staging",
    VIERO_STAGING_WRITES: "false",
    SHOPWARE_EXPECTED_CHANNEL_ID: channel,
    SHOPWARE_STORE_API_URL: "https://sandbox.invalid/store-api",
    SHOPWARE_STORE_API_ACCESS_KEY: "mock",
    SHOPWARE_STOREFRONT_URL: "http://localhost",
  };
  for (const [key, value] of Object.entries(env)) {
    const old = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (old === undefined) delete process.env[key];
      else process.env[key] = old;
    });
  }
  const state = { writes: 0, token: cart, calls: 0 };
  t.mock.method(
    globalThis,
    "fetch",
    async (input: string, init: RequestInit) => {
      state.calls++;
      const headers = new Headers(init.headers);
      if (input.endsWith("/context"))
        return Response.json({
          salesChannel: {
            id: actual,
            customerGroupId: env.SHOPWARE_STAGING_GUEST_GROUP_ID,
          },
          context: { taxState: "gross" },
          currentCustomerGroup: {
            id: env.SHOPWARE_STAGING_GUEST_GROUP_ID,
            name: personal ? "Shopkunden" : "Shopkunden Viero",
            displayGross: true,
          },
        });
      if (input.endsWith("/account/customer")) {
        assert.equal(headers.get("sw-context-token"), rotated);
        return Response.json(customer);
      }
      if (input.endsWith("/account/login"))
        return Response.json({ contextToken: rotated });
      assert.ok(input.endsWith("/account/register"));
      assert.equal(headers.get("sw-context-token"), cart);
      assert.equal(init.redirect, "error");
      const data = JSON.parse(String(init.body));
      assert.equal(data.billingAddress.firstName, customer.firstName);
      assert.equal(data.billingAddress.lastName, customer.lastName);
      assert.equal(data.billingAddress.countryId, form().get("billingCountry"));
      assert.equal(
        data.storefrontUrl,
        actual === vieroChannelId
          ? process.env.SITE_URL
          : "http://localhost",
      );
      if (personal) {
        assert.equal(data.accountType, "private");
        for (const key of ["company", "vatIds", "requestedGroupId", "groupId"])
          assert.ok(!(key in data));
        assert.ok(!("company" in data.billingAddress));
        state.writes++;
        return reply();
      }
      assert.equal(data.requestedGroupId, businessGroupId);
      assert.equal(data.accountType, "business");
      assert.equal(data.guest, false);
      assert.equal(data.company, "Example");
      assert.equal(data.billingAddress.street, "Street 1");
      assert.equal(data.billingAddress.zipcode, "10115");
      assert.equal(data.billingAddress.city, "Berlin");
      assert.equal(data.email, customer.email);
      state.writes++;
      return reply();
    },
  );
  return {
    state,
    submit: (f = form()) =>
      registerCustomer(f, {
        read: async () => state.token,
        save: async (v) => {
          state.token = v;
        },
      }),
  };
}
test("register once and save the verified customer session using the cart context", async (t) => {
  const { state, submit } = setup(t, () =>
    Response.json(customer, { headers: { "sw-context-token": rotated } }),
  );
  assert.equal(await submit(), "authenticated");
  assert.equal(state.token, rotated);
  assert.equal(state.writes, 1);
});
test("confirmation keeps the cart and does not imply login", async (t) => {
  const { state, submit } = setup(t, () =>
    Response.json(
      { ...customer, doubleOptInRegistration: true },
      { headers: { "sw-context-token": rotated } },
    ),
  );
  assert.equal(await submit(), "confirm");
  assert.equal(state.token, cart);
  assert.equal(state.calls, 2);
});
test("successful creation without login allows later explicit login", async (t) => {
  const { state, submit } = setup(t, () => Response.json(customer));
  assert.equal(await submit(), "submitted");
  assert.equal(state.token, cart);
  assert.equal(
    (await loginCustomer(customer.email, "mock-password")).token,
    rotated,
  );
  assert.equal(state.writes, 1);
});
test("invalid inputs do not reach Shopware", async (t) => {
  const { state, submit } = setup(t, () => Response.json(customer));
  for (const [key, value, match] of [
    ["company", "", /Pflicht/],
    ["email", "bad", /E-Mail/],
    ["password", "short", /Passwort/],
    ["billingCountry", "other", /Deutschland/],
    ["privacy", "", /Datenschutz/],
    ["billingZip", "", /Pflicht/],
  ] as const) {
    const f = form();
    f.set(key, value);
    assert.match(await submit(f), match);
  }
  assert.equal(state.calls, 0);
});
test("duplicate email is translated without exposing Shopware details", async (t) => {
  const { state, submit } = setup(t, () =>
    Response.json(
      {
        errors: [
          {
            code: "VIOLATION::CUSTOMER_EMAIL_NOT_UNIQUE",
            detail: customer.email,
          },
        ],
      },
      { status: 400 },
    ),
  );
  const message = await submit();
  assert.match(message, /bereits/);
  assert.ok(!message.includes(customer.email));
  assert.equal(state.writes, 1);
});
for (const failure of ["network", "api"])
  test(failure + " error never resubmits registration", async (t) => {
    const { state, submit } = setup(t, () => {
      if (failure === "network") throw Error("private");
      return new Response("private", { status: 500 });
    });
    assert.match(await submit(), /Postfach/);
    assert.equal(state.writes, 1);
    assert.equal(state.token, cart);
  });
test("normal preview, production channel and wrong sandbox never create customers or orders", async (t) => {
  const { state, submit } = setup(
    t,
    () => Response.json(customer),
    vieroChannelId,
  );
  process.env.VIERO_REGISTRATION_SANDBOX = "false";
  assert.match(await submit(), /deaktiviert/);
  process.env.VIERO_REGISTRATION_SANDBOX = "true";
  process.env.SHOPWARE_EXPECTED_CHANNEL_ID = vieroChannelId;
  assert.match(await submit(), /deaktiviert/);
  assert.equal(state.calls, 0);
  process.env.SHOPWARE_EXPECTED_CHANNEL_ID = channel;
  assert.match(await submit(), /nicht verfügbar/);
  await assert.rejects(
    storeRequest("/checkout/order", z.unknown()),
    /CONFIGURATION/,
  );
  assert.equal(state.writes, 0);
  assert.equal(state.calls, 1);
});

function preview(t: TestContext, actual = vieroChannelId) {
  const mock = setup(
    t,
    () => Response.json({ ...customer, doubleOptInRegistration: true }),
    actual,
  );
  Object.assign(process.env, {
    SHOPWARE_ENVIRONMENT: "production",
    SHOPWARE_EXPECTED_CHANNEL_ID: vieroChannelId,
    SHOPWARE_STORE_API_URL: "https://shopware.viero-deutschland.de/store-api",
    VIERO_REGISTRATION_SANDBOX: "false",
    VIERO_PREVIEW_REGISTRATION_EMAIL: customer.email,
  });
  return mock;
}

test("real preview requires explicit opt-in, exact origins, channel and approved mailbox", async (t) => {
  const { submit, state } = preview(t);
  delete process.env.VIERO_PREVIEW_REAL_REGISTRATION;
  assert.match(await submit(), /deaktiviert/);
  process.env.VIERO_PREVIEW_REAL_REGISTRATION = "true";
  for (const [key, value] of Object.entries({
    VIERO_PREVIEW_REAL_REGISTRATION: "1",
    VIERO_LAUNCH_APPROVED: "true",
    VIERO_STAGING_WRITES: "true",
    VIERO_REGISTRATION_SANDBOX: "true",
    VIERO_PREVIEW_REGISTRATION_EMAIL: "",
    SITE_URL: "https://viero-deutschland.de",
    SHOPWARE_EXPECTED_CHANNEL_ID: channel,
    SHOPWARE_ENVIRONMENT: "staging",
    SHOPWARE_STORE_API_URL: "https://other.invalid/store-api",
  })) {
    const old = process.env[key]!;
    process.env[key] = value;
    assert.match(await submit(), /deaktiviert/, key);
    process.env[key] = old;
  }
  const f = form();
  f.set("email", "other@example.invalid");
  const message = await submit(f);
  assert.match(message, /freigegebene/);
  assert.ok(!message.includes(customer.email));
  assert.equal(state.calls, 0);
});

test("authorized preview registration alone writes to Viero and leaves checkout disabled", async (t) => {
  const { submit, state } = preview(t);
  process.env.VIERO_PREVIEW_REAL_REGISTRATION = "true";
  assert.equal(await submit(), "confirm");
  assert.equal(state.writes, 1);
  assert.equal(state.token, cart);
  assert.equal(releasePolicy().live, false);
  assert.equal(releasePolicy().writes, false);
  for (const path of [
    "/checkout/order",
    "/handle-payment",
    "/account/address",
    "/account/change-password",
    "/contact-form",
  ]) {
    await assert.rejects(storeRequest(path, z.unknown()), /CONFIGURATION/);
  }
  assert.equal(state.calls, 2);
  process.env.VIERO_PREVIEW_REAL_REGISTRATION = "false";
  assert.match(await submit(), /deaktiviert/);
  assert.equal(state.calls, 2);
});

test("authorized preview rejects a key resolving to another channel", async (t) => {
  const { submit, state } = preview(t, channel);
  process.env.VIERO_PREVIEW_REAL_REGISTRATION = "true";
  assert.match(await submit(), /nicht verfügbar/);
  assert.equal(state.calls, 1);
  assert.equal(state.writes, 0);
});
test("private registration uses only the verified gross default and ignores injected privileges", async (t) => {
  const { submit, state } = setup(
    t,
    () => Response.json(customer),
    channel,
    true,
  );
  const f = form();
  f.delete("company");
  f.set("accountType", "private");
  f.set("requestedGroupId", businessGroupId);
  f.set("vatId", "injected");
  assert.equal(await submit(f), "submitted");
  assert.equal(state.writes, 1);
  const consumer = {
    ...customer,
    groupId: process.env.SHOPWARE_STAGING_GUEST_GROUP_ID,
    accountType: "private",
  };
  assert.ok(canPurchase(consumer));
  assert.ok(
    canPurchase({
      ...consumer,
      groupId: businessGroupId,
      accountType: "business",
    }),
  );
  assert.ok(
    canPurchase({
      ...consumer,
      accountType: "business",
      active: true,
      guest: false,
      requestedGroupId: null,
    }),
  );
  assert.ok(
    canPurchase({
      ...consumer,
      accountType: "business",
      active: undefined,
      guest: false,
      requestedGroupId: null,
    }),
  );
  for (const changes of [
    { guest: true, accountType: "business", requestedGroupId: businessGroupId },
    {
      accountType: "business",
      active: false,
      guest: false,
      requestedGroupId: null,
    },
    {
      accountType: "business",
      active: true,
      guest: false,
      requestedGroupId: "unexpected",
    },
    { active: false },
    { groupId: "unknown" },
    { groupId: businessGroupId },
    { requestedGroupId: businessGroupId },
  ])
    assert.equal(canPurchase({ ...consumer, ...changes }), false);
});
test("private registration rejects a different default before creating a customer", async (t) => {
  const { submit, state } = setup(t, () => Response.json(customer));
  const f = form();
  f.set("accountType", "private");
  assert.match(await submit(f), /nicht verfügbar/);
  assert.equal(state.writes, 0);
});
