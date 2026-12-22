import "server-only";

import { cache } from "react";
import { z } from "zod";

import { storeRequest } from "./client";
import { readSessionToken } from "./session";

/* ==========================================
   SHOPWARE CART SCHEMAS
========================================== */

const cartMediaSchema = z
  .object({
    url: z.string().nullish(),
  })
  .passthrough();

const cartOptionSchema = z
  .object({
    group: z.string().optional(),
    option: z.string().optional(),
    groupName: z.string().optional(),
    optionName: z.string().optional(),
  })
  .passthrough();

const cartPayloadSchema = z
  .object({
    productNumber: z.string().nullish(),
    options: z.array(cartOptionSchema).nullish(),

    cover: cartMediaSchema.nullish(),
    image: cartMediaSchema.nullish(),
  })
  .passthrough();

const cartLineItemSchema = z
  .object({
    id: z.string(),

    referencedId: z.string().nullish(),

    type: z.string().optional(),

    label: z.string(),

    quantity: z.number(),

    stackable: z.boolean().optional(),
    removable: z.boolean().optional(),
    quantityInformation: z
      .object({
        minPurchase: z.number().int().positive(),
        maxPurchase: z.number().int().nonnegative().nullish(),
        purchaseSteps: z.number().int().positive().nullish(),
      })
      .nullish(),
    payload: cartPayloadSchema.nullish(),

    cover: cartMediaSchema.nullish(),

    price: z
      .object({
        totalPrice: z.number(),
      })
      .nullish(),
  })
  .passthrough();

/* ==========================================
   CART
========================================== */

export const cartSchema = z.object({
  token: z.string(),

  lineItems: z.array(cartLineItemSchema),

  price: z.object({
    totalPrice: z.number(),
    netPrice: z.number(),
    taxStatus: z.string().optional(),

    calculatedTaxes: z.array(
      z.object({
        tax: z.number(),
        taxRate: z.number().optional(),
      }),
    ),
  }),

  deliveries: z.array(
    z.object({
      shippingCosts: z.object({
        totalPrice: z.number(),
      }),
    }),
  ),

  errors: z
    .union([z.array(z.unknown()), z.record(z.string(), z.unknown())])
    .optional(),
});

/* ==========================================
   GET CART
========================================== */

export const getCart = cache(async () => {
  const token = await readSessionToken();

  if (!token) {
    return null;
  }

  return storeRequest("/checkout/cart", cartSchema, {
    method: "GET",
  });
});

/* ==========================================
   CURRENCY
========================================== */

export const money = (amount: number, currency: string) =>
  new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency,
  }).format(amount);
