import { test } from "node:test";
import assert from "node:assert/strict";
import { reviewKey } from "../lib/shopware/checkout-review";
test("order review expires when the cart, selected method or session changes", () => {
  const cart = {
    token: "test",
    lineItems: [{ id: "item", label: "Finish", quantity: 1 }],
    price: { totalPrice: 12, netPrice: 10, calculatedTaxes: [{ tax: 2 }] },
    deliveries: [],
  };
  const address = {
    id: "a",
    firstName: "A",
    lastName: "B",
    street: "Str. 2",
    city: "Berlin",
  };
  const details: Parameters<typeof reviewKey>[2] = {
    currency: "EUR",
    billing: "a",
    shipping: "a",
    payment: "p",
    delivery: "s",
    countries: [],
    addresses: [address],
    methods: [[{ id: "p", name: "Vorkasse" }], [{ id: "s", name: "DHL" }]],
  };
  const reviewed = reviewKey("session", cart, details);
  assert.ok(reviewed);
  assert.equal(
    reviewKey("session", { ...cart, errors: [{ blockOrder: true }] }, details),
    null,
  );
  assert.equal(
    reviewKey("session", cart, { ...details, shipping: "missing" }),
    null,
  );
  assert.equal(
    reviewKey("session", cart, { ...details, currency: "USD" }),
    null,
  );
  assert.notEqual(
    reviewKey("session", cart, { ...details, currency: "USD" }),
    reviewed,
  );
  assert.notEqual(reviewKey("other", cart, details), reviewed);
  assert.notEqual(
    reviewKey(
      "session",
      { ...cart, price: { ...cart.price, totalPrice: 15 } },
      details,
    ),
    reviewed,
  );
  assert.notEqual(
    reviewKey("session", cart, {
      ...details,
      addresses: [{ ...address, street: "Str. 3" }],
    }),
    reviewed,
  );
  assert.equal(
    reviewKey("session", cart, {
      ...details,
      methods: [[], details.methods[1]],
    }),
    null,
  );
});
test("order review ignores harmless Shopware metadata changes", () => {
  const cart = {
    token: "test",
    lineItems: [
      {
        id: "item",
        label: "Finish",
        quantity: 1,
        price: { totalPrice: 12 },
        payload: { productNumber: "VIERO-001", metadata: "first" },
      },
    ],
    price: {
      totalPrice: 12,
      netPrice: 10,
      calculatedTaxes: [{ tax: 2 }],
    },
    deliveries: [],
  };

  const details: Parameters<typeof reviewKey>[2] = {
    currency: "EUR",
    billing: "a",
    shipping: "a",
    payment: "p",
    delivery: "s",
    countries: [],
    addresses: [
      {
        id: "a",
        firstName: "A",
        lastName: "B",
        street: "Str. 2",
        city: "Berlin",
      },
    ],
    methods: [[{ id: "p", name: "Vorkasse" }], [{ id: "s", name: "DHL" }]],
  };

  const original = reviewKey("session", cart, details);

  const changed = reviewKey(
    "session",
    {
      ...cart,
      lineItems: [
        {
          ...cart.lineItems[0],
          payload: {
            ...cart.lineItems[0].payload,
            metadata: "second",
          },
        },
      ],
    },
    details,
  );

  assert.ok(original);
  assert.equal(changed, original);
});
