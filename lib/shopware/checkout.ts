import { stripeEnabled } from "./stripe";
import { cache } from "react";
import "server-only";
import { z } from "zod";
import { invoiceEligible } from "./invoice";
import { checkoutPayments, paymentKind } from "./payment-methods";
import { getCustomer } from "./account";
import { storeRequest } from "./client";
const option = z.object({
  id: z.string(),
  name: z.string(),
  active: z.boolean().optional(),
  technicalName: z.string().nullish(),
  translated: z.object({ name: z.string().nullish() }).nullish(),
});
const options = z.object({ elements: z.array(option) });
export const availableMethods = cache(async (kind: "payment" | "shipping") => {
  const { elements } = await storeRequest(
    "/" + kind + "-method?onlyAvailable=1",
    options,
    { body: { limit: 100 } },
  );
  if (kind === "shipping") return elements;
  const allowed =
    elements.some((m) => paymentKind(m) === "invoice") &&
    (await invoiceEligible(await getCustomer()).catch(() => false));
  return checkoutPayments(elements, allowed).filter(
    (m) => paymentKind(m) !== "card" || stripeEnabled(),
  );
});
export const checkoutMethods = () =>
  Promise.all([availableMethods("payment"), availableMethods("shipping")]);
export async function checkoutDetails() {
  const [methods, addressBook, countries, context] = await Promise.all([
    checkoutMethods(),
    storeRequest(
      "/account/list-address",
      z.object({
        elements: z.array(
          z.object({
            id: z.string(),
            company: z.string().nullish(),
            countryId: z.string().optional(),
            firstName: z.string(),
            lastName: z.string(),
            street: z.string(),
            zipcode: z.string().nullish(),
            city: z.string(),
          }),
        ),
      }),
      { body: { limit: 100 } },
    ),
    storeRequest("/country", options, {
      body: {
        filter: [{ type: "equals", field: "active", value: true }],
        limit: 100,
      },
    }),
    storeRequest(
      "/context",
      z.object({
        currency: z.object({ isoCode: z.string() }),
        paymentMethod: option,
        shippingMethod: option,
        customer: z.object({
          activeBillingAddress: z.object({ id: z.string() }).nullish(),
          activeShippingAddress: z.object({ id: z.string() }).nullish(),
          defaultBillingAddressId: z.string(),
          defaultShippingAddressId: z.string(),
        }),
      }),
      { method: "GET" },
    ),
  ]);
  return {
    currency: context.currency.isoCode,
    methods,
    addresses: addressBook.elements,
    countries: countries.elements,
    billing:
      context.customer.activeBillingAddress?.id ||
      context.customer.defaultBillingAddressId,
    shipping:
      context.customer.activeShippingAddress?.id ||
      context.customer.defaultShippingAddressId,
    payment: context.paymentMethod.id,
    delivery: context.shippingMethod.id,
  };
}
