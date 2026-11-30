import { test } from "node:test";
import assert from "node:assert/strict";
import { validQuantity } from "../lib/shopware/cart-quantity";
import { mutateCart, cartMutationError } from "../lib/shopware/cart-mutations";
import { ShopwareError } from "../lib/shopware/client";

test("quantity limits enforce minimum, maximum and purchase steps", () => {
  const limits = { minPurchase: 2, maxPurchase: 8, purchaseSteps: 3 };
  for (const quantity of [2, 5, 8])
    assert.equal(validQuantity(quantity, limits), true);
  for (const quantity of [-1, 0, 1, 3, 9, 2.5, NaN, Infinity])
    assert.equal(validQuantity(quantity, limits), false);
  assert.equal(validQuantity(1), true);
  assert.equal(validQuantity(1, { maxPurchase: 0 }), false);
});

test("cart mutations preserve token, actual line IDs, other items and variant identities", async () => {
  const previousFetch = globalThis.fetch;
  const previousUrl = process.env.SHOPWARE_STORE_API_URL;
  const previousKey = process.env.SHOPWARE_STORE_API_ACCESS_KEY;
  process.env.SHOPWARE_STORE_API_URL = "https://shop.example/store-api";
  process.env.SHOPWARE_STORE_API_ACCESS_KEY = "test-only";
  const token = "cart-session-token";
  const id = "custom-line-item";
  const other = {
    id: "other-variant",
    referencedId: "b".repeat(32),
    label: "Variant B",
    quantity: 1,
  };
  const cart = (quantity: number | null) => ({
    token,
    lineItems:
      quantity === null
        ? [other]
        : [
            {
              id,
              referencedId: "a".repeat(32),
              label: "Variant A",
              quantity,
              quantityInformation: {
                minPurchase: 1,
                maxPurchase: 5,
                purchaseSteps: 1,
              },
            },
            other,
          ],
    price: {
      totalPrice: quantity === null ? 10 : 10 + quantity * 20,
      netPrice: 10,
      calculatedTaxes: [],
    },
    deliveries: [],
  });
  let writes = 0;
  let correction = false;
  const session = {
    read: async () => token,
    save: async (saved: string) => {
      assert.equal(saved, token);
    },
  };
  try {
    globalThis.fetch = async (url, options) => {
      assert.equal(
        (options?.headers as Record<string, string>)["sw-context-token"],
        token,
      );
      if (options?.method === "GET") return Response.json(cart(1));
      writes++;
      assert.equal(
        url,
        "https://shop.example/store-api/checkout/cart/line-item",
      );
      const body = JSON.parse(String(options?.body));
      if (options?.method === "DELETE") {
        assert.deepEqual(body, { ids: [id] });
        return Response.json(cart(null));
      }
      assert.equal(options?.method, "PATCH");
      assert.deepEqual(body, { items: [{ id, quantity: 2 }] });
      return Response.json(cart(correction ? 1 : 2));
    };
    const updated = await mutateCart(
      { mode: "update", id, quantity: 2 },
      session,
    );
    assert.equal(updated.lineItems[0].quantity, 2);
    assert.deepEqual(updated.lineItems[1], other);
    const removed = await mutateCart({ mode: "remove", id }, session);
    assert.deepEqual(removed.lineItems, [other]);
    assert.equal(writes, 2);
    await assert.rejects(
      mutateCart({ mode: "update", id, quantity: 6 }, session),
    );
    await assert.rejects(
      mutateCart({ mode: "update", id: "missing", quantity: 2 }, session),
    );
    assert.equal(writes, 2);
    correction = true;
    await assert.rejects(
      mutateCart({ mode: "update", id, quantity: 2 }, session),
      /angepasst/,
    );
    globalThis.fetch = async () => {
      throw new DOMException("secret", "TimeoutError");
    };
    await assert.rejects(
      mutateCart({ mode: "update", id, quantity: 2 }, session),
      (error) => error instanceof ShopwareError && error.code === "TIMEOUT",
    );
    assert.match(cartMutationError(new ShopwareError("TIMEOUT")), /lange/);
    assert.doesNotMatch(cartMutationError(new Error("secret")), /secret/);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SHOPWARE_STORE_API_URL;
    else process.env.SHOPWARE_STORE_API_URL = previousUrl;
    if (previousKey === undefined)
      delete process.env.SHOPWARE_STORE_API_ACCESS_KEY;
    else process.env.SHOPWARE_STORE_API_ACCESS_KEY = previousKey;
  }
});

test("an expired browser context is renewed before adding without an endless session rejection", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.SHOPWARE_STORE_API_URL;
  const originalKey = process.env.SHOPWARE_STORE_API_ACCESS_KEY;
  process.env.SHOPWARE_STORE_API_URL = "https://shop.example/store-api";
  process.env.SHOPWARE_STORE_API_ACCESS_KEY = "test-only";
  const expired = "old-expired-context";
  const renewed = "renewed-shopware-context";
  let token = expired;
  const id = "d".repeat(32);
  const empty = {
    token: renewed,
    lineItems: [],
    price: { totalPrice: 0, netPrice: 0, calculatedTaxes: [] },
    deliveries: [],
  };
  let writes = 0;
  const session = {
    read: async () => token,
    save: async (saved: string) => {
      token = saved;
    },
  };
  try {
    globalThis.fetch = async (url, options) => {
      if (options?.method === "GET") return Response.json(empty);
      assert.equal(
        (options?.headers as Record<string, string>)["sw-context-token"],
        renewed,
      );
      if (String(url).includes(`/product/${id}`))
        return Response.json({
          product: {
            id,
            productNumber: "variant",
            available: true,
            minPurchase: 1,
            purchaseSteps: 1,
          },
        });
      writes++;
      return Response.json({
        ...empty,
        lineItems: [{ id, label: "Variant", quantity: 1 }],
      });
    };
    const result = await mutateCart({ mode: "add", id, quantity: 1 }, session);
    assert.equal(token, renewed);
    assert.equal(result.lineItems[0].id, id);
    assert.equal(writes, 1);
    token = expired;
    await assert.rejects(
      mutateCart({ mode: "update", id, quantity: 2 }, session),
      /erneuert/,
    );
    assert.equal(token, renewed);
    assert.equal(writes, 1);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.SHOPWARE_STORE_API_URL;
    else process.env.SHOPWARE_STORE_API_URL = originalUrl;
    if (originalKey === undefined)
      delete process.env.SHOPWARE_STORE_API_ACCESS_KEY;
    else process.env.SHOPWARE_STORE_API_ACCESS_KEY = originalKey;
  }
});
