import "server-only";
import { paymentKind } from "./payment-methods";
import { accountOrderSchema } from "./account-orders";
import { storeRequest } from "./client";
import { z } from "zod";
import { isShopwareId } from "./urls";
import { canCheckout, type Customer } from "./account";
export async function confirmedOrder(id: string, customer: Customer) {
  if (!isShopwareId(id) || !canCheckout(customer)) return;
  const result = await storeRequest(
    "/order",
    z.object({
      orders: z.object({
        elements: z.array(
          accountOrderSchema.extend({
            id: z.string(),
            orderCustomer: z.object({ customerId: z.string().nullable() }),
            amountTotal: z.number(),
            currency: z.object({ isoCode: z.string() }),
            orderNumber: z.string().trim().min(1),
            transactions: z
              .array(
                z.object({
                  amount: z.object({ totalPrice: z.number() }).nullish(),
                  paymentMethod: z
                    .object({
                      id: z.string().optional(),
                      name: z.string(),
                      technicalName: z.string().nullish(),
                    })
                    .nullish(),
                  stateMachineState: z
                    .object({ technicalName: z.string() })
                    .nullish(),
                }),
              )
              .nullish(),
          }),
        ),
      }),
    }),
    {
      body: {
        ids: [id],
        associations: {
          orderCustomer: {},
          stateMachineState: {},
          lineItems: {},
          billingAddress: { associations: { country: {} } },
          deliveries: {
            associations: {
              stateMachineState: {},
              shippingMethod: {},
              shippingOrderAddress: { associations: { country: {} } },
            },
          },
          currency: {},
          transactions: {
            sort: [{ field: "createdAt", order: "DESC" }],
            associations: { stateMachineState: {}, paymentMethod: {} },
          },
        },
      },
    },
  );
  return result.orders.elements.find(
    (o) => o.id === id && o.orderCustomer.customerId === customer.id,
  );
}

// Both VIERO Shopware confirmation templates use this exact reference.
export function prepaymentReference(
  order: NonNullable<Awaited<ReturnType<typeof confirmedOrder>>>,
) {
  const tx = order.transactions?.[0];
  const direct =
    !!tx?.paymentMethod && paymentKind(tx.paymentMethod) === "transfer";
  if (
    !order.stateMachineState ||
    order.stateMachineState.technicalName === "cancelled" ||
    (!direct && tx?.paymentMethod?.technicalName !== "payment_prepayment") ||
    tx?.stateMachineState?.technicalName !== "open" ||
    order.currency.isoCode !== "EUR" ||
    order.amountTotal <= 0 ||
    tx.amount?.totalPrice !== order.amountTotal
  )
    return null;
  return direct ? order.orderNumber : `VIERO ${order.orderNumber}`;
}
