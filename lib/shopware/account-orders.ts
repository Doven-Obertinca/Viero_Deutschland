import "server-only";
import { matchesOrderChannel } from "./order-channel";
import { z } from "zod";
import { storeRequest } from "./client";

const state = z.object({
  name: z.string().nullish(),
  technicalName: z.string(),
});
const address = z.object({
  company: z.string().nullish(),
  firstName: z.string().nullish(),
  lastName: z.string().nullish(),
  street: z.string(),
  zipcode: z.string(),
  city: z.string(),
  additionalAddressLine1: z.string().nullish(),
  country: z.object({ name: z.string() }).nullish(),
});
export const accountOrderSchema = z.object({
  id: z.string(),
  salesChannelId: z.string().optional(),
  orderNumber: z.string(),
  orderDateTime: z.string(),
  amountTotal: z.number(),
  amountNet: z.number().nullish(),
  shippingTotal: z.number().nullish(),
  customerComment: z.string().nullish(),
  currency: z.object({ isoCode: z.string() }).nullish(),
  stateMachineState: state.nullish(),
  price: z
    .object({
      taxStatus: z.string().optional(),
      calculatedTaxes: z
        .array(z.object({ tax: z.number(), taxRate: z.number() }))
        .optional(),
    })
    .nullish(),
  billingAddress: address.nullish(),
  lineItems: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        quantity: z.number(),
        unitPrice: z.number(),
        totalPrice: z.number(),
        payload: z
          .object({
            productNumber: z.string().nullish(),
            options: z
              .array(z.object({ group: z.string(), option: z.string() }))
              .nullish(),
          })
          .nullish(),
      }),
    )
    .nullish(),
  transactions: z
    .array(
      z.object({
        stateMachineState: state.nullish(),
        paymentMethod: z.object({ name: z.string() }).nullish(),
      }),
    )
    .nullish(),
  deliveries: z
    .array(
      z.object({
        id: z.string(),
        stateMachineState: state.nullish(),
        trackingCodes: z.array(z.string()).nullish(),
        shippingDateEarliest: z.string().nullish(),
        shippingDateLatest: z.string().nullish(),
        shippingMethod: z.object({ name: z.string() }).nullish(),
        shippingOrderAddress: address.nullish(),
      }),
    )
    .nullish(),
});
export type AccountOrder = z.infer<typeof accountOrderSchema>;
export async function getAccountOrders(page: number) {
  return storeRequest(
    "/order",
    z.object({
      orders: z.object({
        elements: z
          .array(accountOrderSchema)
          .refine((rows) => rows.every(matchesOrderChannel)),
        total: z.number().optional(),
      }),
    }),
    {
      body: {
        page,
        limit: 10,
        "total-count-mode": 1,
        sort: [{ field: "orderDateTime", order: "DESC" }],
        associations: {
          currency: {},
          stateMachineState: {},
          lineItems: {},
          billingAddress: { associations: { country: {} } },
          transactions: {
            sort: [{ field: "createdAt", order: "DESC" }],
            associations: { stateMachineState: {}, paymentMethod: {} },
          },
          deliveries: {
            associations: {
              stateMachineState: {},
              shippingMethod: {},
              shippingOrderAddress: { associations: { country: {} } },
            },
          },
        },
      },
    },
  );
}
const labels: Record<string, string> = {
  open: "Offen",
  in_progress: "In Bearbeitung",
  completed: "Abgeschlossen",
  cancelled: "Storniert",
  paid: "Bezahlt",
  paid_partially: "Teilweise bezahlt",
  refunded: "Erstattet",
  refunded_partially: "Teilweise erstattet",
  failed: "Fehlgeschlagen",
  authorized: "Autorisiert",
  unconfirmed: "Unbestätigt",
  reminded: "Zahlungserinnerung",
  shipped: "Versendet",
  shipped_partially: "Teilweise versendet",
  returned: "Retourniert",
  returned_partially: "Teilweise retourniert",
};
export function orderState(value: z.infer<typeof state> | null | undefined) {
  return value
    ? labels[value.technicalName] || value.name || "Status wird aktualisiert"
    : "Noch nicht verfügbar";
}
