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
